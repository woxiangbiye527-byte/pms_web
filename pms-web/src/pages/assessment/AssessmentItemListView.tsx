import React, { useMemo, useState } from 'react';
import { Input, Table } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { FunctionalAssessmentRow } from '@/types/functionalAssessment';

interface AssessmentItemListViewProps {
  rows: FunctionalAssessmentRow[];
  loading?: boolean;
  customFields: string[];
  visibleFields: string[];
  fixedFields: string[];
  onEdit?: (rowId: string, field: string, value: string) => void;
}

const FIELD = {
  index: '\u5e8f\u53f7',
  name: '\u59d3\u540d',
  dept: '\u4e00\u7ea7\u90e8\u95e8',
  secondDept: '\u4e8c\u7ea7\u90e8\u95e8',
  position: '\u5c97\u4f4d',
  score: '\u7ee9\u6548\u5f97\u5206',
  bonus: '\u7ee9\u6548\u52a0\u5206',
  total: '\u5408\u8ba1',
};

const scoreText = (value: number) => Number(value || 0).toFixed(2);
const scoreBadge = (value: number, tone: 'blue' | 'green' | 'violet' = 'blue') => (
  <span
    className={`inline-flex min-w-14 justify-center rounded px-2 py-0.5 text-xs font-semibold ${
      tone === 'green' ? 'bg-emerald-50 text-emerald-700' : tone === 'violet' ? 'bg-indigo-50 text-indigo-700' : 'bg-sky-50 text-sky-700'
    }`}
  >
    {scoreText(value)}
  </span>
);

const defaultColumnWidths: Record<string, number> = {
  [FIELD.index]: 72,
  [FIELD.name]: 128,
  [FIELD.dept]: 170,
  [FIELD.secondDept]: 170,
  [FIELD.position]: 180,
  [FIELD.score]: 124,
  [FIELD.bonus]: 124,
  [FIELD.total]: 124,
};

const normalizeFieldName = (value: string) => value.trim().toLowerCase();

const InlineEditCell: React.FC<{
  value: string;
  children: React.ReactNode;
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

  return <div onDoubleClick={() => setEditing(true)}>{children}</div>;
};

