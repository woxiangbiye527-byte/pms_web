import { Metric, MetricSource, Product, ProductType, RoleType, Scheme, User, Transaction, ConfigItem, Rule, ProcessDefinition, AssessmentGroup, ActivityDefinition, PerformanceTemplate, DatabaseConnectionConfig, TargetDefinition, PersonTarget } from '@/types';

export const CURRENT_PERIOD = '2023-10';

// ========== 演示数据（仅通过隐藏面板手动加载） ==========

export const DEMO_USERS: User[] = [
  { id: 'u5', name: '肖咏戎', role: RoleType.DEPT_HEAD, departmentId: '商业业务部', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u5', salaryBase: 5000 },
  { id: 'u6', name: '向菱苓', role: RoleType.UNIT_HEAD, departmentId: '商业一组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u6', salaryBase: 5000 },
  { id: 'u7', name: '万冰', role: RoleType.BILLER, departmentId: '商业一组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u7', salaryBase: 5000 },
  { id: 'u8', name: '冯珉', role: RoleType.BILLER, departmentId: '商业一组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u8', salaryBase: 5000 },
  { id: 'u9', name: '杨加稼', role: RoleType.BILLER, departmentId: '商业一组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u9', salaryBase: 5000 },
  { id: 'u10', name: '陈利', role: RoleType.BILLER, departmentId: '商业一组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u10', salaryBase: 5000 },
  { id: 'u11', name: '敬耽', role: RoleType.INNER_ADMIN, departmentId: '商业一组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u11', salaryBase: 5000 },
  { id: 'u12', name: '文翡澜', role: RoleType.UNIT_HEAD, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u12', salaryBase: 5000 },
  { id: 'u13', name: '李捍靓', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u13', salaryBase: 5000 },
  { id: 'u14', name: '马宏跪', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u14', salaryBase: 5000 },
  { id: 'u15', name: '袁跃', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u15', salaryBase: 5000 },
  { id: 'u16', name: '徐灯勤', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u16', salaryBase: 5000 },
  { id: 'u17', name: '曹涓', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u17', salaryBase: 5000 },
  { id: 'u18', name: '胡艳暇', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u18', salaryBase: 5000 },
  { id: 'u19', name: '赵向仙', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u19', salaryBase: 5000 },
  { id: 'u20', name: '张光优', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u20', salaryBase: 5000 },
  { id: 'u21', name: '吴唇夏', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u21', salaryBase: 5000 },
  { id: 'u22', name: '王晶语', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u22', salaryBase: 5000 },
  { id: 'u23', name: '刘山铃', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u23', salaryBase: 5000 },
  { id: 'u24', name: '黄雅林', role: RoleType.INNER_ADMIN, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u24', salaryBase: 5000 },
  { id: 'u25', name: '程水浩', role: RoleType.SALES_REP, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u25', salaryBase: 5000 },
  { id: 'u26', name: '伏凡浩', role: RoleType.BILLER, departmentId: '商业二组', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u26', salaryBase: 5000 },
  { id: 'u_hxy', name: '黄星月', role: RoleType.BILLER, departmentId: '内勤', avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=u_hxy', salaryBase: 5000 },
];

export const DEMO_PRODUCTS: Product[] = [
  { sku: 'SKU-001', name: '阿莫西林胶囊', type: ProductType.A, minPrice: 25, packSize: 24, commissionRate: 3 },
  { sku: 'SKU-002', name: '头孢克肟分散片', type: ProductType.A, minPrice: 45, packSize: 12, commissionRate: 5 },
  { sku: 'SKU-003', name: '复方氨酚烷胺片', type: ProductType.B, minPrice: 12, packSize: 24, commissionRate: 1.5 },
  { sku: 'SKU-004', name: '布洛芬缓释胶囊', type: ProductType.B, minPrice: 18, packSize: 20, commissionRate: 2 },
  { sku: 'SKU-005', name: '奥美拉唑肠溶胶囊', type: ProductType.A, minPrice: 35, packSize: 14, commissionRate: 4 },
  { sku: 'SKU-006', name: '蒙脱石散', type: ProductType.B, minPrice: 15, packSize: 10, commissionRate: 1 },
  { sku: 'SKU-007', name: '氯雷他定片', type: ProductType.A, minPrice: 28, packSize: 12, commissionRate: 3.5 },
  { sku: 'SKU-008', name: '医用外科口罩(盒)', type: ProductType.B, minPrice: 8, packSize: 50, commissionRate: 0.5 },
];

export const DEMO_TRANSACTIONS: Transaction[] = [
  { id: 't1', date: '2023-10-01', billerId: 'u04', sku: 'SKU-001', productName: '阿莫西林胶囊', productType: ProductType.A, price: 30, minPrice: 25, quantity: 200, isValid: true },
  { id: 't2', date: '2023-10-03', billerId: 'u04', sku: 'SKU-002', productName: '头孢克肟分散片', productType: ProductType.A, price: 50, minPrice: 45, quantity: 100, isValid: true },
  { id: 't3', date: '2023-10-05', billerId: 'u05', sku: 'SKU-003', productName: '复方氨酚烷胺片', productType: ProductType.B, price: 15, minPrice: 12, quantity: 500, isValid: true },
  { id: 't4', date: '2023-10-08', billerId: 'u06', sku: 'SKU-005', productName: '奥美拉唑肠溶胶囊', productType: ProductType.A, price: 40, minPrice: 35, quantity: 300, isValid: true },
  { id: 't5', date: '2023-10-10', billerId: 'u08', sku: 'SKU-004', productName: '布洛芬缓释胶囊', productType: ProductType.B, price: 22, minPrice: 18, quantity: 400, isValid: true },
  { id: 't6', date: '2023-10-15', billerId: 'u02', sku: 'SKU-007', productName: '氯雷他定片', productType: ProductType.A, price: 32, minPrice: 28, quantity: 150, isValid: true },
  { id: 't_hxy1', date: '2023-10-16', billerId: 'u_hxy', sku: 'SKU-001', productName: '内勤专供产品', productType: ProductType.A, price: 8846.07, minPrice: 8846.07, quantity: 1, isValid: true },
];

export const DEMO_METRICS: Metric[] = [
  { id: 'sale_amount', name: '销售额', unit: '元', sourceType: MetricSource.L1_SQL, sql: "SELECT SUM(price * quantity) FROM transactions WHERE billerId = '{userId}'" },
  { id: 'gross_amount', name: '毛利额', unit: '元', sourceType: MetricSource.L1_SQL, sql: "SELECT SUM((price - minPrice) * quantity) FROM transactions WHERE billerId = '{userId}'" },
  { id: 'ab_sales_amt', name: 'AB品销售额', unit: '元', sourceType: MetricSource.L1_SQL, sql: "SELECT SUM(price * quantity) FROM transactions WHERE billerId = '{userId}' AND productType IN ('A','B')" },
  { id: 'manager_score', name: '主管能力评分', unit: '分', sourceType: MetricSource.L2_CONFIG },
  { id: 'sale_goal', name: '销售目标', unit: '元', sourceType: MetricSource.L2_CONFIG },
  { id: 'target_gross_profit', name: '毛利目标', unit: '元', sourceType: MetricSource.L2_CONFIG },
  { id: 'target_ab_sales', name: 'AB品销售目标', unit: '元', sourceType: MetricSource.L2_CONFIG },
  { id: 'liability_rate', name: '违约率', unit: '%', sourceType: MetricSource.L1_SQL, sql: "SELECT 0 FROM transactions WHERE billerId = '{userId}' LIMIT 1" },
];

export const DEMO_SYSTEM_CONFIGS: ConfigItem[] = [
  { id: 'c1', metricId: 'sale_goal', userId: 'u04', period: '2023-10', value: 500000, type: 'target', status: 'approved' },
  { id: 'c2', metricId: 'gross_goal', userId: 'u04', period: '2023-10', value: 100000, type: 'target', status: 'approved' },
  { id: 'c3', metricId: 'sale_goal', userId: 'u06', period: '2023-10', value: 600000, type: 'target', status: 'approved' },
  { id: 's1', metricId: 'manager_score', userId: 'u02', period: '2023-10', value: 85, max: 100, type: 'score', status: 'approved', extraParams: { configName: '10月大区经理考评' } },
  { id: 'cp1', metricId: 'comm_rate_a', period: '2023-10', value: 0.05, type: 'commission', productCategory: 'A', status: 'approved', extraParams: { configName: 'A类提成点' } },
  { id: 'c_hxy1', metricId: 'sale_goal', userId: 'u_hxy', period: '2023-10', value: 9175.00, type: 'target', status: 'approved' },
  { id: 'c_hxy2', metricId: 'gross_goal', userId: 'u_hxy', period: '2023-10', value: 0, type: 'target', status: 'approved' },
  { id: 's_hxy', metricId: 'manager_score', userId: 'u_hxy', period: '2023-10', value: 50, max: 100, type: 'score', status: 'pending', extraParams: { configName: '内勤主管考评' } },
];

export const DEMO_SCHEMES: Scheme[] = [
  {
    id: 'scheme_dept_head',
    name: '商业业务部负责人方案',
    rules: []
  }
];

export const DEMO_ASSESSMENT_GROUPS: AssessmentGroup[] = [
  {
    id: 'g_biz_1_all',
    name: '商业一组-全员考核',
    schemeId: 'scheme_dept_head',
    memberIds: ['u04', 'u05']
  },
  {
    id: 'g_biz_2_all',
    name: '商业二组-全员考核',
    schemeId: 'scheme_dept_head',
    memberIds: ['u06', 'u07']
  }
];

export const DEMO_PROCESSES: ProcessDefinition[] = [
  {
    id: 'proc_default',
    name: '默认绩效考核流程',
    description: '适用于大部分员工的标准月度考核流程。',
    steps: [
      { id: 's1', name: '目标制定', type: 'TARGET_SETTING', executor: 'SELF' },
      { id: 's2', name: '直接上级评分', type: 'EVALUATION', executor: 'MANAGER' },
      { id: 's3', name: '绩效确认', type: 'CONFIRM', executor: 'SELF' }
    ]
  },
  {
    id: 'proc_manager',
    name: '管理层年度考核',
    description: '需经过HR和总经理双重审批的严格流程。',
    steps: [
      { id: 'm1', name: '自评报告', type: 'EVALUATION', executor: 'SELF' },
      { id: 'm2', name: 'HRBP初审', type: 'HR_REVIEW', executor: 'INNER_ADMIN' },
      { id: 'm3', name: '总经理审批', type: 'APPROVAL', executor: 'MANAGER' }
    ]
  }
];

export const DEMO_TEMPLATES: PerformanceTemplate[] = [
  {
    id: 'tpl_001',
    name: '部门负责人月度考核模板',
    description: '适用于所有部门负责人的标准月度绩效考核。',
    status: 'ACTIVE',
    updatedAt: '2023-10-25',
    linkedProcessId: 'proc_default',
    targets: [
      { departmentId: '商业业务部', role: RoleType.DEPT_HEAD }
    ],
    kpis: [
      { id: 'k1', name: '销售目标达成', type: 'TARGET', entityId: 'sale_goal', weight: 60, ruleId: 'r_sales_std' },
      { id: 'k2', name: '毛利目标达成', type: 'TARGET', entityId: 'gross_goal', weight: 40, ruleId: 'r_gp_std' }
    ]
  }
];

export const DEMO_TARGET_DEFINITIONS: TargetDefinition[] = [
  {
    id: 'td_sale_goal',
    name: '销售目标',
    description: '月度销售考核目标',
    unit: '元',
    period: '2023-10',
    periodEnd: '2023-11',
    distributionStatus: 'distributed',
    createdBy: '系统管理员',
    createdAt: '2023-10-01',
    variableKey: 'SALE_GOAL'
  }
];

export const DEMO_PERSON_TARGETS: PersonTarget[] = [
  {
    id: 'pt_hxy_sale_goal',
    targetDefinitionId: 'td_sale_goal',
    userId: 'u_hxy',
    value: 9175.00,
    filledBy: 'admin',
    filledAt: '2023-10-01',
    status: 'filled'
  }
];

export const DEMO_DB_CONFIG: DatabaseConnectionConfig = {
  host: '192.168.1.100',
  port: '3306',
  username: 'admin',
  password: 'password',
  database: 'apex_pms_prod',
  type: 'mysql',
  isConnected: false
};

// Legacy Exports for compatibility (used by some views that import PRODUCTS)
export const PRODUCTS = DEMO_PRODUCTS;
export const USERS = DEMO_USERS;
export const MOCK_TRANSACTIONS = DEMO_TRANSACTIONS;
export const METRICS = DEMO_METRICS;
export const SYSTEM_CONFIGS = DEMO_SYSTEM_CONFIGS;
export const INITIAL_SCHEMES = DEMO_SCHEMES;
export const INITIAL_PROCESSES = DEMO_PROCESSES;