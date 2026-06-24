import type {
  FunctionalAssessmentAdjustment,
  FunctionalAssessmentRow,
  FunctionalDataStatus,
  PerformanceBaseRecord,
} from '@/types/functionalAssessment';

const BASE_STORAGE_KEY = 'pms_functional_performance_bases';
const ASSESSMENT_SOURCE_STORAGE_KEY = 'pms_functional_assessment_source_rows';
const ADJUSTMENT_STORAGE_KEY = 'pms_functional_assessment_adjustments';
const BASE_CHANGE_EVENT = 'pms:functional-base-change';
const ASSESSMENT_SOURCE_CHANGE_EVENT = 'pms:functional-assessment-source-change';

const nowText = () => new Date().toLocaleString('zh-CN', { hour12: false });

export const functionalBaseChangeEvent = BASE_CHANGE_EVENT;
export const functionalAssessmentSourceChangeEvent = ASSESSMENT_SOURCE_CHANGE_EVENT;

export type FunctionalAssessmentSourceRow = Omit<FunctionalAssessmentRow, 'dataStatus' | 'performanceBase'>;

export const mockPerformanceBases: PerformanceBaseRecord[] = [
  {
    id: 'base-zhangsan-2026-06',
    period: '2026-06',
    employeeName: '张三',
    employeeNo: 'FIN001',
    department: '财务部',
    position: '会计主管',
    baseAmount: 8200,
    effectiveMonth: '2026-06',
    status: 'ACTIVE',
    maintainer: '绩效管理员',
    maintainedAt: '2026-06-01 09:00:00',
    remark: '财务职能岗标准基数',
  },
  {
    id: 'base-lisi-2026-06',
    period: '2026-06',
    employeeName: '李四',
    employeeNo: 'HR002',
    department: '人力资源部',
    position: 'HRBP',
    baseAmount: 7600,
    effectiveMonth: '2026-06',
    status: 'ACTIVE',
    maintainer: '绩效管理员',
    maintainedAt: '2026-06-01 09:10:00',
    remark: '人力资源职能岗',
  },
  {
    id: 'base-wangwu-2026-06',
    period: '2026-06',
    employeeName: '王五',
    employeeNo: 'ADM003',
    department: '行政部',
    position: '行政专员',
    baseAmount: 6200,
    effectiveMonth: '2026-06',
    status: 'ACTIVE',
    maintainer: '行政维护人',
    maintainedAt: '2026-06-01 09:20:00',
  },
  {
    id: 'base-zhaoliu-2026-06',
    period: '2026-06',
    employeeName: '赵六',
    employeeNo: 'FIN004',
    department: '财务部',
    position: '出纳',
    baseAmount: 6800,
    effectiveMonth: '2026-06',
    status: 'ACTIVE',
    maintainer: '绩效管理员',
    maintainedAt: '2026-06-01 09:30:00',
  },
  {
    id: 'base-zhouba-2026-06',
    period: '2026-06',
    employeeName: '周八',
    employeeNo: 'AUD006',
    department: '审计部',
    position: '审计经理',
    baseAmount: 9000,
    effectiveMonth: '2026-06',
    status: 'ACTIVE',
    maintainer: '审计维护人',
    maintainedAt: '2026-06-01 09:40:00',
  },
  {
    id: 'base-wujiu-2026-06',
    period: '2026-06',
    employeeName: '吴九',
    employeeNo: 'HR007',
    department: '人力资源部',
    position: '招聘专员',
    baseAmount: 6500,
    effectiveMonth: '2026-06',
    status: 'INACTIVE',
    maintainer: '绩效管理员',
    maintainedAt: '2026-05-28 16:00:00',
    remark: '演示停用基数',
  },
  {
    id: 'base-zhengshi-2026-06',
    period: '2026-06',
    employeeName: '郑十',
    employeeNo: 'ADM008',
    department: '行政部',
    position: '行政主管',
    baseAmount: 7200,
    effectiveMonth: '2026-06',
    status: 'ACTIVE',
    maintainer: '行政维护人',
    maintainedAt: '2026-06-01 09:50:00',
    remark: '含迟到扣款和漏卡扣款演示',
  },
];

