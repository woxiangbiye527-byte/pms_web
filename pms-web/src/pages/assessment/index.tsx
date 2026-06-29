import React, { useEffect, useMemo, useState } from 'react';
import { Button, Checkbox, DatePicker, Empty, Input, Modal, Select, Space, Table, Tabs, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { Plus, Search, Settings, Trash2, Upload } from 'lucide-react';
import AssessmentItemListView from './AssessmentItemListView';
import { ExcelImportModal } from '@/components/upload/ExcelImportModal';
import {
  buildFunctionalAssessmentRows,
  functionalAssessmentSourceChangeEvent,
  functionalBaseChangeEvent,
  loadFunctionalAssessmentSourceRows,
  loadPerformanceBases,
  saveFunctionalAssessmentSourceRows,
} from '@/api/functionalAssessmentApi';
import type {
  FunctionalAssessmentRow,
  FunctionalDataStatus,
  FunctionalProcessStatus,
} from '@/types/functionalAssessment';
import type { FunctionalAssessmentSourceRow } from '@/api/functionalAssessmentApi';

type ImportTabKey = 'attendance' | 'score' | 'deduction';

interface FilterState {
  period: string;
  department?: string;
  keyword: string;
}

interface ImportReviewState {
  kind: ImportTabKey;
  records: Record<string, string>[];
  unknownFields: string[];
  selectedFields: string[];
}

const defaultFilters: FilterState = {
  period: '2026-06',
  keyword: '',
};

const CUSTOM_FIELD_STORAGE_KEY = 'pms_functional_assessment_custom_fields';
const ATTENDANCE_FIELD_STORAGE_KEY = 'pms_functional_attendance_custom_fields';
const DEDUCTION_FIELD_STORAGE_KEY = 'pms_functional_deduction_custom_fields';
const SCORE_HIDDEN_FIELD_STORAGE_KEY = 'pms_functional_assessment_hidden_fields';
const ATTENDANCE_HIDDEN_FIELD_STORAGE_KEY = 'pms_functional_attendance_hidden_fields';
const DEDUCTION_HIDDEN_FIELD_STORAGE_KEY = 'pms_functional_deduction_hidden_fields';
const SCORE_FIXED_FIELD_STORAGE_KEY = 'pms_functional_assessment_fixed_fields';
const ATTENDANCE_FIXED_FIELD_STORAGE_KEY = 'pms_functional_attendance_fixed_fields';
const DEDUCTION_FIXED_FIELD_STORAGE_KEY = 'pms_functional_deduction_fixed_fields';
const ATTENDANCE_ROWS_STORAGE_KEY = 'pms_functional_attendance_rows';
const DEDUCTION_ROWS_STORAGE_KEY = 'pms_functional_deduction_rows';

const attendanceExpectedColumns = [
  '序号',
  '姓名',
  '一级部门',
  '二级部门',
  '岗位',
  '标准计薪天数',
  '计薪天数',
  '病假',
  '扣款',
  '加班工资',
  '备注',
];

const scoreExpectedColumns = [
  '序号',
  '姓名',
  '一级部门',
  '二级部门',
  '岗位',
  '绩效得分',
  '绩效加分',
  '合计',
];

const deductionExpectedColumns = [
  '序号',
  '姓名',
  '一级部门',
  '二级部门',
  '岗位',
  '个人社保',
  '单位社保',
  '个人公积金',
  '单位公积金',
  '个税',
  '备注',
];

const scoreKnownColumns = [
  ...scoreExpectedColumns,
  '考核年月',
  '年月',
  'period',
  '工号',
  '员工工号',
  'employeeNo',
  'OA用户ID',
  'OA 用户ID',
  'oaUserId',
  '被考核人',
  '人员',
  'employeeName',
  '部门',
  'department',
  'secondDepartment',
  '职位',
  'position',
  'OA流程编号',
  '流程编号',
  'oaProcessNo',
  '流程状态',
  'processStatus',
  '审批完成时间',
  'approvedAt',
  '最终考核得分',
  '最终得分',
  'finalScore',
  '考核得分小计',
  '得分小计',
  'subtotalScore',
  '动态指标得分',
  'dynamicScore',
  '主管评分',
  'managerScore',
  '加分项',
  'bonusScore',
  '减分项',
  'deductionScore',
  '互评分',
  'peerScore',
  '一票否决结果',
  '一票否决',
  'vetoResult',
  '导入时间',
  '同步时间',
  'syncedAt',
  '数据状态',
  'dataStatus',
  '出勤天数',
  'attendanceDays',
  '迟到扣款',
  'latePenaltyAmount',
  '漏卡扣款',
  'missedPunchPenaltyAmount',
  '调整原因/备注',
  'remark',
];

const loadStoredFields = (key: string) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
};

