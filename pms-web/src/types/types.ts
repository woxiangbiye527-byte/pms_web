export enum RoleType {
  DEPT_HEAD = '部门负责人',
  INNER_ADMIN = '内勤主管',
  BILLER = '开票员',
  SALES_REP = '业务员',
  UNIT_HEAD = '单元负责人',
  DEPT_ALL = 'DEPT_ALL'
}

export enum ProductType {
  A = 'A',
  B = 'B'
}

export enum MetricSource {
  L1_SQL = 'L1_SQL',
  L2_CONFIG = 'L2_CONFIG',
  L3_DERIVED = 'L3_DERIVED'
}

export interface User {
  id: string;
  name: string;
  role: RoleType;
  departmentId: string;
  avatarUrl?: string;
  salaryBase?: number;
}

export interface Product {
  sku: string;
  name: string;
  type: ProductType;
  minPrice: number;
  packSize: number;
  commissionRate: number;
}

export interface Transaction {
  id: string;
  date: string;
  billerId: string;
  sku: string;
  productName: string;
  productType: ProductType;
  price: number;
  minPrice: number;
  quantity: number;
  isValid: boolean;
}

export interface Metric {
  id: string; // 前端使用的ID，可以是后端的id或variable_name
  name: string;
  variableName?: string; // 指标变量名，对应后端的 variable_name
  year?: number;
  month?: number;
  dbConfigId?: number;
  unit: string;
  sourceType: MetricSource;
  sql?: string;
  category?: string; // 指标所属类别，如"商品类别"、"数额类别"或自定义
  metricType?: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME';
  /** 与后端 metrics.department、staff.department 对齐 */
  department?: string;
  status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED'; // 后端状态
  backendId?: number; // 后端数据库自增ID
  created_at?: string;
  updated_at?: string;
  /** 运行时指标的目标用户ID列表 */
  targetUserIds?: string[];
}

// 后端返回的 Metric 类型（Pascal Case 字段名）
export interface BackendMetric {
  ID: number;
  Name: string;
  VariableName: string;
  Year: number;
  Month: number;
  DBConfigID?: number;
  Unit: string;
  Department?: string;
  Category?: string;
  Type: 'SOURCE_DATA' | 'CALCULATED' | 'RUNTIME';
  SQLQuery: string;
  Status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  CreatedAt: string;
  UpdatedAt: string;
  CreatedBy: string;
  UpdatedBy: string;
  /** 运行时指标的目标用户ID列表 */
  TargetUsers?: string[];
}

export interface ConfigItem {
  id: string;
  metricId: string;
  userId?: string;
  role?: RoleType;
  period: string;
  value: number;
  type: 'target' | 'score' | 'score_project' | 'commission' | 'parameter' | 'activity' | 'assessment_rule';
  status: 'approved' | 'pending' | 'rejected' | 'draft';
  extraParams?: Record<string, any>;
  productCategory?: string;
  productId?: string;
  max?: number;
}

export interface LogicNode {
  id: string;
  name: string;
  type: string;
  config: any;
}

export interface Rule {
  id: string;
  name: string;
  weight?: number;
  script?: string;
  nodes: LogicNode[];
  // 关联引用（用于规则列表展示）
  metricRef?: string;     // 关联指标ID
  targetRef?: string;     // 关联目标配置metricId
  scoreRef?: string;      // 关联评分项目名
  commissionRef?: string; // 关联提成配置metricId
  activityRef?: string;   // 关联活动ID
}

export interface Scheme {
  id: string;
  name: string;
  rules: Rule[];
}

export interface AssessmentGroup {
  id: string;
  name: string;
  schemeId: string;
  memberIds: string[];
}

export type DatabaseType = 'MySQL' | 'PostgreSQL' | 'StarRocks'

export interface DatabaseConnectionConfig {
  id?: number;
  host: string;
  port: number; // 改为 number 类型，与后端一致
  username: string;
  password: string;
  database: string;
  type: DatabaseType; // 改为 MySQL/PostgreSQL/StarRocks
  description?: string;
  isConnected: boolean;
  created_at?: string;
  updated_at?: string;
  created_by?: string;
}

