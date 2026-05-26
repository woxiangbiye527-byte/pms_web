import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import zhCN from 'antd/locale/zh_CN';
import {
  Button,
  Col,
  ConfigProvider,
  Drawer,
  Input,
  Row,
  Select,
  Table,
  Tag,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DownloadOutlined, EyeOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { Calculator, CheckCircle2, Clock, Lock } from 'lucide-react';
import {
  exportScoreResult,
  getScoreResultDetail,
  getScoreResultList,
  getScoreResultPeriods,
  type ScoreResultDetail,
  type ScoreResultItem,
  type ScoreStatus,
} from '@/api/scoreResultApi';
import { useAppContext } from '@/store/appStore';
import {
  ensureProcessRuntime,
  getExecutionGuard,
  getRuntimeUserId,
  upsertTaskStatuses,
} from '@/services/processRuntime';
import { getModuleScope, hasPermission } from '@/services/permissionService';
import type { ProcessTask } from '@/types';

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  PENDING: { label: '待计算', color: 'warning' },
  COMPLETED: { label: '已完成', color: 'success' },
  APPROVED: { label: '已确认', color: 'blue' },
  REJECTED: { label: '已驳回', color: 'red' },
  FAILED: { label: '失败', color: 'red' },
  pending: { label: '待计算', color: 'warning' },
  completed: { label: '已完成', color: 'success' },
  approved: { label: '已确认', color: 'blue' },
  rejected: { label: '已驳回', color: 'red' },
  failed: { label: '失败', color: 'red' },
  '0': { label: '待计算', color: 'warning' },
  '1': { label: '已完成', color: 'success' },
  '2': { label: '已确认', color: 'blue' },
  '3': { label: '已驳回', color: 'red' },
  '4': { label: '失败', color: 'red' },
};

const getStatusMeta = (status: string) =>
  STATUS_MAP[status] || STATUS_MAP[String(status).toUpperCase()] || { label: status || '未知', color: 'default' };

const isResultReadyForValidation = (status: string) =>
  ['FAILED', 'COMPLETED', 'failed', 'completed', '4', '1'].includes(String(status));

const isResultConfirmed = (tasks: ProcessTask[]) =>
  tasks.length > 0 && tasks.every(task => task.status === 'SUBMITTED' || task.status === 'APPROVED');

const matchScope = (record: ScoreResultItem, scope: ReturnType<typeof getModuleScope>, currentUserId?: number, currentDeptName?: string) => {
  switch (scope.type) {
    case 'PERSON_SELF':
      return Number(record.salesman_id) === Number(currentUserId);
    case 'DEPT_SELF':
      return Boolean(record.dept && currentDeptName && record.dept === currentDeptName);
    case 'DEPT_CUSTOM': {
      const recordDeptId = (record as any).dept_id;
      if (scope.deptIds?.length && recordDeptId !== undefined) {
        return scope.deptIds.map(String).includes(String(recordDeptId));
      }
      if (scope.deptNames?.length) {
        return scope.deptNames.includes(record.dept);
      }
      return false;
    }
    case 'ALL':
    default:
      return true;
  }
};

