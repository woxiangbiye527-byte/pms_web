import React, { useMemo, useState } from 'react';
import { Button, Card, DatePicker, Form, Input, InputNumber, Select, Space, Table, Tag, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { Edit, PlayCircle, Plus, RotateCcw, Save, Search, StopCircle, Upload } from 'lucide-react';
import { ExcelImportModal } from '@/components/upload/ExcelImportModal';
import {
  createEmptyBaseRecord,
  loadPerformanceBases,
  savePerformanceBases,
} from '@/api/functionalAssessmentApi';
import type { PerformanceBaseRecord, PerformanceBaseStatus } from '@/types/functionalAssessment';

interface QueryState {
  period: string;
  department?: string;
  keyword: string;
  status?: PerformanceBaseStatus;
}

const defaultQuery: QueryState = {
  period: '2026-06',
  keyword: '',
};

const moneyText = (value: number) =>
  value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const importExpectedColumns = ['工号', '人员', '部门', '岗位', '绩效基数', '考核年月', '生效月份', '备注'];

const readCell = (record: Record<string, string>, names: string[]) => {
  const entries = Object.entries(record).map(([key, value]) => [key.trim(), value] as const);
  const matched = entries.find(([key]) => names.some(name => key === name || key.toLowerCase() === name.toLowerCase()));
  return matched?.[1]?.trim() ?? '';
};

const parseNumberCell = (value: string) => {
  if (!value) return undefined;
  const next = Number(value.replace(/,/g, '').trim());
  return Number.isFinite(next) ? next : undefined;
};

const InlineEditCell: React.FC<{
  value: string;
  children?: React.ReactNode;
  onSave: (value: string) => void;
}> = ({ value, children, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [nextValue, setNextValue] = useState(value);

  const save = () => {
    setEditing(false);
    if (nextValue !== value) onSave(nextValue);
  };

  if (editing) {
    return (
      <Input
        autoFocus
        size="small"
        value={nextValue}
        onChange={event => setNextValue(event.target.value)}
        onBlur={save}
        onPressEnter={save}
        className="text-center"
      />
    );
  }

  return <div onDoubleClick={() => setEditing(true)}>{children ?? value ?? '-'}</div>;
};

const normalizeStatus = (value: string): PerformanceBaseStatus => {
  if (value === '停用' || value.toUpperCase() === 'INACTIVE') return 'INACTIVE';
  return 'ACTIVE';
};

export const PerformanceBaseMaintainView: React.FC = () => {
  const [records, setRecords] = useState<PerformanceBaseRecord[]>(() => loadPerformanceBases());
  const [query, setQuery] = useState<QueryState>(defaultQuery);
  const [appliedQuery, setAppliedQuery] = useState<QueryState>(defaultQuery);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [form] = Form.useForm<PerformanceBaseRecord>();

  const departmentOptions = useMemo(
    () => Array.from(new Set(records.map(item => item.department).filter(Boolean))).map(value => ({ label: value, value })),
    [records],
  );

  const filteredRecords = useMemo(() => {
    const keyword = appliedQuery.keyword.trim().toLowerCase();
    return records.filter(item => {
      if (appliedQuery.period && item.period !== appliedQuery.period) return false;
      if (appliedQuery.department && item.department !== appliedQuery.department) return false;
      if (appliedQuery.status && item.status !== appliedQuery.status) return false;
      if (keyword) {
        const haystack = `${item.employeeName} ${item.employeeNo} ${item.department} ${item.position}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }, [appliedQuery, records]);

  const persistRecords = (next: PerformanceBaseRecord[]) => {
    setRecords(next);
    savePerformanceBases(next);
  };

  const beginCreate = () => {
    const empty = createEmptyBaseRecord();
    setEditingId(null);
    form.setFieldsValue(empty);
  };

  const beginEdit = (record: PerformanceBaseRecord) => {
    setEditingId(record.id);
    form.setFieldsValue(record);
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    const nextRecord: PerformanceBaseRecord = {
      ...values,
      id: editingId || values.id || `base-${Date.now()}`,
      period: values.period,
      effectiveMonth: values.effectiveMonth,
      status: values.status || 'ACTIVE',
      maintainedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    };

    const exists = records.some(item => item.id === nextRecord.id);
    const next = exists
      ? records.map(item => (item.id === nextRecord.id ? nextRecord : item))
      : [nextRecord, ...records];

    persistRecords(next);
    setEditingId(nextRecord.id);
    message.success(exists ? '基数记录已更新' : '基数记录已新增');
  };

  const toggleStatus = (record: PerformanceBaseRecord) => {
    const nextStatus: PerformanceBaseStatus = record.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    persistRecords(
      records.map(item =>
        item.id === record.id
          ? {
              ...item,
              status: nextStatus,
              maintainedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
            }
          : item,
      ),
    );
    message.success(nextStatus === 'ACTIVE' ? '已启用' : '已停用');
  };

  const saveCell = (record: PerformanceBaseRecord, field: keyof PerformanceBaseRecord, value: string) => {
    const nextValue = field === 'baseAmount' ? Number(value) || 0 : value;
    persistRecords(records.map(item => (item.id === record.id ? { ...item, [field]: nextValue } : item)));
  };

  const editable = (
    record: PerformanceBaseRecord,
    field: keyof PerformanceBaseRecord,
    children?: React.ReactNode,
  ) => (
    <InlineEditCell value={String(record[field] ?? '')} onSave={value => saveCell(record, field, value)}>
      {children}
    </InlineEditCell>
  );

  const handleResetQuery = () => {
    setQuery(defaultQuery);
    setAppliedQuery(defaultQuery);
  };

  const matchBaseRecord = (
    record: Record<string, string>,
    period: string,
    source: PerformanceBaseRecord[],
  ): PerformanceBaseRecord | undefined => {
    const employeeNo = readCell(record, ['工号', '员工工号', 'employeeNo']);
    const employeeName = readCell(record, ['人员', '姓名', '员工姓名', 'employeeName']);
    const department = readCell(record, ['部门', 'department']);
    const position = readCell(record, ['岗位', '职位', 'position']);

    if (employeeNo) {
      return (
        source.find(item => item.employeeNo === employeeNo && item.period === period) ||
        source.find(item => item.employeeNo === employeeNo)
      );
    }

    const candidates = source.filter(item => item.employeeName === employeeName);
    if (candidates.length === 1) return candidates[0];
    if (department) {
      const byDepartment = candidates.filter(item => item.department === department);
      if (byDepartment.length === 1) return byDepartment[0];
      const samePeriodByDepartment = byDepartment.filter(item => item.period === period);
      if (samePeriodByDepartment.length === 1) return samePeriodByDepartment[0];
    }
    if (position) {
      const byPosition = candidates.filter(item => item.position === position);
      if (byPosition.length === 1) return byPosition[0];
    }
    return undefined;
  };

  const handleImportRows = (rows: Record<string, string>[]) => {
    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    let updated = 0;
    let created = 0;
    let skipped = 0;

    const nextRecords = [...records];

    rows.forEach((row, index) => {
      const period = readCell(row, ['考核年月', '年月', 'period']) || query.period;
      const baseAmount = parseNumberCell(readCell(row, ['绩效基数', '基数', '工资', 'baseAmount']));
      const employeeNo = readCell(row, ['工号', '员工工号', 'employeeNo']);
      const employeeName = readCell(row, ['人员', '姓名', '员工姓名', 'employeeName']);
      const department = readCell(row, ['部门', 'department']);
      const position = readCell(row, ['岗位', '职位', 'position']);
      const effectiveMonth = readCell(row, ['生效月份', 'effectiveMonth']) || period;
      const status = normalizeStatus(readCell(row, ['状态', 'status']));
      const maintainer = readCell(row, ['维护人', 'maintainer']) || '绩效管理员';
      const remark = readCell(row, ['备注', 'remark']);

      if (!period || baseAmount === undefined) {
        skipped += 1;
        return;
      }

      const matched = matchBaseRecord(row, period, nextRecords);
      if (matched) {
        const nextRecord: PerformanceBaseRecord = {
          ...matched,
          period,
          baseAmount,
          effectiveMonth,
          status,
          maintainer,
          maintainedAt: now,
          remark: remark || matched.remark,
        };
        const matchedIndex = nextRecords.findIndex(item => item.id === matched.id);
        nextRecords[matchedIndex] = nextRecord;
        updated += 1;
        return;
      }

      if (!employeeNo || !employeeName || !department || !position) {
        skipped += 1;
        return;
      }

      nextRecords.unshift({
        id: `base-import-${Date.now()}-${index}`,
        period,
        employeeName,
        employeeNo,
        department,
        position,
        baseAmount,
        effectiveMonth,
        status,
        maintainer,
        maintainedAt: now,
        remark,
      });
      created += 1;
    });

    persistRecords(nextRecords);
    message.success(`导入完成：更新 ${updated} 条，新增 ${created} 条，跳过 ${skipped} 条`);
  };

  const columns: ColumnsType<PerformanceBaseRecord> = [
    { title: '考核年月', dataIndex: 'period', width: 100, align: 'center', render: (_, record) => editable(record, 'period') },
    { title: '人员', dataIndex: 'employeeName', width: 100, fixed: 'left', align: 'center', render: (_, record) => editable(record, 'employeeName') },
    { title: '工号', dataIndex: 'employeeNo', width: 110, align: 'center', render: (_, record) => editable(record, 'employeeNo') },
    { title: '部门', dataIndex: 'department', width: 120, align: 'center', render: (_, record) => editable(record, 'department') },
    { title: '岗位', dataIndex: 'position', width: 120, align: 'center', render: (_, record) => editable(record, 'position') },
    {
      title: '绩效基数',
      dataIndex: 'baseAmount',
      width: 120,
      align: 'center',
      render: (value: number, record) => editable(record, 'baseAmount', <span className="font-semibold">{moneyText(value)}</span>),
    },
    { title: '生效月份', dataIndex: 'effectiveMonth', width: 100, align: 'center' },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      align: 'center',
      render: (value: PerformanceBaseStatus) =>
        value === 'ACTIVE' ? <Tag color="green">启用</Tag> : <Tag color="default">停用</Tag>,
    },
    { title: '维护人', dataIndex: 'maintainer', width: 110, align: 'center' },
    { title: '维护时间', dataIndex: 'maintainedAt', width: 160, align: 'center' },
    { title: '备注', dataIndex: 'remark', width: 180, ellipsis: true, align: 'center', render: (_, record) => editable(record, 'remark') },
    {
      title: '操作',
      key: 'action',
      width: 150,
      fixed: 'right',
      align: 'center',
      render: (_, record) => (
        <Space>
          <Button size="small" icon={<Edit className="h-3.5 w-3.5" />} onClick={() => beginEdit(record)}>
            编辑
          </Button>
          <Button
            size="small"
            danger={record.status === 'ACTIVE'}
            icon={record.status === 'ACTIVE' ? <StopCircle className="h-3.5 w-3.5" /> : <PlayCircle className="h-3.5 w-3.5" />}
            onClick={() => toggleStatus(record)}
          >
            {record.status === 'ACTIVE' ? '停用' : '启用'}
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">绩效基数维护</h1>
            <p className="mt-1 text-sm text-gray-500">
              维护职能人员绩效基数，仅启用状态的基数会被职能评分匹配。页面支持单条维护和批量导入。
            </p>
          </div>
          <Space wrap>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>
              一键导入 Excel
            </Button>
            <Button type="primary" icon={<Plus className="h-4 w-4" />} onClick={beginCreate}>
              新增
            </Button>
          </Space>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">考核年月</label>
            <DatePicker
              picker="month"
              value={query.period ? dayjs(query.period) : null}
              onChange={value => setQuery(prev => ({ ...prev, period: value ? value.format('YYYY-MM') : '' }))}
              className="w-full"
              allowClear={false}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">部门</label>
            <Select
              allowClear
              value={query.department}
              options={departmentOptions}
              placeholder="全部部门"
              onChange={value => setQuery(prev => ({ ...prev, department: value }))}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">状态</label>
            <Select
              allowClear
              value={query.status}
              placeholder="全部状态"
              options={[
                { label: '启用', value: 'ACTIVE' },
                { label: '停用', value: 'INACTIVE' },
              ]}
              onChange={value => setQuery(prev => ({ ...prev, status: value }))}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">人员/工号</label>
            <Input
              value={query.keyword}
              placeholder="搜索人员、工号、部门、岗位"
              onChange={event => setQuery(prev => ({ ...prev, keyword: event.target.value }))}
              onPressEnter={() => setAppliedQuery(query)}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button type="primary" icon={<Search className="h-4 w-4" />} onClick={() => setAppliedQuery(query)} className="flex-1">
              查询
            </Button>
            <Button icon={<RotateCcw className="h-4 w-4" />} onClick={handleResetQuery}>
              重置
            </Button>
          </div>
        </div>
      </div>

      <Card
        title={editingId ? '编辑绩效基数' : '新增绩效基数'}
        extra={
          <Button type="primary" icon={<Save className="h-4 w-4" />} onClick={handleSave}>
            保存
          </Button>
        }
      >
        <Form form={form} layout="vertical" initialValues={createEmptyBaseRecord()}>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
            <Form.Item name="id" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="period" label="考核年月" rules={[{ required: true, message: '请输入考核年月' }]}>
              <Input placeholder="YYYY-MM" />
            </Form.Item>
            <Form.Item name="employeeName" label="人员" rules={[{ required: true, message: '请输入人员姓名' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="employeeNo" label="工号" rules={[{ required: true, message: '请输入工号' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="department" label="部门" rules={[{ required: true, message: '请输入部门' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="position" label="岗位" rules={[{ required: true, message: '请输入岗位' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="baseAmount" label="绩效基数" rules={[{ required: true, message: '请输入绩效基数' }]}>
              <InputNumber min={0} precision={2} className="w-full" />
            </Form.Item>
            <Form.Item name="effectiveMonth" label="生效月份" rules={[{ required: true, message: '请输入生效月份' }]}>
              <Input placeholder="YYYY-MM" />
            </Form.Item>
            <Form.Item name="status" label="状态" rules={[{ required: true }]}>
              <Select
                options={[
                  { label: '启用', value: 'ACTIVE' },
                  { label: '停用', value: 'INACTIVE' },
                ]}
              />
            </Form.Item>
            <Form.Item name="maintainer" label="维护人" rules={[{ required: true, message: '请输入维护人' }]}>
              <Input />
            </Form.Item>
            <Form.Item name="remark" label="备注" className="xl:col-span-2">
              <Input />
            </Form.Item>
          </div>
        </Form>
      </Card>

      <Table
        rowKey="id"
        bordered
        columns={columns}
        dataSource={filteredRecords}
        scroll={{ x: 1400 }}
        pagination={{ pageSize: 8, showSizeChanger: false }}
      />

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="一键导入绩效基数 Excel"
        expectedColumns={importExpectedColumns}
        onImport={handleImportRows}
      />
    </div>
  );
};

export default PerformanceBaseMaintainView;
