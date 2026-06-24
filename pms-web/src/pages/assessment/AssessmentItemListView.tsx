import React from 'react';
import { Input, InputNumber, Table, Tag, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type {
  FunctionalAssessmentAdjustment,
  FunctionalAssessmentRow,
  FunctionalDataStatus,
  FunctionalProcessStatus,
} from '@/types/functionalAssessment';

const PERFORMANCE_BASE_VARIABLE_KEY = 'functional_performance_base';

export type PmsAssessmentField =
  | 'performanceBase'
  | 'attendanceDays'
  | 'latePenaltyAmount'
  | 'missedPunchPenaltyAmount'
  | 'remark';

interface AssessmentItemListViewProps {
  rows: FunctionalAssessmentRow[];
  loading?: boolean;
  visiblePmsFields: PmsAssessmentField[];
  onChange: (rowId: string, patch: Partial<FunctionalAssessmentAdjustment>) => void;
}

const processStatusMeta: Record<FunctionalProcessStatus, { label: string; color: string }> = {
  COMPLETED: { label: '已完成', color: 'green' },
  APPROVING: { label: '审批中', color: 'blue' },
  RETURNED: { label: '已退回', color: 'orange' },
  REVOKED: { label: '已撤销', color: 'red' },
};

const dataStatusMeta: Record<FunctionalDataStatus, { label: string; color: string }> = {
  NORMAL: { label: '正常', color: 'green' },
  PERSON_UNMATCHED: { label: '人员未匹配', color: 'red' },
  MISSING_BASE: { label: '缺少基数', color: 'orange' },
  PROCESS_UNFINISHED: { label: '流程未完成', color: 'blue' },
  VETO: { label: '一票否决', color: 'red' },
};

const moneyText = (value?: number | null) =>
  value === null || value === undefined
    ? '-'
    : value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const scoreText = (value: number) => Number(value || 0).toFixed(2);

export const AssessmentItemListView: React.FC<AssessmentItemListViewProps> = ({
  rows,
  loading,
  visiblePmsFields,
  onChange,
}) => {
  const pmsColumnMap: Record<PmsAssessmentField, ColumnsType<FunctionalAssessmentRow>[number]> = {
    performanceBase: {
      title: (
        <div>
          <div>绩效基数</div>
          <code className="text-[11px] font-normal text-indigo-600">变量：{PERFORMANCE_BASE_VARIABLE_KEY}</code>
        </div>
      ),
      dataIndex: 'performanceBase',
      width: 120,
      align: 'right',
      render: (value: number | undefined, row) =>
        value ? (
          <span className="font-semibold text-gray-900">{moneyText(value)}</span>
        ) : (
          <Tooltip title={`未找到 ${row.period} 生效且启用的人员基数`}>
            <Tag color="orange">缺少基数</Tag>
          </Tooltip>
        ),
    },
    attendanceDays: {
      title: '出勤天数',
      dataIndex: 'attendanceDays',
      width: 120,
      render: (value: number, row) => (
        <InputNumber
          min={0}
          max={31}
          step={0.5}
          precision={1}
          value={value}
          onChange={next => onChange(row.id, { attendanceDays: Number(next ?? 0) })}
          className="w-full"
        />
      ),
    },
    latePenaltyAmount: {
      title: '迟到扣款',
      dataIndex: 'latePenaltyAmount',
      width: 120,
      render: (value: number, row) => (
        <InputNumber
          min={0}
          step={100}
          precision={2}
          value={value}
          onChange={next => onChange(row.id, { latePenaltyAmount: Number(next ?? 0) })}
          className="w-full"
        />
      ),
    },
    missedPunchPenaltyAmount: {
      title: '漏卡扣款',
      dataIndex: 'missedPunchPenaltyAmount',
      width: 120,
      render: (value: number, row) => (
        <InputNumber
          min={0}
          step={100}
          precision={2}
          value={value}
          onChange={next => onChange(row.id, { missedPunchPenaltyAmount: Number(next ?? 0) })}
          className="w-full"
        />
      ),
    },
    remark: {
      title: '调整原因/备注',
      dataIndex: 'remark',
      width: 220,
      render: (value: string, row) => (
        <Input
          value={value}
          placeholder="填写调整原因"
          onChange={event => onChange(row.id, { remark: event.target.value })}
        />
      ),
    },
  };

  const pmsColumns = visiblePmsFields.map(field => pmsColumnMap[field]).filter(Boolean);

  const columns: ColumnsType<FunctionalAssessmentRow> = [
    {
      title: 'OA 原始评分字段',
      children: [
        { title: '考核年月', dataIndex: 'period', width: 96, fixed: 'left' },
        {
          title: '被考核人',
          dataIndex: 'employeeName',
          width: 110,
          fixed: 'left',
          render: (value: string, row) => (
            <div>
              <div className="font-semibold text-gray-900">{value}</div>
              {!row.personMatched && <div className="text-xs text-red-500">PMS 未匹配</div>}
            </div>
          ),
        },
        {
          title: '工号/OA用户ID',
          width: 150,
          render: (_, row) => (
            <div className="text-xs leading-5">
              <div className="font-mono text-gray-800">{row.employeeNo}</div>
              <div className="font-mono text-gray-400">{row.oaUserId}</div>
            </div>
          ),
        },
        { title: '部门', dataIndex: 'department', width: 120 },
        { title: '岗位', dataIndex: 'position', width: 120 },
        {
          title: 'OA流程编号',
          dataIndex: 'oaProcessNo',
          width: 180,
          render: (value: string) => <span className="font-mono text-xs">{value}</span>,
        },
        {
          title: '流程状态',
          dataIndex: 'processStatus',
          width: 100,
          render: (value: FunctionalProcessStatus) => {
            const meta = processStatusMeta[value];
            return <Tag color={meta.color}>{meta.label}</Tag>;
          },
        },
        { title: '审批完成时间', dataIndex: 'approvedAt', width: 150, render: value => value || '-' },
        { title: '最终考核得分', dataIndex: 'finalScore', width: 110, align: 'right', render: scoreText },
        { title: '考核得分小计', dataIndex: 'subtotalScore', width: 110, align: 'right', render: scoreText },
        { title: '动态指标得分', dataIndex: 'dynamicScore', width: 110, align: 'right', render: scoreText },
        { title: '主管评分', dataIndex: 'managerScore', width: 100, align: 'right', render: scoreText },
        { title: '加分项', dataIndex: 'bonusScore', width: 90, align: 'right', render: scoreText },
        { title: '减分项', dataIndex: 'deductionScore', width: 90, align: 'right', render: scoreText },
        { title: '互评分', dataIndex: 'peerScore', width: 90, align: 'right', render: scoreText },
        {
          title: '一票否决结果',
          dataIndex: 'vetoResult',
          width: 120,
          render: value => (value === 'VETOED' ? <Tag color="red">一票否决</Tag> : <Tag>无</Tag>),
        },
        { title: '导入时间', dataIndex: 'syncedAt', width: 150 },
        {
          title: '数据状态',
          dataIndex: 'dataStatus',
          width: 120,
          render: (value: FunctionalDataStatus) => {
            const meta = dataStatusMeta[value];
            return <Tag color={meta.color}>{meta.label}</Tag>;
          },
        },
      ],
    },
    ...(pmsColumns.length
      ? [
          {
            title: 'PMS 核算字段',
            children: pmsColumns,
          },
        ]
      : []),
  ];

  return (
    <Table
      rowKey="id"
      loading={loading}
      columns={columns}
      dataSource={rows}
      bordered
      size="middle"
      scroll={{ x: pmsColumns.length ? 2500 : 2100 }}
      pagination={{ pageSize: 10, showSizeChanger: false }}
      rowClassName={row => (row.dataStatus === 'NORMAL' ? '' : 'bg-amber-50/40')}
    />
  );
};

export default AssessmentItemListView;
