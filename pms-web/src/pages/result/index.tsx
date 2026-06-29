import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import zhCN from 'antd/locale/zh_CN';
import {
  Button,
  Checkbox,
  Col,
  ConfigProvider,
  Drawer,
  Dropdown,
  Input,
  Row,
  Select,
  Table,
  Tag,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { DownloadOutlined, EyeOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { Calculator } from 'lucide-react';
import * as XLSX from 'xlsx';
import {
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

const SUMMARY_COLUMNS = [
  { key: 'index', title: '序号', width: 72, fixed: 'left' as const },
  { key: 'name', title: '姓名', width: 110, fixed: 'left' as const },
  { key: 'category', title: '部门分类', width: 110 },
  { key: 'level1Dept', title: '一级部门', width: 180 },
  { key: 'level2Dept', title: '二级部门', width: 160 },
  { key: 'level3Dept', title: '小二级/三级部门', width: 170 },
  { key: 'post', title: '岗位', width: 140 },
  { key: 'entryDate', title: '入职时间', width: 120 },
  { key: 'type', title: '区分', width: 100 },
  { key: 'standardSalary', title: '标准工资', width: 110 },
  { key: 'baseSalary', title: '基本工资', width: 110 },
  { key: 'postSalary', title: '岗位工资', width: 110 },
  { key: 'standardPerformanceSalary', title: '标准绩效工资', width: 130 },
  { key: 'standardPayDays', title: '标准计薪天数', width: 130 },
  { key: 'payDays', title: '计薪天数', width: 110 },
  { key: 'attendanceSalary', title: '出勤工资', width: 110 },
  { key: 'sickLeave', title: '病假', width: 90 },
  { key: 'sickLeaveSalary', title: '病假工资', width: 110 },
  { key: 'performance1', title: '绩效1', width: 110 },
  { key: 'performance2', title: '绩效2', width: 110 },
  { key: 'bonus', title: '奖金', width: 100 },
  { key: 'subsidy1', title: '补贴1', width: 100 },
  { key: 'subsidy2', title: '补贴2', width: 100 },
  { key: 'overtimeSalary', title: '加班工资', width: 110 },
  { key: 'deduction', title: '扣款', width: 100 },
  { key: 'grossPay1', title: '应发小计1', width: 120 },
  { key: 'annualPerformanceAccrual', title: '年度绩效计提', width: 130 },
  { key: 'quarterPerformanceAccrual', title: '季度绩效计提', width: 130 },
  { key: 'grossPay2', title: '应发小计2', width: 120 },
  { key: 'socialSecurity', title: '代扣社保', width: 110 },
  { key: 'housingFund', title: '代扣公积金', width: 120 },
  { key: 'incomeTax', title: '代扣个税', width: 110 },
  { key: 'netPay', title: '实发小计', width: 120 },
  { key: 'bookingDept', title: '入账部门', width: 140 },
  { key: 'companySocialSecurity', title: '单位社保', width: 110 },
  { key: 'companyHousingFund', title: '单位公积金', width: 120 },
] as const;

type SummaryColumnKey = (typeof SUMMARY_COLUMNS)[number]['key'];

const getResultValue = (record: ScoreResultItem, key: SummaryColumnKey, index: number) => {
  const extra = record as ScoreResultItem & Record<string, any>;
  const summary = new Map(
    (extra.summary_results_cn || []).map((item: any) => [String(item.field_name || item.field_key), item.field_value]),
  );
  const pick = (...names: string[]) => {
    for (const name of names) {
      if (extra[name] !== undefined && extra[name] !== null) return extra[name];
      if (summary.has(name)) return summary.get(name);
    }
    return '';
  };

  switch (key) {
    case 'index': return index + 1;
    case 'name': return record.name;
    case 'category': return pick('部门分类', 'category');
    case 'level1Dept': return pick('一级部门', 'dept', 'department', '部门') || record.dept;
    case 'level2Dept': return pick('二级部门', 'group', '分组') || record.group;
    case 'level3Dept': return pick('小二级/三级部门');
    case 'post': return record.post;
    case 'performance1': return pick('绩效1', '绩效金额', 'performance_amount') || record.performance_amount;
    default: return pick(SUMMARY_COLUMNS.find(col => col.key === key)?.title || key, key);
  }
};

const formatCellValue = (value: unknown) => {
  if (value === undefined || value === null || value === '') return '-';
  return typeof value === 'number' ? value.toFixed(2).replace(/\.00$/, '') : String(value);
};

const renderSummaryCell = (value: unknown, key: SummaryColumnKey) => {
  const text = formatCellValue(value);
  const isAmount = /Salary|salary|Pay|pay|Fund|fund|Tax|tax|Security|security|bonus|subsidy|deduction|performance|Accrual|accrual/.test(key);
  if (key === 'index') return <span className="text-slate-500">{text}</span>;
  if (key === 'name') return <span className="font-semibold text-slate-900">{text}</span>;
  if (isAmount && text !== '-') {
    return <span className="inline-flex min-w-16 justify-center rounded bg-blue-50 px-2 py-1 font-semibold text-blue-700">{text}</span>;
  }
  return <span className="text-slate-700">{text}</span>;
};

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
  const [hiddenSummaryColumns, setHiddenSummaryColumns] = useState<SummaryColumnKey[]>([]);

  const resultScope = useMemo(() => getModuleScope(permissionProfile, 'result'), [permissionProfile]);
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
      const rows = visibleData.map((record, rowIndex) =>
        SUMMARY_COLUMNS.reduce<Record<string, unknown>>((acc, col) => {
          acc[col.title] = getResultValue(record, col.key, rowIndex);
          return acc;
        }, {}),
      );
      const headers = SUMMARY_COLUMNS.map(col => col.title);
      const worksheet = XLSX.utils.json_to_sheet(rows, { header: headers });
      worksheet['!cols'] = SUMMARY_COLUMNS.map(col => ({ wch: Math.max(10, Math.floor(col.width / 9)) }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, '汇总表-终版');
      XLSX.writeFile(workbook, `汇总表-终版_${selectedYear || ''}${selectedMonth ? `-${String(selectedMonth).padStart(2, '0')}` : ''}.xlsx`);
      message.success('导出成功');
    } catch (error) {
      console.error('导出失败:', error);
      message.error('导出失败');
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

  const visibleSummaryColumns = useMemo(
    () => SUMMARY_COLUMNS.filter(col => col.fixed || !hiddenSummaryColumns.includes(col.key)),
    [hiddenSummaryColumns],
  );

  const columns: ColumnsType<ScoreResultItem> = [
    ...visibleSummaryColumns.map((col) => ({
      title: col.title,
      key: col.key,
      width: col.width,
      fixed: col.fixed,
      align: 'center' as const,
      render: (_: unknown, record: ScoreResultItem, index: number) => renderSummaryCell(getResultValue(record, col.key, index), col.key),
    })),
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 100,
      align: 'center',
      render: (status: string) => {
        const meta = getStatusMeta(status);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      },
    },
    {
      title: '操作',
      key: 'action',
      width: 160,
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

        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
            <div>
              <div className="text-base font-semibold text-slate-900">结果汇总表</div>
              <div className="text-xs text-slate-500">按当前筛选条件展示和导出</div>
            </div>
            <Dropdown
              trigger={['click']}
              dropdownRender={() => (
                <div className="max-h-[360px] w-64 overflow-auto rounded-xl border border-gray-200 bg-white p-3 shadow-xl">
                  <div className="mb-2 text-xs font-bold text-gray-500">显示字段</div>
                  <Checkbox.Group
                    value={SUMMARY_COLUMNS.filter(col => !hiddenSummaryColumns.includes(col.key)).map(col => col.key)}
                    onChange={(keys) => {
                      const nextVisible = new Set(keys as SummaryColumnKey[]);
                      setHiddenSummaryColumns(
                        SUMMARY_COLUMNS
                          .filter(col => !col.fixed && !nextVisible.has(col.key))
                          .map(col => col.key),
                      );
                    }}
                    className="flex flex-col gap-2"
                  >
                    {SUMMARY_COLUMNS.map(col => (
                      <Checkbox key={col.key} value={col.key} disabled={!!col.fixed}>
                        {col.title}
                      </Checkbox>
                    ))}
                  </Checkbox.Group>
                  <Button size="small" className="mt-3 w-full" onClick={() => setHiddenSummaryColumns([])}>
                    展开全部字段
                  </Button>
                </div>
              )}
            >
              <Button>隐藏 / 展开字段</Button>
            </Dropdown>
          </div>
          <Table
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={visibleData}
            bordered
            size="middle"
            className="[&_.ant-table-cell]:!align-middle [&_.ant-table-cell]:!border-gray-100 [&_.ant-table-cell]:!py-3 [&_.ant-table-tbody>tr:hover>td]:!bg-blue-50/60 [&_.ant-table-thead>tr>th]:!bg-slate-50 [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!text-slate-700"
            scroll={{ x: visibleSummaryColumns.reduce((sum, col) => sum + col.width, 390), y: 620 }}
            pagination={{
              current: pagination.current,
              pageSize: pagination.pageSize,
              total: visibleData.length,
              onChange: (page, pageSize) => void fetchList(page, pageSize),
            }}
            rowClassName={(_, index) => (index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50')}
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