const mockOaRows: FunctionalAssessmentSourceRow[] = [
  {
    id: 'oa-001',
    period: '2026-06',
    employeeName: '张三',
    employeeNo: 'FIN001',
    oaUserId: 'oa_zhangsan',
    department: '财务部',
    position: '会计主管',
    oaProcessNo: 'OA-PERF-202606-001',
    processStatus: 'COMPLETED',
    approvedAt: '2026-06-28 18:12:00',
    finalScore: 92,
    subtotalScore: 84,
    dynamicScore: 18,
    managerScore: 42,
    bonusScore: 4,
    deductionScore: 1,
    peerScore: 29,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 22,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: '',
  },
  {
    id: 'oa-002',
    period: '2026-06',
    employeeName: '李四',
    employeeNo: 'HR002',
    oaUserId: 'oa_lisi',
    department: '人力资源部',
    position: 'HRBP',
    oaProcessNo: 'OA-PERF-202606-002',
    processStatus: 'COMPLETED',
    approvedAt: '2026-06-28 17:35:00',
    finalScore: 86,
    subtotalScore: 80,
    dynamicScore: 15,
    managerScore: 39,
    bonusScore: 3,
    deductionScore: 2,
    peerScore: 25,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 22,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: '',
  },
  {
    id: 'oa-003',
    period: '2026-06',
    employeeName: '王五',
    employeeNo: 'ADM003',
    oaUserId: 'oa_wangwu',
    department: '行政部',
    position: '行政专员',
    oaProcessNo: 'OA-PERF-202606-003',
    processStatus: 'APPROVING',
    approvedAt: '',
    finalScore: 0,
    subtotalScore: 0,
    dynamicScore: 0,
    managerScore: 0,
    bonusScore: 0,
    deductionScore: 0,
    peerScore: 0,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 0,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: '流程审批中，暂不正式计算',
  },
  {
    id: 'oa-004',
    period: '2026-06',
    employeeName: '赵六',
    employeeNo: 'FIN004',
    oaUserId: 'oa_zhaoliu',
    department: '财务部',
    position: '出纳',
    oaProcessNo: 'OA-PERF-202606-004',
    processStatus: 'RETURNED',
    approvedAt: '',
    finalScore: 0,
    subtotalScore: 0,
    dynamicScore: 0,
    managerScore: 0,
    bonusScore: 0,
    deductionScore: 0,
    peerScore: 0,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 0,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: 'OA流程退回',
  },
  {
    id: 'oa-005',
    period: '2026-06',
    employeeName: '陈七',
    employeeNo: 'IT005',
    oaUserId: 'oa_chenqi',
    department: '信息部',
    position: '运维工程师',
    oaProcessNo: 'OA-PERF-202606-005',
    processStatus: 'COMPLETED',
    approvedAt: '2026-06-28 16:20:00',
    finalScore: 78,
    subtotalScore: 73,
    dynamicScore: 14,
    managerScore: 35,
    bonusScore: 1,
    deductionScore: 4,
    peerScore: 27,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 22,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: '演示缺少基数',
  },
  {
    id: 'oa-006',
    period: '2026-06',
    employeeName: '周八',
    employeeNo: 'AUD006',
    oaUserId: 'oa_zhouba',
    department: '审计部',
    position: '审计经理',
    oaProcessNo: 'OA-PERF-202606-006',
    processStatus: 'COMPLETED',
    approvedAt: '2026-06-28 15:00:00',
    finalScore: 88,
    subtotalScore: 83,
    dynamicScore: 16,
    managerScore: 40,
    bonusScore: 2,
    deductionScore: 1,
    peerScore: 26,
    vetoResult: 'VETOED',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 22,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: '一票否决，绩效金额按 0 展示',
  },
  {
    id: 'oa-007',
    period: '2026-06',
    employeeName: '吴九',
    employeeNo: 'HR007',
    oaUserId: 'oa_wujiu',
    department: '人力资源部',
    position: '招聘专员',
    oaProcessNo: 'OA-PERF-202606-007',
    processStatus: 'REVOKED',
    approvedAt: '',
    finalScore: 0,
    subtotalScore: 0,
    dynamicScore: 0,
    managerScore: 0,
    bonusScore: 0,
    deductionScore: 0,
    peerScore: 0,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 0,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: 'OA流程已撤销',
  },
  {
    id: 'oa-008',
    period: '2026-06',
    employeeName: '郑十',
    employeeNo: 'ADM008',
    oaUserId: 'oa_zhengshi',
    department: '行政部',
    position: '行政主管',
    oaProcessNo: 'OA-PERF-202606-008',
    processStatus: 'COMPLETED',
    approvedAt: '2026-06-28 18:40:00',
    finalScore: 90,
    subtotalScore: 84,
    dynamicScore: 17,
    managerScore: 41,
    bonusScore: 5,
    deductionScore: 2,
    peerScore: 28,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: true,
    attendanceDays: 21,
    latePenaltyAmount: 120,
    missedPunchPenaltyAmount: 80,
    remark: '含专项补贴和迟到扣减',
  },
  {
    id: 'oa-009',
    period: '2026-06',
    employeeName: '孙十一',
    employeeNo: 'EXT009',
    oaUserId: 'oa_sunshiyi',
    department: '外包支持',
    position: '项目助理',
    oaProcessNo: 'OA-PERF-202606-009',
    processStatus: 'COMPLETED',
    approvedAt: '2026-06-28 14:10:00',
    finalScore: 82,
    subtotalScore: 76,
    dynamicScore: 13,
    managerScore: 38,
    bonusScore: 2,
    deductionScore: 1,
    peerScore: 24,
    vetoResult: 'NONE',
    syncedAt: '2026-06-29 09:00:00',
    personMatched: false,
    attendanceDays: 22,
    latePenaltyAmount: 0,
    missedPunchPenaltyAmount: 0,
    remark: 'OA人员未匹配 PMS 人员',
  },
];

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown) => {
  localStorage.setItem(key, JSON.stringify(value));
};

