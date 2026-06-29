export type FunctionalProcessStatus = 'COMPLETED' | 'APPROVING' | 'RETURNED' | 'REVOKED';

export type FunctionalDataStatus =
  | 'NORMAL'
  | 'PERSON_UNMATCHED'
  | 'MISSING_BASE'
  | 'PROCESS_UNFINISHED'
  | 'VETO';

export type PerformanceBaseStatus = 'ACTIVE' | 'INACTIVE';

export interface PerformanceBaseRecord {
  id: string;
  period: string;
  employeeName: string;
  employeeNo: string;
  department: string;
  position: string;
  baseAmount: number;
  effectiveMonth: string;
  status: PerformanceBaseStatus;
  maintainer: string;
  maintainedAt: string;
  remark?: string;
}

export interface FunctionalAssessmentRow {
  id: string;
  period: string;
  employeeName: string;
  employeeNo: string;
  oaUserId: string;
  department: string;
  secondDepartment?: string;
  position: string;
  oaProcessNo: string;
  processStatus: FunctionalProcessStatus;
  approvedAt?: string;
  finalScore: number;
  subtotalScore: number;
  dynamicScore: number;
  managerScore: number;
  bonusScore: number;
  deductionScore: number;
  peerScore: number;
  vetoResult: 'NONE' | 'VETOED';
  syncedAt: string;
  personMatched: boolean;
  dataStatus: FunctionalDataStatus;
  performanceBase?: number;
  attendanceDays: number;
  latePenaltyAmount: number;
  missedPunchPenaltyAmount: number;
  remark: string;
  customFields?: Record<string, string>;
}

export interface FunctionalAssessmentAdjustment {
  attendanceDays: number;
  latePenaltyAmount: number;
  missedPunchPenaltyAmount: number;
  remark: string;
}