const loadStoredFieldsOrNull = (key: string) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
};

const saveStoredFields = (key: string, fields: string[]) => {
  localStorage.setItem(key, JSON.stringify(fields));
};

const loadStoredRows = (key: string) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, string>[]) : [];
  } catch {
    return [];
  }
};

const saveStoredRows = (key: string, rows: Record<string, string>[]) => {
  localStorage.setItem(key, JSON.stringify(rows));
};

const normalizeFieldName = (value: string) => value.trim().toLowerCase();

const readCell = (record: Record<string, string>, names: string[]) => {
  const entries = Object.entries(record).map(([key, value]) => [key.trim(), value] as const);
  const matched = entries.find(([key]) => names.some(name => normalizeFieldName(key) === normalizeFieldName(name)));
  return matched?.[1]?.trim() ?? '';
};

const parseNumberCell = (value: string) => {
  if (!value) return undefined;
  const normalized = value.replace(/,/g, '').trim();
  const next = Number(normalized);
  return Number.isFinite(next) ? next : undefined;
};

const normalizeProcessStatus = (value: string): FunctionalProcessStatus => {
  const text = value.trim().toUpperCase();
  if (text === '审批中' || text === 'APPROVING') return 'APPROVING';
  if (text === '已退回' || text === '退回' || text === 'RETURNED') return 'RETURNED';
  if (text === '已撤销' || text === '撤销' || text === 'REVOKED') return 'REVOKED';
  return 'COMPLETED';
};

const normalizeVetoResult = (value: string): 'NONE' | 'VETOED' => {
  const text = value.trim().toUpperCase();
  return text === '一票否决' || text === '否决' || text === 'VETOED' || text === 'YES' ? 'VETOED' : 'NONE';
};

const normalizeDataStatus = (value: string): FunctionalDataStatus | undefined => {
  const text = value.trim();
  if (text === '人员未匹配' || text === 'PERSON_UNMATCHED') return 'PERSON_UNMATCHED';
  if (text === '缺少基数' || text === 'MISSING_BASE') return 'MISSING_BASE';
  if (text === '流程未完成' || text === 'PROCESS_UNFINISHED') return 'PROCESS_UNFINISHED';
  if (text === '一票否决' || text === 'VETO') return 'VETO';
  if (text === '正常' || text === 'NORMAL') return 'NORMAL';
  return undefined;
};

const collectUnknownFields = (
  records: Record<string, string>[],
  knownFields: string[],
  customFields: string[],
) => {
  const knownSet = new Set([...knownFields, ...customFields].map(normalizeFieldName));
  return Array.from(new Set(records.flatMap(record => Object.keys(record).map(key => key.trim()).filter(Boolean)))).filter(
    field => !knownSet.has(normalizeFieldName(field)),
  );
};

const compactFields = (fields: string[]) => Array.from(new Set(fields.map(field => field.trim()).filter(Boolean)));

const InlineEditCell: React.FC<{
  value: string;
  onSave: (value: string) => void;
}> = ({ value, onSave }) => {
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

  return <div onDoubleClick={() => setEditing(true)}>{value || '-'}</div>;
};