export const loadPerformanceBases = (): PerformanceBaseRecord[] => {
  const stored = readJson<PerformanceBaseRecord[] | null>(BASE_STORAGE_KEY, null);
  if (stored) return stored;
  writeJson(BASE_STORAGE_KEY, mockPerformanceBases);
  return mockPerformanceBases;
};

export const savePerformanceBases = (records: PerformanceBaseRecord[]) => {
  writeJson(BASE_STORAGE_KEY, records);
  window.dispatchEvent(new CustomEvent(BASE_CHANGE_EVENT));
};

export const loadFunctionalAssessmentSourceRows = (): FunctionalAssessmentSourceRow[] =>
  readJson<FunctionalAssessmentSourceRow[] | null>(ASSESSMENT_SOURCE_STORAGE_KEY, null) ?? mockOaRows;

export const saveFunctionalAssessmentSourceRows = (rows: FunctionalAssessmentSourceRow[]) => {
  writeJson(ASSESSMENT_SOURCE_STORAGE_KEY, rows);
  window.dispatchEvent(new CustomEvent(ASSESSMENT_SOURCE_CHANGE_EVENT));
};

export const loadAssessmentAdjustments = () =>
  readJson<Record<string, FunctionalAssessmentAdjustment>>(ADJUSTMENT_STORAGE_KEY, {});

export const saveAssessmentAdjustment = (rowId: string, patch: Partial<FunctionalAssessmentAdjustment>) => {
  const current = loadAssessmentAdjustments();
  current[rowId] = {
    attendanceDays: patch.attendanceDays ?? current[rowId]?.attendanceDays ?? 0,
    latePenaltyAmount: patch.latePenaltyAmount ?? current[rowId]?.latePenaltyAmount ?? 0,
    missedPunchPenaltyAmount: patch.missedPunchPenaltyAmount ?? current[rowId]?.missedPunchPenaltyAmount ?? 0,
    remark: patch.remark ?? current[rowId]?.remark ?? '',
  };
  writeJson(ADJUSTMENT_STORAGE_KEY, current);
};

export const clearAssessmentAdjustments = () => {
  localStorage.removeItem(ADJUSTMENT_STORAGE_KEY);
};

const findActiveBase = (row: Pick<FunctionalAssessmentRow, 'employeeNo' | 'period'>, bases: PerformanceBaseRecord[]) =>
  bases.find(
    base =>
      base.employeeNo === row.employeeNo &&
      base.period === row.period &&
      base.status === 'ACTIVE' &&
      base.effectiveMonth <= row.period,
  );

export const deriveDataStatus = (
  row: Pick<FunctionalAssessmentRow, 'personMatched' | 'processStatus' | 'vetoResult'>,
  performanceBase?: number,
): FunctionalDataStatus => {
  if (row.vetoResult === 'VETOED') return 'VETO';
  if (!row.personMatched) return 'PERSON_UNMATCHED';
  if (row.processStatus !== 'COMPLETED') return 'PROCESS_UNFINISHED';
  if (!performanceBase) return 'MISSING_BASE';
  return 'NORMAL';
};

export const buildFunctionalAssessmentRows = (
  bases = loadPerformanceBases(),
  syncTime?: string,
): FunctionalAssessmentRow[] => {
  const adjustments = loadAssessmentAdjustments();
  return loadFunctionalAssessmentSourceRows().map(row => {
    const base = findActiveBase(row, bases);
    const adjustment = adjustments[row.id];
    const next = {
      ...row,
      syncedAt: syncTime || row.syncedAt,
      performanceBase: base?.baseAmount,
      attendanceDays: adjustment?.attendanceDays ?? row.attendanceDays,
      latePenaltyAmount: adjustment?.latePenaltyAmount ?? row.latePenaltyAmount,
      missedPunchPenaltyAmount: adjustment?.missedPunchPenaltyAmount ?? row.missedPunchPenaltyAmount,
      remark: adjustment?.remark ?? row.remark,
    };
    return {
      ...next,
      dataStatus: deriveDataStatus(next, next.performanceBase),
    };
  });
};

export const createEmptyBaseRecord = (): PerformanceBaseRecord => ({
  id: `base-${Date.now()}`,
  period: '2026-06',
  employeeName: '',
  employeeNo: '',
  department: '',
  position: '',
  baseAmount: 0,
  effectiveMonth: '2026-06',
  status: 'ACTIVE',
  maintainer: '绩效管理员',
  maintainedAt: nowText(),
  remark: '',
});