export const CalculationResultView: React.FC = () => {
  const {
    processes,
    processInstances,
    setProcessInstances,
    currentUser,
    permissionProfile,
  } = useAppContext();
  const [loading, setLoading] = useState(false);
  const [confirmingRowKey, setConfirmingRowKey] = useState<string>('');
  const [data, setData] = useState<ScoreResultItem[]>([]);
  const [periods, setPeriods] = useState<{ year: number; month: number }[]>([]);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [detailData, setDetailData] = useState<ScoreResultDetail | null>(null);

  const lastMonth = dayjs().subtract(1, 'month');
  const [selectedYear, setSelectedYear] = useState<number | undefined>(lastMonth.year());
  const [selectedMonth, setSelectedMonth] = useState<number | undefined>(lastMonth.month() + 1);
  const [filterDept, setFilterDept] = useState('');
  const [filterGroup, setFilterGroup] = useState('');
  const [filterPost, setFilterPost] = useState('');
  const [filterName, setFilterName] = useState('');
  const [filterStatus, setFilterStatus] = useState<ScoreStatus | undefined>(undefined);

  const resultScope = useMemo(() => getModuleScope(permissionProfile, 'result'), [permissionProfile]);
  const canConfirmResult = hasPermission(permissionProfile, 'result:confirm');
  const canExportResult = hasPermission(permissionProfile, 'result:export');
  const runtimeUserId = getRuntimeUserId();
  const runtimePeriod = selectedYear && selectedMonth
    ? `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`
    : '';

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, '');
    const query = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
    if (!query) return;

    const params = new URLSearchParams(query);
    const department = params.get('department');
    const period = params.get('period');
    if (department) setFilterDept(decodeURIComponent(department));
    if (period && /^\d{4}-\d{2}$/.test(period)) {
      setSelectedYear(Number(period.slice(0, 4)));
      setSelectedMonth(Number(period.slice(5, 7)));
    }
  }, []);

  useEffect(() => {
    if (resultScope.type === 'DEPT_SELF' && currentUser?.deptName) {
      setFilterDept(currentUser.deptName);
    }
  }, [currentUser?.deptName, resultScope.type]);

  const fetchPeriods = useCallback(async () => {
    try {
      const response = await getScoreResultPeriods();
      if (response.data.code === 0) {
        setPeriods(Array.isArray(response.data.data) ? response.data.data : []);
      }
    } catch (error) {
      console.error('获取期间列表失败:', error);
      setPeriods([]);
    }
  }, []);

  const fetchList = useCallback(async (page = 1, pageSize = 20) => {
    setLoading(true);
    try {
      const response = await getScoreResultList({
        page,
        page_size: pageSize,
        year: selectedYear,
        month: selectedMonth,
        name: filterName || undefined,
        dept: filterDept || undefined,
        group: filterGroup || undefined,
        post: filterPost || undefined,
        status: filterStatus,
      });

      if (response.data.code === 0) {
        const resultData = response.data.data || {};
        setData(resultData.items || []);
        setPagination({
          current: resultData.page || page,
          pageSize: resultData.page_size || pageSize,
          total: resultData.total || 0,
        });
      } else {
        message.error(response.data.message || '获取结果列表失败');
        setData([]);
      }
    } catch (error) {
      console.error('获取结果列表失败:', error);
      message.error('获取结果列表失败');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedMonth, filterName, filterDept, filterGroup, filterPost, filterStatus]);

  const fetchDetail = useCallback(async (id: number) => {
    setDrawerLoading(true);
    try {
      const response = await getScoreResultDetail(id);
      if (response.data.code === 0) {
        setDetailData(response.data.data || null);
      } else {
        message.error(response.data.message || '获取详情失败');
        setDetailData(null);
      }
    } catch (error) {
      console.error('获取详情失败:', error);
      message.error('获取详情失败');
      setDetailData(null);
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPeriods();
  }, [fetchPeriods]);

  useEffect(() => {
    void fetchList(1, pagination.pageSize);
  }, [fetchList, pagination.pageSize]);

  const scopedData = useMemo(
    () => data.filter(item => matchScope(item, resultScope, currentUser?.userId, currentUser?.deptName)),
    [currentUser?.deptName, currentUser?.userId, data, resultScope],
  );

  useEffect(() => {
    if (!filterDept || !runtimePeriod || scopedData.length === 0) return;
    const runtimeProjects = scopedData
      .filter(item => item.dept === filterDept)
      .map(item => ({
        id: String(item.salesman_id),
        name: `${item.name}结果确认`,
        type: 'RESULT' as const,
        department: item.dept,
        ownerUserId: Number(item.salesman_id),
      }));

    setProcessInstances(prev =>
      ensureProcessRuntime({
        processes,
        processInstances: prev,
        scene: 'RESULT',
        department: filterDept,
        period: runtimePeriod,
        projects: runtimeProjects,
        staff: scopedData
          .filter(item => item.dept === filterDept)
          .map(item => ({
            id: Number(item.salesman_id),
            name: item.name,
            department: item.dept,
          })),
      }),
    );
  }, [filterDept, processes, runtimePeriod, scopedData, setProcessInstances]);

  const resultExecutionGuard = useMemo(() => {
    if (!filterDept || !runtimePeriod) {
      return {
        allowed: false,
        readonly: true,
        reason: '请先选择部门和考核月份',
        tasks: [],
      };
    }
    return getExecutionGuard({
      processInstances,
      scene: 'RESULT',
      department: filterDept,
      period: runtimePeriod,
      userId: runtimeUserId,
    });
  }, [filterDept, processInstances, runtimePeriod, runtimeUserId]);

  const visibleProjectIds = useMemo(
    () => new Set(resultExecutionGuard.tasks.map(task => String(task.projectId))),
    [resultExecutionGuard.tasks],
  );

  const visibleData = useMemo(() => {
    if (visibleProjectIds.size === 0) return scopedData;
    return scopedData.filter(item => visibleProjectIds.has(String(item.salesman_id)));
  }, [scopedData, visibleProjectIds]);

  const tasksByProjectId = useMemo(() => {
    return resultExecutionGuard.tasks.reduce<Record<string, ProcessTask[]>>((acc, task) => {
      const key = String(task.projectId);
      if (!acc[key]) acc[key] = [];
      acc[key].push(task);
      return acc;
    }, {});
  }, [resultExecutionGuard.tasks]);

  const uniqueDepts = useMemo(() => Array.from(new Set(scopedData.map(item => item.dept).filter(Boolean))).sort(), [scopedData]);
  const uniqueGroups = useMemo(() => Array.from(new Set(scopedData.map(item => item.group).filter(Boolean))).sort(), [scopedData]);
  const uniquePosts = useMemo(() => Array.from(new Set(scopedData.map(item => item.post).filter(Boolean))).sort(), [scopedData]);

  const handleExport = async () => {
    if (!canExportResult) {
      message.warning('当前账号暂无结果导出权限');
      return;
    }

    const ids = visibleData.map(item => item.id);
    if (!ids.length) {
      message.warning('当前没有可导出的结果');
      return;
    }

    try {
      await exportScoreResult({
        ids,
        year: selectedYear,
        month: selectedMonth,
      });
      message.success('导出成功');
    } catch (error) {
      console.error('导出失败:', error);
      message.error('导出失败');
    }
  };

  const handleConfirmResult = async (record: ScoreResultItem) => {
    if (!canConfirmResult) {
      message.warning('当前账号暂无结果确认权限');
      return;
    }

    const projectId = String(record.salesman_id);
    const rowTasks = tasksByProjectId[projectId] || [];

    if (!rowTasks.length) {
      message.warning('当前用户没有这条结果的确认任务');
      return;
    }

    if (isResultConfirmed(rowTasks)) {
      message.info('这条结果已经确认过了');
      return;
    }

    setConfirmingRowKey(projectId);
    try {
      setProcessInstances(prev => upsertTaskStatuses(prev, rowTasks.map(task => task.id), 'SUBMITTED'));
      message.success(`已确认 ${record.name} 的结果`);
    } finally {
      setConfirmingRowKey('');
    }
  };

  const handleViewDetail = (record: ScoreResultItem) => {
    setDrawerVisible(true);
    void fetchDetail(record.id);
  };

  const handleValidate = async (record: ScoreResultItem) => {
    if (!isResultReadyForValidation(record.status)) {
      message.warning('只有失败或已完成状态的数据才能进行核验');
      return;
    }

    try {
      const response = await getScoreResultDetail(record.id);
      if (response.data.code === 0) {
        sessionStorage.setItem('onlineTestDetail', JSON.stringify(response.data.data));
        window.location.hash = '#online_test';
      } else {
        message.error(response.data.message || '获取详情失败');
      }
    } catch (error) {
      console.error('获取详情失败:', error);
      message.error('获取详情失败');
    }
  };

  const columns: ColumnsType<ScoreResultItem> = [
    { title: '员工', dataIndex: 'name', key: 'name' },
    { title: '部门', dataIndex: 'dept', key: 'dept', align: 'center' },
    { title: '分组', dataIndex: 'group', key: 'group', align: 'center' },
    { title: '岗位', dataIndex: 'post', key: 'post', align: 'center' },
    {
      title: '考核周期',
      key: 'period',
      align: 'center',
      render: (_, record) => (
        <span className="inline-flex items-center gap-1 rounded-lg bg-gray-100 px-3 py-1 text-xs font-medium text-gray-700">
          <Clock className="h-3.5 w-3.5" />
          {record.year}-{String(record.month).padStart(2, '0')}
        </span>
      ),
    },
    {
      title: '绩效得分',
      dataIndex: 'score',
      key: 'score',
      align: 'right',
      render: (score: number) => score?.toFixed?.(2) ?? '-',
    },
    {
      title: '绩效金额',
      dataIndex: 'performance_amount',
      key: 'performance_amount',
      align: 'right',
      render: (value: number) => (value !== undefined && value !== null ? value.toFixed(2) : '-'),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      align: 'center',
      render: (status: string) => {
        const meta = getStatusMeta(status);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: '结果确认',
      key: 'confirm',
      align: 'center',
      render: (_, record) => {
        const rowTasks = tasksByProjectId[String(record.salesman_id)] || [];
        const confirmed = isResultConfirmed(rowTasks);
        const hasTaskPermission = rowTasks.length > 0;
        const disabled = !canConfirmResult || !hasTaskPermission || confirmed;

        return (
          <Button
            size="small"
            type={confirmed ? 'default' : 'primary'}
            icon={confirmed ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            disabled={disabled}
            loading={confirmingRowKey === String(record.salesman_id)}
            onClick={() => void handleConfirmResult(record)}
          >
            {confirmed ? '已确认' : hasTaskPermission && canConfirmResult ? '确认结果' : '无权限'}
          </Button>
        );
      },
    },
    {
      title: '操作',
      key: 'action',
      align: 'center',
      render: (_, record) => (
        <div className="flex items-center justify-center gap-2">
          <Button
            type="primary"
            size="small"
            icon={<PlayCircleOutlined />}
            disabled={!isResultReadyForValidation(record.status)}
            onClick={() => void handleValidate(record)}
          >
            核验
          </Button>
          <Button
            type="primary"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => handleViewDetail(record)}
          >
            详情
          </Button>
        </div>
      ),
    },
  ];

  return (
    <ConfigProvider locale={zhCN}>
      <div className="space-y-6 animate-fade-in">
        {visibleProjectIds.size > 0 && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            当前结果页已按推送任务过滤，你只能查看和确认分配给自己的结果。
          </div>
        )}

        {visibleProjectIds.size === 0 && !resultExecutionGuard.allowed && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
            当前没有结果确认任务：{resultExecutionGuard.reason || '你仍然可以查看权限范围内的数据并进行结果核验。'}
          </div>
        )}

        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900">
                <Calculator className="h-6 w-6 text-indigo-600" />
                绩效结果管理
              </h2>
              <p className="mt-1 text-sm text-gray-500">支持结果查看、逐人确认、核验和导出。</p>
            </div>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={() => void handleExport()}
              className="bg-green-600 hover:!bg-green-700"
              disabled={!canExportResult}
            >
              导出结果
            </Button>
          </div>

          <Row gutter={[16, 16]}>
            <Col span={3}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">年份</label>
              <Select value={selectedYear} onChange={setSelectedYear} className="w-full" allowClear>
                {(periods.length
                  ? Array.from(new Set(periods.map(item => item.year))).sort((a, b) => b - a)
                  : [dayjs().year(), dayjs().year() - 1, dayjs().year() - 2]
                ).map(year => (
                  <Select.Option key={year} value={year}>{year}</Select.Option>
                ))}
              </Select>
            </Col>
            <Col span={3}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">月份</label>
              <Select value={selectedMonth} onChange={setSelectedMonth} className="w-full" allowClear>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(month => (
                  <Select.Option key={month} value={month}>{month}月</Select.Option>
                ))}
              </Select>
            </Col>
            <Col span={4}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">部门</label>
              <Select
                value={filterDept}
                onChange={value => setFilterDept(value || '')}
                className="w-full"
                allowClear={resultScope.type === 'ALL'}
                showSearch
                disabled={resultScope.type === 'DEPT_SELF'}
              >
                {uniqueDepts.map(item => (
                  <Select.Option key={item} value={item}>{item}</Select.Option>
                ))}
              </Select>
            </Col>
            <Col span={4}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">分组</label>
              <Select value={filterGroup} onChange={value => setFilterGroup(value || '')} className="w-full" allowClear showSearch>
                {uniqueGroups.map(item => (
                  <Select.Option key={item} value={item}>{item}</Select.Option>
                ))}
              </Select>
            </Col>
            <Col span={4}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">岗位</label>
              <Select value={filterPost} onChange={value => setFilterPost(value || '')} className="w-full" allowClear showSearch>
                {uniquePosts.map(item => (
                  <Select.Option key={item} value={item}>{item}</Select.Option>
                ))}
              </Select>
            </Col>
            <Col span={3}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">状态</label>
              <Select value={filterStatus} onChange={setFilterStatus} className="w-full" allowClear>
                <Select.Option value="PENDING">待计算</Select.Option>
                <Select.Option value="COMPLETED">已完成</Select.Option>
                <Select.Option value="APPROVED">已确认</Select.Option>
                <Select.Option value="FAILED">失败</Select.Option>
              </Select>
            </Col>
            <Col span={3}>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-400">姓名</label>
              <Input value={filterName} onChange={e => setFilterName(e.target.value)} placeholder="输入姓名" />
            </Col>
          </Row>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
          <Table
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={visibleData}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              total: visibleData.length,
              onChange: (page, pageSize) => void fetchList(page, pageSize),
            }}
          />
        </div>

        <Drawer title="结果详情" width={720} open={drawerVisible} onClose={() => setDrawerVisible(false)}>
          {drawerLoading ? (
            <div className="py-8 text-center text-gray-500">加载中...</div>
          ) : detailData ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div><span className="text-gray-500">员工：</span>{detailData.name}</div>
                <div><span className="text-gray-500">部门：</span>{detailData.dept}</div>
                <div><span className="text-gray-500">岗位：</span>{detailData.post}</div>
                <div><span className="text-gray-500">周期：</span>{detailData.year}-{String(detailData.month).padStart(2, '0')}</div>
              </div>
              <div>
                <div className="mb-2 font-medium text-gray-900">结果汇总</div>
                <div className="space-y-2 rounded-lg bg-gray-50 p-4">
                  {(detailData.summary_results_cn || []).map(item => (
                    <div key={item.field_key} className="flex items-center justify-between border-b border-gray-200 pb-2 last:border-b-0 last:pb-0">
                      <span className="text-gray-600">{item.field_name}</span>
                      <span className="font-medium text-gray-900">{String(item.field_value ?? '-')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-gray-500">暂无详情数据</div>
          )}
        </Drawer>
      </div>
    </ConfigProvider>
  );
};

export default CalculationResultView;