// 后端返回的数据库配置类型
export interface BackendDatabaseConfig {
  id: number;
  type: DatabaseType;
  host: string;
  port: number;
  database: string;
  username: string;
  created_at: string;
  updated_at: string;
  created_by?: string;
  description?: string;
}

export interface ActivityColumnDef {
  key: string;
  label: string;
  type: 'number' | 'string' | 'percent';
}

export interface ActivityDefinition {
  id: string;
  name: string;
  description?: string;   // 活动描述
  startDate: string;
  endDate: string;
  columns: ActivityColumnDef[];
  status: 'active' | 'inactive';
  configObjects?: string[]; // 关联的指标类别（如["A品类别"]），控制商品联动
  customParams?: { key: string; label: string; value: number }[]; // 自定义配置参数，传入规则变量
}

export interface CalculationLog {
  timestamp: string;
  level: 'info' | 'warning' | 'error' | 'success';
  stage: string;
  message: string;
}

export interface CalculationTraceStep {
  nodeId: string;
  nodeName: string;
  nodeType: string;
  inputValue: any;
  outputValue: any;
  logicDescription: string;
  isError?: boolean;
}

export interface CalculationTrace {
  ruleId: string;
  ruleName: string;
  steps: CalculationTraceStep[];
}

export interface PayslipItem {
  category: string;
  label: string;
  value: number;
  isDeduction: boolean;
  details?: string;
  trace?: CalculationTrace;
}

export interface MonthlyReport {
  period: string;
  userId: string;
  userName: string;
  role: RoleType;
  totalCommission: number;
  salesAchievementRate: number;
  items: PayslipItem[];
  status: 'FINAL' | 'PRELIMINARY';
}

// --- Process Workflow Definitions ---

export type ProcessStepType = 'TARGET_SETTING' | 'APPROVAL' | 'EVALUATION' | 'MULTI_EVALUATION' | 'RESULT_REVIEW' | 'CONFIRM' | 'HR_REVIEW' | 'RESULT_NOTICE' | 'RULE_CALC';

export type ProcessNoticeChannel = 'TODO' | 'WECOM';

export interface ProcessNoticeProject {
  id?: string;
  projectType: 'METRIC' | 'TARGET' | 'SCORE' | 'RESULT';
  projectId: string;
  projectName: string;
  recipientIds: number[];
  recipientMode?: 'MANUAL' | 'RESULT_OBJECT';
  scenes?: string[];
  staffScope?: 'DEPARTMENT' | 'ALL';
}

export interface ProcessStepCondition {
  metricId: string;
  operator: '==' | '!=' | '>' | '<' | '>=' | '<=';
  value: string | number;
}

export interface ProcessStep {
  id: string;
  name: string;
  type: ProcessStepType;
  executionMode?: 'SEQUENTIAL' | 'PARALLEL';
  parallelGroupId?: string;
  executor: string;
  weight?: number;
  description?: string;
  condition?: ProcessStepCondition;
  nextStepId?: string;
  elseStepId?: string;
  targetId?: string;       // TARGET_SETTING 步骤关联的目标定义 ID
  bindingSource?: 'METRIC' | 'TARGET';
  bindingIds?: string[];
  scoreConfigId?: string;  // EVALUATION 步骤关联的评分配置 ID
  fillMethod?: 'MANUAL' | 'IMPORT';  // 数据来源：手动填写流转 / Excel自动导入
}

export interface ProcessTargetConfig {
  type: 'GLOBAL' | 'ROLE' | 'DEPT' | 'USER';
  targetIds?: string[];
  targetName?: string;
}

export interface ProcessDefinition {
  id: string;
  name: string;
  steps: ProcessStep[];
  description?: string;
  department?: string;
  targetConfig?: ProcessTargetConfig;
}

// --- NEW: Performance Template Definition ---
export interface TemplateTarget {
  departmentId: string;
  role: string; // RoleType or 'ALL'
}