const parseBulkFields = (text: string) => {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const source = lines.find(line => line.includes('\t')) || text;
  return compactFields(source.split(/\t|,|，|\r?\n/).map(field => field.replace(/^["']|["']$/g, '')));
};

const buildPreviewColumns = (
  fields: string[],
  fixedFields: string[],
  onEdit: (rowIndex: number, field: string, value: string) => void,
): ColumnsType<Record<string, string>> => {
  const fixedSet = new Set(fixedFields.map(normalizeFieldName));
  return [
    {
      title: '序号',
      key: '__index',
      width: 72,
      fixed: 'left' as const,
      align: 'center' as const,
      render: (_value: unknown, _record: Record<string, string>, index: number) => index + 1,
    },
    ...fields.map(field => ({
      title: field,
      dataIndex: field,
      key: field,
      width: normalizeFieldName(field) === normalizeFieldName('姓名') ? 120 : 140,
      fixed: fixedSet.has(normalizeFieldName(field)) ? 'left' as const : undefined,
      align: 'center' as const,
      ellipsis: true,
      render: (value: string, _record: Record<string, string>, index: number) => (
        <InlineEditCell value={value || ''} onSave={next => onEdit(index, field, next)} />
      ),
    })),
  ];
};
export const AssessmentItemView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ImportTabKey>('attendance');
  const [rows, setRows] = useState<FunctionalAssessmentRow[]>(() => buildFunctionalAssessmentRows());
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [appliedFilters, setAppliedFilters] = useState<FilterState>(defaultFilters);
  const [loading] = useState(false);
  const [fieldConfigOpen, setFieldConfigOpen] = useState<ImportTabKey | null>(null);
  const [importOpen, setImportOpen] = useState<ImportTabKey | null>(null);
  const [customFields, setCustomFields] = useState<string[]>(() => loadStoredFieldsOrNull(CUSTOM_FIELD_STORAGE_KEY) ?? scoreExpectedColumns);
  const [attendanceFields, setAttendanceFields] = useState<string[]>(() => loadStoredFields(ATTENDANCE_FIELD_STORAGE_KEY));
  const [deductionFields, setDeductionFields] = useState<string[]>(() => loadStoredFields(DEDUCTION_FIELD_STORAGE_KEY));
  const [scoreFixedFields, setScoreFixedFields] = useState<string[]>(() => loadStoredFields(SCORE_FIXED_FIELD_STORAGE_KEY));
  const [attendanceFixedFields, setAttendanceFixedFields] = useState<string[]>(() => loadStoredFields(ATTENDANCE_FIXED_FIELD_STORAGE_KEY));
  const [deductionFixedFields, setDeductionFixedFields] = useState<string[]>(() => loadStoredFields(DEDUCTION_FIXED_FIELD_STORAGE_KEY));
  const [pendingCustomFields, setPendingCustomFields] = useState<string[]>([]);
  const [pendingFixedFields, setPendingFixedFields] = useState<string[]>([]);
  const [newCustomField, setNewCustomField] = useState('');
  const [bulkFieldOpen, setBulkFieldOpen] = useState(false);
  const [bulkFieldText, setBulkFieldText] = useState('');
  const [unknownReview, setUnknownReview] = useState<ImportReviewState | null>(null);
  const [attendanceRows, setAttendanceRows] = useState<Record<string, string>[]>(() => loadStoredRows(ATTENDANCE_ROWS_STORAGE_KEY));
  const [deductionRows, setDeductionRows] = useState<Record<string, string>[]>(() => loadStoredRows(DEDUCTION_ROWS_STORAGE_KEY));

  const refreshRows = () => {
    setRows(buildFunctionalAssessmentRows(loadPerformanceBases()));
  };

  useEffect(() => {
    const handleBaseChange = () => refreshRows();
    window.addEventListener(functionalAssessmentSourceChangeEvent, handleBaseChange);
    window.addEventListener(functionalBaseChangeEvent, handleBaseChange);
    window.addEventListener('storage', handleBaseChange);
    return () => {
      window.removeEventListener(functionalAssessmentSourceChangeEvent, handleBaseChange);
      window.removeEventListener(functionalBaseChangeEvent, handleBaseChange);
      window.removeEventListener('storage', handleBaseChange);
    };
  }, []);

  const departmentOptions = useMemo(
    () => Array.from(new Set(rows.map(row => row.department).filter(Boolean))).map(value => ({ label: value, value })),
    [rows],
  );

  const filteredRows = useMemo(() => {
    const keyword = appliedFilters.keyword.trim().toLowerCase();
    return rows.filter(row => {
      if (appliedFilters.period && row.period !== appliedFilters.period) return false;
      if (appliedFilters.department && row.department !== appliedFilters.department) return false;
      if (keyword) {
        const haystack = `${row.employeeName} ${row.employeeNo} ${row.oaUserId}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }, [appliedFilters, rows]);

  const handleQuery = () => {
    setAppliedFilters(filters);
  };

  const handleReset = () => {
    setFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
  };

  const getFieldsByKind = (kind: ImportTabKey) => {
    if (kind === 'attendance') return attendanceFields;
    if (kind === 'deduction') return deductionFields;
    return customFields;
  };

  const getFixedFieldsByKind = (kind: ImportTabKey) => {
    if (kind === 'attendance') return attendanceFixedFields;
    if (kind === 'deduction') return deductionFixedFields;
    return scoreFixedFields;
  };

  const setFieldsByKind = (kind: ImportTabKey, fields: string[]) => {
    if (kind === 'attendance') {
      setAttendanceFields(fields);
      saveStoredFields(ATTENDANCE_FIELD_STORAGE_KEY, fields);
      return;
    }
    if (kind === 'deduction') {
      setDeductionFields(fields);
      saveStoredFields(DEDUCTION_FIELD_STORAGE_KEY, fields);
      return;
    }
    setCustomFields(fields);
    saveStoredFields(CUSTOM_FIELD_STORAGE_KEY, fields);
  };

  const setFixedFieldsByKind = (kind: ImportTabKey, fields: string[]) => {
    if (kind === 'attendance') {
      setAttendanceFixedFields(fields);
      saveStoredFields(ATTENDANCE_FIXED_FIELD_STORAGE_KEY, fields);
      return;
    }
    if (kind === 'deduction') {
      setDeductionFixedFields(fields);
      saveStoredFields(DEDUCTION_FIXED_FIELD_STORAGE_KEY, fields);
      return;
    }
    setScoreFixedFields(fields);
    saveStoredFields(SCORE_FIXED_FIELD_STORAGE_KEY, fields);
  };

  const openFieldConfig = (kind: ImportTabKey) => {
    setPendingCustomFields(getFieldsByKind(kind));
    setPendingFixedFields(getFixedFieldsByKind(kind));
    setNewCustomField('');
    setBulkFieldOpen(false);
    setBulkFieldText('');
    setFieldConfigOpen(kind);
  };

  const applyFieldConfig = () => {
    if (!fieldConfigOpen) return;
    const next = compactFields(pendingCustomFields);
    setFieldsByKind(fieldConfigOpen, next);
    setFixedFieldsByKind(fieldConfigOpen, compactFields(pendingFixedFields).filter(field => next.some(item => normalizeFieldName(item) === normalizeFieldName(field))));
    setFieldConfigOpen(null);
  };

  const addPendingCustomField = () => {
    const field = newCustomField.trim();
    if (!field) return;
    const exists = pendingCustomFields.some(item => normalizeFieldName(item) === normalizeFieldName(field));
    setPendingCustomFields(prev => (exists ? prev : [...prev, field]));
    setNewCustomField('');
  };

  const addBulkFields = () => {
    const fields = parseBulkFields(bulkFieldText);
    if (fields.length === 0) {
      message.warning('请先粘贴字段');
      return;
    }
    const existing = new Set(pendingCustomFields.map(normalizeFieldName));
    const nextFields = fields.filter(field => !existing.has(normalizeFieldName(field)));
    setPendingCustomFields(prev => compactFields([...prev, ...nextFields]));
    setBulkFieldText('');
  };

  const commitScoreImport = (records: Record<string, string>[], fieldsForCustom = customFields) => {
    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    const sourceRows = [...loadFunctionalAssessmentSourceRows()];
    let updated = 0;
    let created = 0;
    let skipped = 0;

    records.forEach((record, index) => {
      const period = readCell(record, ['考核年月', '年月', 'period']) || filters.period;
      const employeeNo = readCell(record, ['工号', '员工工号', 'employeeNo']);
      const oaUserId = readCell(record, ['OA用户ID', 'OA 用户ID', 'oaUserId']);
      const employeeName = readCell(record, ['姓名', '被考核人', '人员', 'employeeName']);
      const department = readCell(record, ['一级部门', '部门', 'department']);
      const secondDepartment = readCell(record, ['二级部门', 'secondDepartment']);
      const position = readCell(record, ['岗位', '职位', 'position']);
      const oaProcessNo = readCell(record, ['OA流程编号', '流程编号', 'oaProcessNo']);

      if (!period || !employeeName) {
        skipped += 1;
        return;
      }

      const matchedIndex = sourceRows.findIndex(row => {
        if (oaProcessNo && row.oaProcessNo === oaProcessNo) return true;
        if (employeeNo && row.employeeNo === employeeNo && row.period === period) return true;
        if (oaUserId && row.oaUserId === oaUserId && row.period === period) return true;
        if (!employeeNo && !oaUserId && row.employeeName === employeeName && row.period === period && row.department === department) return true;
        return false;
      });
      const matched = matchedIndex >= 0 ? sourceRows[matchedIndex] : undefined;

      const finalScore = parseNumberCell(readCell(record, ['绩效得分', '最终考核得分', '最终得分', 'finalScore']));
      const subtotalScore = parseNumberCell(readCell(record, ['考核得分小计', '得分小计', 'subtotalScore']));
      const dynamicScore = parseNumberCell(readCell(record, ['动态指标得分', 'dynamicScore']));
      const managerScore = parseNumberCell(readCell(record, ['主管评分', 'managerScore']));
      const bonusScore = parseNumberCell(readCell(record, ['绩效加分', '加分项', 'bonusScore']));
      const deductionScore = parseNumberCell(readCell(record, ['减分项', 'deductionScore']));
      const peerScore = parseNumberCell(readCell(record, ['互评分', 'peerScore']));
      const attendanceDays = parseNumberCell(readCell(record, ['出勤天数', 'attendanceDays']));
      const latePenaltyAmount = parseNumberCell(readCell(record, ['迟到扣款', 'latePenaltyAmount']));
      const missedPunchPenaltyAmount = parseNumberCell(readCell(record, ['漏卡扣款', 'missedPunchPenaltyAmount']));
      const remark = readCell(record, ['调整原因/备注', '备注', 'remark']);
      const dataStatus = normalizeDataStatus(readCell(record, ['数据状态', 'dataStatus']));

      const nextRow: FunctionalAssessmentSourceRow = {
        id: matched?.id || `oa-import-${Date.now()}-${index}`,
        period,
        employeeName,
        employeeNo: employeeNo || matched?.employeeNo || '',
        oaUserId: oaUserId || matched?.oaUserId || '',
        department: department || matched?.department || '',
        secondDepartment: secondDepartment || matched?.secondDepartment || '',
        position: position || matched?.position || '',
        oaProcessNo: oaProcessNo || matched?.oaProcessNo || `OA-IMPORT-${period}-${employeeNo || oaUserId || index}`,
        processStatus: normalizeProcessStatus(readCell(record, ['流程状态', 'processStatus']) || matched?.processStatus || ''),
        approvedAt: readCell(record, ['审批完成时间', 'approvedAt']) || matched?.approvedAt || '',
        finalScore: finalScore ?? matched?.finalScore ?? 0,
        subtotalScore: subtotalScore ?? matched?.subtotalScore ?? 0,
        dynamicScore: dynamicScore ?? matched?.dynamicScore ?? 0,
        managerScore: managerScore ?? matched?.managerScore ?? 0,
        bonusScore: bonusScore ?? matched?.bonusScore ?? 0,
        deductionScore: deductionScore ?? matched?.deductionScore ?? 0,
        peerScore: peerScore ?? matched?.peerScore ?? 0,
        vetoResult: normalizeVetoResult(readCell(record, ['一票否决结果', '一票否决', 'vetoResult']) || matched?.vetoResult || ''),
        syncedAt: readCell(record, ['导入时间', '同步时间', 'syncedAt']) || now,
        personMatched: dataStatus === 'PERSON_UNMATCHED' ? false : matched?.personMatched ?? true,
        attendanceDays: attendanceDays ?? matched?.attendanceDays ?? 0,
        latePenaltyAmount: latePenaltyAmount ?? matched?.latePenaltyAmount ?? 0,
        missedPunchPenaltyAmount: missedPunchPenaltyAmount ?? matched?.missedPunchPenaltyAmount ?? 0,
        remark: remark || matched?.remark || '',
        customFields: {
          ...(matched?.customFields || {}),
          ...Object.fromEntries(fieldsForCustom.map(field => [field, readCell(record, [field]) || matched?.customFields?.[field] || ''])),
        },
      };

      if (matchedIndex >= 0) {
        sourceRows[matchedIndex] = nextRow;
        updated += 1;
      } else {
        sourceRows.unshift(nextRow);
        created += 1;
      }
    });

    saveFunctionalAssessmentSourceRows(sourceRows);
    setRows(buildFunctionalAssessmentRows(loadPerformanceBases()));
    setAppliedFilters(filters);
    message.success(`导入完成：更新 ${updated} 条，新增 ${created} 条，跳过 ${skipped} 条`);
  };

  const commitPreviewImport = (kind: Exclude<ImportTabKey, 'score'>, records: Record<string, string>[]) => {
    if (kind === 'attendance') {
      setAttendanceRows(records);
      saveStoredRows(ATTENDANCE_ROWS_STORAGE_KEY, records);
      message.success(`考勤导入完成：${records.length} 条`);
      return;
    }
    setDeductionRows(records);
    saveStoredRows(DEDUCTION_ROWS_STORAGE_KEY, records);
    message.success(`社保公积金个税导入完成：${records.length} 条`);
  };

  const handleImportRows = (kind: ImportTabKey, records: Record<string, string>[]) => {
    const fields = getFieldsByKind(kind);
    const unknownFields = collectUnknownFields(records, fields, []);

    if (unknownFields.length > 0) {
      setUnknownReview({ kind, records, unknownFields, selectedFields: [] });
      return;
    }

    if (kind === 'score') {
      commitScoreImport(records);
      return;
    }
    commitPreviewImport(kind, records);
  };

  const confirmUnknownFields = () => {
    if (!unknownReview) return;
    const nextFields = compactFields(unknownReview.selectedFields);
    if (unknownReview.kind === 'score') {
      const merged = compactFields([...customFields, ...nextFields]);
      setCustomFields(merged);
      saveStoredFields(CUSTOM_FIELD_STORAGE_KEY, merged);
      commitScoreImport(unknownReview.records, merged);
    } else if (unknownReview.kind === 'attendance') {
      const merged = compactFields([...attendanceFields, ...nextFields]);
      setAttendanceFields(merged);
      saveStoredFields(ATTENDANCE_FIELD_STORAGE_KEY, merged);
      commitPreviewImport('attendance', unknownReview.records);
    } else {
      const merged = compactFields([...deductionFields, ...nextFields]);
      setDeductionFields(merged);
      saveStoredFields(DEDUCTION_FIELD_STORAGE_KEY, merged);
      commitPreviewImport('deduction', unknownReview.records);
    }

    setUnknownReview(null);
  };

  const handlePreviewCellEdit = (kind: Exclude<ImportTabKey, 'score'>, rowIndex: number, field: string, value: string) => {
    const updater = (rowsData: Record<string, string>[]) =>
      rowsData.map((row, index) => (index === rowIndex ? { ...row, [field]: value } : row));
    if (kind === 'attendance') {
      const nextRows = updater(attendanceRows);
      setAttendanceRows(nextRows);
      saveStoredRows(ATTENDANCE_ROWS_STORAGE_KEY, nextRows);
      return;
    }
    const nextRows = updater(deductionRows);
    setDeductionRows(nextRows);
    saveStoredRows(DEDUCTION_ROWS_STORAGE_KEY, nextRows);
  };

  const handleScoreCellEdit = (rowId: string, field: string, value: string) => {
    const numberFields: Record<string, keyof FunctionalAssessmentSourceRow> = {
      绩效得分: 'finalScore',
      绩效加分: 'bonusScore',
    };
    const textFields: Record<string, keyof FunctionalAssessmentSourceRow> = {
      姓名: 'employeeName',
      一级部门: 'department',
      二级部门: 'secondDepartment',
      岗位: 'position',
    };
    const sourceRows = loadFunctionalAssessmentSourceRows();
    const nextRows = sourceRows.map(row => {
      if (row.id !== rowId) return row;
      const numberKey = numberFields[field];
      if (numberKey) return { ...row, [numberKey]: Number(value) || 0 };
      const textKey = textFields[field];
      if (textKey) return { ...row, [textKey]: value };
      return { ...row, customFields: { ...(row.customFields || {}), [field]: value } };
    });
    saveFunctionalAssessmentSourceRows(nextRows);
    setRows(buildFunctionalAssessmentRows(loadPerformanceBases()));
  };

  const renderPreviewTable = (
    title: string,
    rowsData: Record<string, string>[],
    fields: string[],
    fixedFields: string[],
  ) => {
    const visibleFields = fields.filter(field => field !== '序号');
    return (
      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 bg-slate-50/70 px-4 py-3">
          <div>
            <div className="text-base font-semibold text-gray-900">{title}</div>
            <div className="text-xs text-gray-500">仅展示已识别字段；表格内部支持横向和纵向滚动。</div>
          </div>
          <div className="text-sm text-gray-500">{rowsData.length} 条</div>
        </div>
        {rowsData.length > 0 ? (
          <Table
            rowKey={(_record, index) => String(index)}
            size="small"
            columns={buildPreviewColumns(visibleFields, fixedFields, (rowIndex, field, value) => {
              handlePreviewCellEdit(title.includes('考勤') ? 'attendance' : 'deduction', rowIndex, field, value);
            })}
            dataSource={rowsData}
            pagination={false}
            scroll={{ x: Math.max(visibleFields.length * 140, 900), y: 'calc(100vh - 430px)' }}
            bordered
            className="[&_.ant-table-cell]:!align-middle [&_.ant-table-cell]:!border-gray-100 [&_.ant-table-cell]:!py-2 [&_.ant-table-tbody>tr:hover>td]:!bg-sky-50/60 [&_.ant-table-thead>tr>th]:!bg-slate-50 [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:!text-slate-700"
            rowClassName={(_, index) => (index % 2 === 0 ? 'bg-white' : 'bg-slate-50/50')}
          />
        ) : (
          <div className="py-14">
            <Empty description="暂无导入数据" />
          </div>
        )}
      </div>
    );
  };

  const tabItems = [
    {
      key: 'attendance',
      label: '考勤导入',
      children: (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button icon={<Settings className="h-4 w-4" />} onClick={() => openFieldConfig('attendance')}>
              字段配置
            </Button>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen('attendance')}>
              导入考勤 Excel
            </Button>
          </div>
          {renderPreviewTable('考勤数据预览', attendanceRows, attendanceFields, attendanceFixedFields)}
        </div>
      ),
    },
    {
      key: 'score',
      label: 'OA职能评分导入',
      children: (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button icon={<Settings className="h-4 w-4" />} onClick={() => openFieldConfig('score')}>
              字段配置
            </Button>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen('score')}>
              导入评分 Excel
            </Button>
          </div>
          <AssessmentItemListView rows={filteredRows} loading={loading} customFields={customFields} visibleFields={customFields} fixedFields={scoreFixedFields} onEdit={handleScoreCellEdit} />
        </div>
      ),
    },
    {
      key: 'deduction',
      label: '社保公积金个税导入',
      children: (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
            <Button icon={<Settings className="h-4 w-4" />} onClick={() => openFieldConfig('deduction')}>
              字段配置
            </Button>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen('deduction')}>
              导入社保公积金个税 Excel
            </Button>
          </div>
          {renderPreviewTable('社保公积金个税数据预览', deductionRows, deductionFields, deductionFixedFields)}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">职能数据配置</h1>
            <p className="mt-1 text-sm text-gray-500">按职能板块拆分导入考勤、OA职能评分、社保公积金个税数据。</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">考核年月</label>
            <DatePicker
              picker="month"
              value={filters.period ? dayjs(filters.period) : null}
              onChange={value => setFilters(prev => ({ ...prev, period: value ? value.format('YYYY-MM') : '' }))}
              className="w-full"
              allowClear={false}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">部门</label>
            <Select
              allowClear
              value={filters.department}
              options={departmentOptions}
              placeholder="全部部门"
              onChange={value => setFilters(prev => ({ ...prev, department: value }))}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">人员姓名/工号</label>
            <Input
              value={filters.keyword}
              placeholder="搜索姓名、工号或 OA ID"
              onChange={event => setFilters(prev => ({ ...prev, keyword: event.target.value }))}
              onPressEnter={handleQuery}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button type="primary" icon={<Search className="h-4 w-4" />} onClick={handleQuery} className="flex-1">
              查询
            </Button>
            <Button onClick={handleReset}>重置</Button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <Tabs activeKey={activeTab} onChange={key => setActiveTab(key as ImportTabKey)} items={tabItems} />
      </div>

      <Modal
        title="字段配置"
        open={Boolean(fieldConfigOpen)}
        onOk={applyFieldConfig}
        onCancel={() => setFieldConfigOpen(null)}
        okText="应用"
        cancelText="取消"
      >
        <Space.Compact className="mb-3 w-full">
          <Input
            value={newCustomField}
            placeholder="输入新增字段名，需要与 Excel 表头一致"
            onChange={event => setNewCustomField(event.target.value)}
            onPressEnter={addPendingCustomField}
          />
          <Button icon={<Plus className="h-4 w-4" />} onClick={addPendingCustomField}>
            添加
          </Button>
        </Space.Compact>
        <Button className="mb-3" onClick={() => setBulkFieldOpen(prev => !prev)}>
          批量导入字段
        </Button>
        {bulkFieldOpen && (
          <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
            <Input.TextArea
              value={bulkFieldText}
              rows={4}
              placeholder={'粘贴 Excel 表头，例如：skill/MCP名\t类型\t地址\t描述'}
              onChange={event => setBulkFieldText(event.target.value)}
            />
            <div className="mt-2 flex justify-end">
              <Button type="primary" onClick={addBulkFields}>
                识别并加入
              </Button>
            </div>
          </div>
        )}
        <div className="max-h-80 space-y-2 overflow-y-auto rounded-lg border border-gray-100 bg-gray-50/60 p-2">
          {pendingCustomFields.length === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无字段" />}
          {pendingCustomFields.map(field => (
            <div key={field} className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2">
              <Input
                className="min-w-48 flex-1"
                value={field}
                onChange={event =>
                  setPendingCustomFields(prev =>
                    compactFields(prev.map(item => (item === field ? event.target.value : item))),
                  )
                }
              />
              <Checkbox
                checked={pendingFixedFields.some(item => normalizeFieldName(item) === normalizeFieldName(field))}
                onChange={event =>
                  setPendingFixedFields(prev =>
                    event.target.checked
                      ? compactFields([...prev, field])
                      : prev.filter(item => normalizeFieldName(item) !== normalizeFieldName(field)),
                  )
                }
              >
                固定
              </Checkbox>
              <Button
                type="text"
                danger
                icon={<Trash2 className="h-4 w-4" />}
                onClick={() => {
                  setPendingCustomFields(prev => prev.filter(item => item !== field));
                  setPendingFixedFields(prev => prev.filter(item => normalizeFieldName(item) !== normalizeFieldName(field)));
                }}
              />
            </div>
          ))}
        </div>
      </Modal>

      <Modal
        title="发现未识别字段"
        open={Boolean(unknownReview)}
        onOk={confirmUnknownFields}
        onCancel={() => setUnknownReview(null)}
        okText="确认导入"
        cancelText="取消"
      >
        <p className="mb-3 text-sm text-gray-600">以下字段不在当前 Tab 的已知字段中。勾选后会作为新增字段保留；不勾选则本次导入忽略这些字段。</p>
        <Checkbox
          className="mb-3"
          indeterminate={Boolean(
            unknownReview &&
              unknownReview.selectedFields.length > 0 &&
              unknownReview.selectedFields.length < unknownReview.unknownFields.length,
          )}
          checked={Boolean(unknownReview && unknownReview.selectedFields.length === unknownReview.unknownFields.length)}
          onChange={event =>
            setUnknownReview(prev =>
              prev ? { ...prev, selectedFields: event.target.checked ? [...prev.unknownFields] : [] } : prev,
            )
          }
        >
          全选
        </Checkbox>
        <div className="max-h-[52vh] overflow-y-auto pr-2">
          <Checkbox.Group
            className="grid w-full grid-cols-1 gap-2"
            value={unknownReview?.selectedFields || []}
            onChange={values =>
              setUnknownReview(prev => (prev ? { ...prev, selectedFields: values.map(value => String(value)) } : prev))
            }
          >
            {unknownReview?.unknownFields.map(field => (
              <Checkbox key={field} value={field}>
                {field}
              </Checkbox>
            ))}
          </Checkbox.Group>
        </div>
      </Modal>

      <ExcelImportModal
        isOpen={importOpen === 'attendance'}
        onClose={() => setImportOpen(null)}
        title="导入考勤 Excel"
        expectedColumns={attendanceFields}
        onImport={records => handleImportRows('attendance', records)}
      />

      <ExcelImportModal
        isOpen={importOpen === 'score'}
        onClose={() => setImportOpen(null)}
        title="导入 OA 职能评分 Excel"
        expectedColumns={customFields}
        onImport={records => handleImportRows('score', records)}
      />

      <ExcelImportModal
        isOpen={importOpen === 'deduction'}
        onClose={() => setImportOpen(null)}
        title="导入社保公积金个税 Excel"
        expectedColumns={deductionFields}
        onImport={records => handleImportRows('deduction', records)}
      />
    </div>
  );
};

export default AssessmentItemView;

