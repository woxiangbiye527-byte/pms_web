import React, { useEffect, useMemo, useState } from 'react';
import { Button, Card, Checkbox, DatePicker, Input, Modal, Select, Space, Statistic, message } from 'antd';
import dayjs from 'dayjs';
import { RotateCcw, Search, Settings, Upload } from 'lucide-react';
import AssessmentItemListView, { type PmsAssessmentField } from './AssessmentItemListView';
import { ExcelImportModal } from '@/components/upload/ExcelImportModal';
import {
  buildFunctionalAssessmentRows,
  clearAssessmentAdjustments,
  functionalAssessmentSourceChangeEvent,
  functionalBaseChangeEvent,
  loadFunctionalAssessmentSourceRows,
  loadPerformanceBases,
  saveFunctionalAssessmentSourceRows,
  saveAssessmentAdjustment,
} from '@/api/functionalAssessmentApi';
import type {
  FunctionalAssessmentAdjustment,
  FunctionalAssessmentRow,
  FunctionalDataStatus,
  FunctionalProcessStatus,
} from '@/types/functionalAssessment';
import type { FunctionalAssessmentSourceRow } from '@/api/functionalAssessmentApi';

const processStatusOptions: Array<{ label: string; value: FunctionalProcessStatus }> = [
  { label: '已完成', value: 'COMPLETED' },
  { label: '审批中', value: 'APPROVING' },
  { label: '已退回', value: 'RETURNED' },
  { label: '已撤销', value: 'REVOKED' },
];

const dataStatusOptions: Array<{ label: string; value: FunctionalDataStatus }> = [
  { label: '正常', value: 'NORMAL' },
  { label: '人员未匹配', value: 'PERSON_UNMATCHED' },
  { label: '缺少基数', value: 'MISSING_BASE' },
  { label: '流程未完成', value: 'PROCESS_UNFINISHED' },
  { label: '一票否决', value: 'VETO' },
];

interface FilterState {
  period: string;
  department?: string;
  processStatus?: FunctionalProcessStatus;
  dataStatus?: FunctionalDataStatus;
  keyword: string;
}

const defaultFilters: FilterState = {
  period: '2026-06',
  keyword: '',
};

const pmsFieldOptions: Array<{ label: string; value: PmsAssessmentField }> = [
  { label: '绩效基数', value: 'performanceBase' },
  { label: '出勤天数', value: 'attendanceDays' },
  { label: '迟到扣款', value: 'latePenaltyAmount' },
  { label: '漏卡扣款', value: 'missedPunchPenaltyAmount' },
  { label: '调整原因/备注', value: 'remark' },
];

const importExpectedColumns = [
  '考核年月',
  '被考核人',
  '工号',
  'OA用户ID',
  '部门',
  '岗位',
  'OA流程编号',
  '流程状态',
  '审批完成时间',
  '最终考核得分',
  '考核得分小计',
  '动态指标得分',
  '主管评分',
  '加分项',
  '减分项',
  '互评分',
  '一票否决结果',
  '出勤天数',
  '迟到扣款',
  '漏卡扣款',
  '调整原因/备注',
];