export const AssessmentItemListView: React.FC<AssessmentItemListViewProps> = ({
  rows,
  loading,
  customFields,
  visibleFields,
  fixedFields,
  onEdit,
}) => {
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(defaultColumnWidths);
  const [rowHeights, setRowHeights] = useState<Record<string, number>>({});

  const visibleSet = useMemo(() => new Set(visibleFields.map(normalizeFieldName)), [visibleFields]);
  const fixedSet = useMemo(() => new Set(fixedFields.map(normalizeFieldName)), [fixedFields]);

  const isVisible = (field: string) => visibleSet.has(normalizeFieldName(field));
  const isFixed = (field: string) => fixedSet.has(normalizeFieldName(field));

  const startColumnResize = (key: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth = columnWidths[key] ?? defaultColumnWidths[key] ?? 150;
    const onMouseMove = (moveEvent: MouseEvent) => {
      setColumnWidths(prev => ({ ...prev, [key]: Math.max(72, startWidth + moveEvent.clientX - startX) }));
    };
    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const startRowResize = (rowId: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const startY = event.clientY;
    const startHeight = rowHeights[rowId] ?? 44;
    const onMouseMove = (moveEvent: MouseEvent) => {
      setRowHeights(prev => ({ ...prev, [rowId]: Math.max(40, startHeight + moveEvent.clientY - startY) }));
    };
    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const titleWithResize = (label: string, key: string) => (
    <div className="relative flex h-full items-center justify-center">
      <span>{label}</span>
      <span className="absolute -right-2 top-0 h-full w-2 cursor-col-resize" onMouseDown={event => startColumnResize(key, event)} />
    </div>
  );

  const editable = (field: string, row: FunctionalAssessmentRow, value: string, children: React.ReactNode) => (
    <InlineEditCell value={value} onSave={next => onEdit?.(row.id, field, next)}>
      {children}
    </InlineEditCell>
  );

  const baseColumns = [
    {
      field: FIELD.index,
      column: {
        title: titleWithResize(FIELD.index, FIELD.index),
        width: columnWidths[FIELD.index],
        fixed: isFixed(FIELD.index) ? 'left' as const : undefined,
        align: 'center' as const,
        render: (_value: unknown, row: FunctionalAssessmentRow, index: number) => (
          <div className="relative flex items-center justify-center">
            <span>{index + 1}</span>
            <span className="absolute -bottom-3 left-0 h-2 w-full cursor-row-resize" onMouseDown={event => startRowResize(row.id, event)} />
          </div>
        ),
      },
    },
    {
      field: FIELD.name,
      column: {
        title: titleWithResize(FIELD.name, FIELD.name),
        dataIndex: 'employeeName',
        width: columnWidths[FIELD.name],
        fixed: isFixed(FIELD.name) ? 'left' as const : undefined,
        align: 'center' as const,
        render: (value: string, row: FunctionalAssessmentRow) => editable(FIELD.name, row, value, <span className="font-semibold text-gray-900">{value}</span>),
      },
    },
    {
      field: FIELD.dept,
      column: { title: titleWithResize(FIELD.dept, FIELD.dept), dataIndex: 'department', width: columnWidths[FIELD.dept], fixed: isFixed(FIELD.dept) ? 'left' as const : undefined, align: 'center' as const, render: (value: string, row: FunctionalAssessmentRow) => editable(FIELD.dept, row, value, value || '-') },
    },
    {
      field: FIELD.secondDept,
      column: {
        title: titleWithResize(FIELD.secondDept, FIELD.secondDept),
        dataIndex: 'secondDepartment',
        width: columnWidths[FIELD.secondDept],
        fixed: isFixed(FIELD.secondDept) ? 'left' as const : undefined,
        align: 'center' as const,
        render: (value: string, row: FunctionalAssessmentRow) => editable(FIELD.secondDept, row, value || '', value || '-'),
      },
    },
    {
      field: FIELD.position,
      column: { title: titleWithResize(FIELD.position, FIELD.position), dataIndex: 'position', width: columnWidths[FIELD.position], fixed: isFixed(FIELD.position) ? 'left' as const : undefined, align: 'center' as const, render: (value: string, row: FunctionalAssessmentRow) => editable(FIELD.position, row, value, value || '-') },
    },
    {
      field: FIELD.score,
      column: { title: titleWithResize(FIELD.score, FIELD.score), dataIndex: 'finalScore', width: columnWidths[FIELD.score], fixed: isFixed(FIELD.score) ? 'left' as const : undefined, align: 'center' as const, render: (value: number, row: FunctionalAssessmentRow) => editable(FIELD.score, row, String(value || 0), scoreBadge(value)) },
    },
    {
      field: FIELD.bonus,
      column: { title: titleWithResize(FIELD.bonus, FIELD.bonus), dataIndex: 'bonusScore', width: columnWidths[FIELD.bonus], fixed: isFixed(FIELD.bonus) ? 'left' as const : undefined, align: 'center' as const, render: (value: number, row: FunctionalAssessmentRow) => editable(FIELD.bonus, row, String(value || 0), scoreBadge(value, 'green')) },
    },
    {
      field: FIELD.total,
      column: {
        title: titleWithResize(FIELD.total, FIELD.total),
        width: columnWidths[FIELD.total],
        fixed: isFixed(FIELD.total) ? 'left' as const : undefined,
        align: 'center' as const,
        render: (_value: unknown, row: FunctionalAssessmentRow) => scoreBadge(Number(row.finalScore || 0) + Number(row.bonusScore || 0), 'violet'),
      },
    },
  ];

  const columns: ColumnsType<FunctionalAssessmentRow> = [
    ...baseColumns.filter(item => isVisible(item.field)).map(item => item.column),
    ...customFields
      .filter(isVisible)
      .filter(field => !Object.values(FIELD).some(baseField => normalizeFieldName(baseField) === normalizeFieldName(field)))
      .map(field => ({
        title: titleWithResize(field, field),
        dataIndex: ['customFields', field],
        width: columnWidths[field] ?? 150,
        fixed: isFixed(field) ? 'left' as const : undefined,
        align: 'center' as const,
        render: (value: string, row: FunctionalAssessmentRow) => editable(field, row, value || '', value || '-'),
      })),
  ];

  const scrollX = useMemo(() => columns.reduce((sum, column) => sum + Number(column.width || 150), 0), [columns]);

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-gray-100 bg-slate-50/70 px-4 py-3">
        <div>
          <div className="text-base font-semibold text-gray-900">OA职能评分数据预览</div>
          <div className="text-xs text-gray-500">按当前字段配置展示，表格内部支持横向和纵向滚动。</div>
        </div>
        <div className="text-sm text-gray-500">{rows.length} 条</div>
      </div>
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={rows}
        bordered
        size="small"
        className="[&_.ant-table-cell]:!align-middle [&_.ant-table-cell]:!border-gray-100 [&_.ant-table-cell]:!py-2 [&_.ant-table-tbody>tr:hover>td]:!bg-sky-50/60 [&_.ant-table-thead>tr>th]:!bg-slate-50 [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!text-slate-700"
        scroll={{ x: scrollX, y: 'calc(100vh - 430px)' }}
        pagination={false}
        onRow={row => ({ style: { height: rowHeights[row.id] ?? 44 } })}
        rowClassName={(_, index) => (index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50')}
      />
    </div>
  );
};

export default AssessmentItemListView;