export interface AssessmentItem {
  id: string;
  name: string;      // Visual label for the item
  type: 'METRIC' | 'TARGET' | 'SCORE' | 'RULE' | 'NONE';
  entityId?: string;  // Reference to metric ID, target/score metricId, or activity ID
  ruleId?: string;    // Optional binding to a specific rule
  weight: number;
}

export interface PerformanceTemplate {
  id: string;
  name: string;
  description: string;
  status: 'ACTIVE' | 'DRAFT';
  updatedAt: string;
  targets: TemplateTarget[]; // Precise targeting
  kpis: AssessmentItem[];    // Using the same key name for minimal disruption but with new structure
  linkedProcessId?: string;  // Link to a workflow
  linkedRuleGraphId?: string; // 绑定规则引擎图 ID
  schemeName?: string;     // 所属方案名（前端归组用）
}

// --- Commission Filter Rule Definitions ---
export interface FilterScope {
  productTags: string[];       // 商品标签: A品, B品
  productCategories: string[]; // 商品分类
  productSkus: string[];       // 指定 SKU/SPID
  departments: string[];       // 部门
  roles: string[];             // 岗位
  userIds: string[];           // 指定人员 ID
  provinces: string[];         // 销售省市区
  channels: string[];          // 客户渠道/类型
}

export interface CommissionFilterRule {
  id: string;
  name: string;
  dateRange: [string, string]; // [startDate, endDate]
  enabled: boolean;
  inclusion: FilterScope;      // 白名单 - 正向圈定
  exclusionEnabled: boolean;   // 是否启用黑名单
  exclusion: FilterScope;      // 黑名单 - 反向剔除
}

// --- Target Configuration (3-level: dept → role → person) ---
export type DistributionStatus = 'draft' | 'distributed' | 'confirmed';

export interface TargetDefinition {
  id: string;
  backendId?: number;              // 后端 targets 表自增ID（目标配置 CRUD 使用）
  name: string;                    // e.g. "销售额"
  description: string;
  unit: string;                    // e.g. "元"
  period: string;                  // 考核周期起始
  periodEnd: string;               // 考核周期截止
  distributionStatus: DistributionStatus;
  distributedAt?: string;
  createdBy: string;
  createdAt: string;
  variableKey: string;             // 规则引用变量, e.g. "target_sales"
  detailTotal?: number;            // 后端 detail_total：该目标下录入对象总数
  pendingCount?: number;           // 后端 pending_count：待保存条数
}

export interface PersonTarget {
  id: string;
  targetDefinitionId: string;
  userId: string;
  value: number;
  filledBy: string;
  filledAt: string;
  status: 'pending' | 'filled';
}

// --- Unified Commission Config (3-level structure) ---
export interface CommissionConfig {
  id: string;
  name: string;
  description: string;
  // 提成商品（使用 FilterScope 格式进行白名单圈定）
  productScope: FilterScope;
  // 提成数值
  period: string;               // 生效周期，e.g. "2025-01"
  periodEnd: string;            // 结束周期
  unitType: 'AMOUNT' | 'COEFFICIENT';
  value: number;
  // 筛选规则（L3 抽屉）
  filterEnabled: boolean;
  filter: FilterScope;          // 适用范围（白名单）
  exclusionEnabled: boolean;
  exclusion: FilterScope;       // 例外剔除（黑名单）
  enabled: boolean;
  createdAt: string;
}

export type ProcessRuntimeScene = 'TARGET' | 'SCORE' | 'RESULT';
export type ProcessRuntimeStatus = 'DRAFT' | 'RUNNING' | 'COMPLETED' | 'TERMINATED';
export type ProcessStepRuntimeStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'REJECTED' | 'EXPIRED' | 'SKIPPED';
export type ProcessTaskStatus = 'TODO' | 'IN_PROGRESS' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'EXPIRED';

export interface ProcessTodoItem {
  id: string;
  taskId: string;
  userId: number;
  title: string;
  content: string;
  actionUrl: string;
  status: 'PENDING' | 'DONE';
  createdAt: string;
  updatedAt: string;
}