const readCell = (record: Record<string, string>, names: string[]) => {
  const entries = Object.entries(record).map(([key, value]) => [key.trim(), value] as const);
  const matched = entries.find(([key]) => names.some(name => key === name || key.toLowerCase() === name.toLowerCase()));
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

const hasAnyCell = (record: Record<string, string>, names: string[]) => names.some(name => readCell(record, [name]));

export const AssessmentItemView: React.FC = () => {
  const [rows, setRows] = useState<FunctionalAssessmentRow[]>(() => buildFunctionalAssessmentRows());
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [appliedFilters, setAppliedFilters] = useState<FilterState>(defaultFilters);
  const [loading, setLoading] = useState(false);
  const [pmsConfigOpen, setPmsConfigOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [visiblePmsFields, setVisiblePmsFields] = useState<PmsAssessmentField[]>([]);
  const [pendingPmsFields, setPendingPmsFields] = useState<PmsAssessmentField[]>([]);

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
    () => Array.from(new Set(rows.map(row => row.department))).map(value => ({ label: value, value })),
    [rows],
  );

  const filteredRows = useMemo(() => {
    const keyword = appliedFilters.keyword.trim().toLowerCase();
    return rows.filter(row => {
      if (appliedFilters.period && row.period !== appliedFilters.period) return false;
      if (appliedFilters.department && row.department !== appliedFilters.department) return false;
      if (appliedFilters.processStatus && row.processStatus !== appliedFilters.processStatus) return false;
      if (appliedFilters.dataStatus && row.dataStatus !== appliedFilters.dataStatus) return false;
      if (keyword) {
        const haystack = `${row.employeeName} ${row.employeeNo} ${row.oaUserId}`.toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });
  }, [appliedFilters, rows]);

  const stats = useMemo(() => {
    const abnormal = rows.filter(row => row.dataStatus !== 'NORMAL').length;
    const completed = rows.filter(row => row.processStatus === 'COMPLETED').length;
    return {
      total: rows.length,
      normal: rows.length - abnormal,
      abnormal,
      completed,
    };
  }, [rows]);

  const handleFieldChange = (rowId: string, patch: Partial<FunctionalAssessmentAdjustment>) => {
    const current = rows.find(row => row.id === rowId);
    if (current) {
      saveAssessmentAdjustment(rowId, {
        attendanceDays: patch.attendanceDays ?? current.attendanceDays,
        latePenaltyAmount: patch.latePenaltyAmount ?? current.latePenaltyAmount,
        missedPunchPenaltyAmount: patch.missedPunchPenaltyAmount ?? current.missedPunchPenaltyAmount,
        remark: patch.remark ?? current.remark,
      });
    }
    setRows(prev =>
      prev.map(row =>
        row.id === rowId
          ? {
              ...row,
              ...patch,
            }
          : row,
      ),
    );
  };

  const handleQuery = () => {
    setAppliedFilters(filters);
  };

  const handleReset = () => {
    setFilters(defaultFilters);
    setAppliedFilters(defaultFilters);
  };

  const handleResetDemoAdjustments = () => {
    clearAssessmentAdjustments();
    refreshRows();
    message.success('已重置 PMS 行内调整字段');
  };

  const openPmsConfig = () => {
    setPendingPmsFields(visiblePmsFields);
    setPmsConfigOpen(true);
  };

  const applyPmsConfig = () => {
    setVisiblePmsFields(pendingPmsFields);
    setPmsConfigOpen(false);
  };

  const handleImportRows = (records: Record<string, string>[]) => {
    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    const sourceRows = [...loadFunctionalAssessmentSourceRows()];
    let updated = 0;
    let created = 0;
    let skipped = 0;
    let importedEditable = false;

    records.forEach((record, index) => {
      const period = readCell(record, ['考核年月', '年月', 'period']) || filters.period;
      const employeeNo = readCell(record, ['工号', '员工工号', 'employeeNo']);
      const oaUserId = readCell(record, ['OA用户ID', 'OA 用户ID', 'oaUserId']);
      const employeeName = readCell(record, ['被考核人', '人员', '姓名', 'employeeName']);
      const department = readCell(record, ['部门', 'department']);
      const position = readCell(record, ['岗位', '职位', 'position']);
      const oaProcessNo = readCell(record, ['OA流程编号', '流程编号', 'oaProcessNo']);

      if (!period || !employeeName || (!employeeNo && !oaUserId && !oaProcessNo)) {
        skipped += 1;
        return;
      }

      const matchedIndex = sourceRows.findIndex(row => {
        if (oaProcessNo && row.oaProcessNo === oaProcessNo) return true;
        if (employeeNo && row.employeeNo === employeeNo && row.period === period) return true;
        if (oaUserId && row.oaUserId === oaUserId && row.period === period) return true;
        return false;
      });
      const matched = matchedIndex >= 0 ? sourceRows[matchedIndex] : undefined;

      const finalScore = parseNumberCell(readCell(record, ['最终考核得分', '最终得分', 'finalScore']));
      const subtotalScore = parseNumberCell(readCell(record, ['考核得分小计', '得分小计', 'subtotalScore']));
      const dynamicScore = parseNumberCell(readCell(record, ['动态指标得分', 'dynamicScore']));
      const managerScore = parseNumberCell(readCell(record, ['主管评分', 'managerScore']));
      const bonusScore = parseNumberCell(readCell(record, ['加分项', 'bonusScore']));
      const deductionScore = parseNumberCell(readCell(record, ['减分项', 'deductionScore']));
      const peerScore = parseNumberCell(readCell(record, ['互评分', 'peerScore']));
      const attendanceDays = parseNumberCell(readCell(record, ['出勤天数', 'attendanceDays']));
      const latePenaltyAmount = parseNumberCell(readCell(record, ['迟到扣款', 'latePenaltyAmount']));
      const missedPunchPenaltyAmount = parseNumberCell(readCell(record, ['漏卡扣款', 'missedPunchPenaltyAmount']));
      const remark = readCell(record, ['调整原因/备注', '备注', 'remark']);

      const nextRow: FunctionalAssessmentSourceRow = {
        id: matched?.id || `oa-import-${Date.now()}-${index}`,
        period,
        employeeName,
        employeeNo: employeeNo || matched?.employeeNo || '',
        oaUserId: oaUserId || matched?.oaUserId || '',
        department: department || matched?.department || '',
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
        personMatched:
          readCell(record, ['数据状态', 'dataStatus']) === '人员未匹配'
            ? false
            : matched?.personMatched ?? true,
        attendanceDays: attendanceDays ?? matched?.attendanceDays ?? 0,
        latePenaltyAmount: latePenaltyAmount ?? matched?.latePenaltyAmount ?? 0,
        missedPunchPenaltyAmount: missedPunchPenaltyAmount ?? matched?.missedPunchPenaltyAmount ?? 0,
        remark: remark || matched?.remark || '',
      };

      if (matchedIndex >= 0) {
        sourceRows[matchedIndex] = nextRow;
        updated += 1;
      } else {
        sourceRows.unshift(nextRow);
        created += 1;
      }

      const hasEditableField = hasAnyCell(record, ['出勤天数', 'attendanceDays', '迟到扣款', 'latePenaltyAmount', '漏卡扣款', 'missedPunchPenaltyAmount', '调整原因/备注', '备注', 'remark']);
      if (hasEditableField) {
        importedEditable = true;
        saveAssessmentAdjustment(nextRow.id, {
          attendanceDays: nextRow.attendanceDays,
          latePenaltyAmount: nextRow.latePenaltyAmount,
          missedPunchPenaltyAmount: nextRow.missedPunchPenaltyAmount,
          remark: nextRow.remark,
        });
      }
    });

    saveFunctionalAssessmentSourceRows(sourceRows);
    setRows(buildFunctionalAssessmentRows(loadPerformanceBases()));
    setAppliedFilters(filters);
    if (importedEditable) {
      const importedFields: PmsAssessmentField[] = ['attendanceDays', 'latePenaltyAmount', 'missedPunchPenaltyAmount', 'remark'];
      setVisiblePmsFields(prev => Array.from(new Set([...prev, ...importedFields])));
    }
    message.success(`导入完成：更新 ${updated} 条，新增 ${created} 条，跳过 ${skipped} 条`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">职能评分</h1>
            <p className="mt-1 text-sm text-gray-500">
              通过 Excel 导入 OA 评分数据；PMS 核算字段可通过字段配置按需追加展示。
            </p>
          </div>
          <Space wrap>
            <Button icon={<Settings className="h-4 w-4" />} onClick={openPmsConfig}>
              配置 PMS 字段
            </Button>
            <Button icon={<Upload className="h-4 w-4" />} onClick={() => setImportOpen(true)}>
              导入评分 Excel
            </Button>
            <Button icon={<RotateCcw className="h-4 w-4" />} onClick={handleResetDemoAdjustments}>
              重置行内调整
            </Button>
          </Space>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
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
            <label className="mb-1 block text-xs font-semibold text-gray-500">流程状态</label>
            <Select
              allowClear
              value={filters.processStatus}
              options={processStatusOptions}
              placeholder="全部状态"
              onChange={value => setFilters(prev => ({ ...prev, processStatus: value }))}
              className="w-full"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-gray-500">数据状态</label>
            <Select
              allowClear
              value={filters.dataStatus}
              options={dataStatusOptions}
              placeholder="全部状态"
              onChange={value => setFilters(prev => ({ ...prev, dataStatus: value }))}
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

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <Card size="small">
          <Statistic title="OA 评分记录" value={stats.total} suffix="条" />
        </Card>
        <Card size="small">
          <Statistic title="正常数据" value={stats.normal} suffix="条" valueStyle={{ color: '#16a34a' }} />
        </Card>
        <Card size="small">
          <Statistic title="异常提示" value={stats.abnormal} suffix="条" valueStyle={{ color: '#ea580c' }} />
        </Card>
        <Card size="small">
          <Statistic title="已完成流程" value={stats.completed} suffix="条" valueStyle={{ color: '#4f46e5' }} />
        </Card>
      </div>

      <AssessmentItemListView
        rows={filteredRows}
        loading={loading}
        visiblePmsFields={visiblePmsFields}
        onChange={handleFieldChange}
      />

      <Modal
        title="配置 PMS 核算字段"
        open={pmsConfigOpen}
        onOk={applyPmsConfig}
        onCancel={() => setPmsConfigOpen(false)}
        okText="应用"
        cancelText="取消"
      >
        <Checkbox.Group
          value={pendingPmsFields}
          onChange={checked => setPendingPmsFields(checked as PmsAssessmentField[])}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          options={pmsFieldOptions}
        />
      </Modal>

      <ExcelImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="导入职能评分 Excel"
        expectedColumns={importExpectedColumns}
        onImport={handleImportRows}
      />
    </div>
  );
};

export default AssessmentItemView;