export interface ProcessTask {
  id: string;
  processInstanceId: string;
  stepInstanceId: string;
  stepId: string;
  stepType: ProcessStepType;
  department: string;
  period: string;
  projectType: 'METRIC' | 'TARGET' | 'SCORE' | 'RESULT';
  projectId: string;
  projectName: string;
  assigneeId: number;
  assigneeName?: string;
  status: ProcessTaskStatus;
  title: string;
  content: string;
  actionUrl: string;
  startedAt?: string;
  deadlineAt?: string;
  submittedAt?: string;
}

export interface ProcessStepInstance {
  id: string;
  processInstanceId: string;
  stepId: string;
  stepName: string;
  stepType: ProcessStepType;
  department: string;
  period: string;
  status: ProcessStepRuntimeStatus;
  executorIds: number[];
  startAt?: string;
  deadlineAt?: string;
  completedAt?: string;
  rejectedToStepId?: string;
}

// --- Process Instance ---
export interface ProcessInstance {
  id: string;
  processId: string;
  processName?: string;
  department: string;
  period: string;
  scene: ProcessRuntimeScene;
  currentStepIndex: number;
  currentStepId?: string;
  status: ProcessRuntimeStatus;
  notifiedSteps: number[];
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  stepInstances?: ProcessStepInstance[];
  tasks?: ProcessTask[];
  todos?: ProcessTodoItem[];
  refType?: 'TARGET' | 'SCORE';
  refId?: string;
  processSteps?: ProcessStep[];
  runtimeProjects?: Array<{ id: string; name: string; type: 'METRIC' | 'TARGET' | 'SCORE' | 'RESULT'; department?: string; ownerUserId?: number }>;
  runtimeStaff?: Array<{ id: number; name: string; department?: string }>;
}

// --- Personal Template ---
export interface PersonalTemplate {
  id: string;
  name: string;                // 个人模板名称
  baseTemplateId: string;      // 拷贝自哪个通用模板
  userId: string;              // 绑定属人用户 ID
  userIds?: string[];          // 绑定属人用户 ID 列表（多选）
  kpis: AssessmentItem[];      // 混合 KPI （Copy + 自定义项）
  schemeName?: string;         // 所属方案名
  description?: string;        // 模板描述
  updatedAt: string;
  linkedRuleGraphId?: string;  // 绑定的专属规则图
}

// --- Performance Scheme ---
export interface PerformanceScheme2 {
  id: string;
  name: string;                          // 方案名称
  generalTemplateIds: string[];          // 包含的通用模板 ID列表
  personalTemplates: PersonalTemplate[]; // 包含的个人模板（直接嵌入）
  linkedProcessId?: string;
  createdAt: string;
}

// ── Rule Engine Types ────────────────────────────────

export type RENodeType = 'request' | 'decisionTable' | 'expression' | 'function' | 'switch';

export interface REPort {
  id: string;
  label?: string;
}

export interface RENode {
  id: string;
  type: RENodeType;
  label: string;
  x: number;
  y: number;
  config: any;
  outputPorts: REPort[];
}

export interface REEdge {
  id: string;
  sourceNodeId: string;
  sourcePortId: string;
  targetNodeId: string;
}

export interface RuleEngineGraph {
  id: string;
  name: string;
  nodes: RENode[];
  edges: REEdge[];
  // 列表查询返回的额外字段
  description?: string;
  tags?: string;
  department?: string;
  status?: number;
  author?: string;
  node_count?: number;
  edge_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface DTColumn {
  id: string;
  field: string;
  fieldType: string;
  kind: 'input' | 'output';
}

export interface DTRow {
  id: string;
  cells: Record<string, string>;
}

export interface DecisionTableConfig {
  columns: DTColumn[];
  rows: DTRow[];
}

export interface ExpressionRow {
  id: string;
  key: string;
  expression: string;
}

export interface ExpressionConfig {
  rows: ExpressionRow[];
}

export interface FunctionConfig {
  code: string;
}

export interface SwitchCondition {
  id: string;
  expression: string;
}

export interface SwitchConfig {
  conditions: SwitchCondition[];
  hitPolicy: 'first' | 'collect';
}
