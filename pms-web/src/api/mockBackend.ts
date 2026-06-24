import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'

type AnyRecord = Record<string, any>

const STORAGE_KEY = 'pms_mock_backend_v1'
const MAX_RULE_GRAPH_DATA_LENGTH = 120000

const now = () => new Date().toISOString()

const ok = <T>(data: T, message = 'success') => ({ code: 0, message, data })

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value))

const safeSerializeForStorage = (state: MockState) => {
  const snapshot = clone(state) as AnyRecord

  if (Array.isArray(snapshot.ruleGraphs)) {
    snapshot.ruleGraphs = snapshot.ruleGraphs.map((graph: AnyRecord) => {
      const nextGraph = { ...graph }
      const rawGraphData = nextGraph.graphData
      const serializedGraphData = typeof rawGraphData === 'string' ? rawGraphData : JSON.stringify(rawGraphData ?? {})
      if (serializedGraphData.length > MAX_RULE_GRAPH_DATA_LENGTH) {
        nextGraph.graphData = {
          __truncated: true,
          nodeCount: Array.isArray(rawGraphData?.nodes) ? rawGraphData.nodes.length : undefined,
          edgeCount: Array.isArray(rawGraphData?.edges) ? rawGraphData.edges.length : undefined,
        }
      }
      return nextGraph
    })
  }

  return JSON.stringify(snapshot)
}

const normalizePath = (url?: string) => {
  const raw = url || '/'
  const withoutHost = raw.replace(/^https?:\/\/[^/]+/i, '')
  const withoutApi = withoutHost.replace(/^\/api(?=\/)/, '')
  return withoutApi.split('?')[0] || '/'
}

const parseBody = (data: any) => {
  if (!data) return {}
  if (typeof data === 'string') {
    try {
      return JSON.parse(data)
    } catch {
      return {}
    }
  }
  return data
}

const nextId = (rows: AnyRecord[], key: string) =>
  rows.reduce((max, row) => Math.max(max, Number(row[key]) || 0), 0) + 1

const paginate = <T>(items: T[] | null | undefined, params: AnyRecord = {}) => {
  const safeItems = Array.isArray(items) ? items : []
  const page = Number(params.page || params.pageNum || 1)
  const pageSize = Number(params.page_size || params.pageSize || params.size || 10)
  const start = (page - 1) * pageSize
  return { items: safeItems.slice(start, start + pageSize), total: safeItems.length, page, pageSize }
}

const isListPath = (path: string) => path.endsWith('/list') || path.endsWith('/all') || !/\/\d+$/.test(path)

const compactMonth = (value: any) => String(value || '').slice(0, 7)

const matchesParams = (row: AnyRecord, params: AnyRecord = {}) =>
  Object.entries(params || {}).every(([key, value]) => {
    if (
      value === undefined ||
      value === null ||
      value === '' ||
      key === '_t' ||
      key === 'page' ||
      key === 'pageNum' ||
      key === 'page_size' ||
      key === 'pageSize' ||
      key === 'size' ||
      key === 'keyword' ||
      key === 'period' ||
      key === 'period_month' ||
      key === 'period_month_start' ||
      key === 'period_month_end' ||
      key === 'progress_year' ||
      key === 'progress_month'
    ) return true
    return String(row[key] ?? '').includes(String(value))
  })

const overlapsMonthRange = (rowStart: any, rowEnd: any, rangeStart?: any, rangeEnd?: any) => {
  const start = compactMonth(rowStart)
  const end = compactMonth(rowEnd || rowStart)
  const from = compactMonth(rangeStart)
  const to = compactMonth(rangeEnd || rangeStart)
  if (!from && !to) return true
  if (from && to) return start <= to && end >= from
  if (from) return end >= from
  return start <= to
}

const normalizeTarget = (body: AnyRecord, existing: AnyRecord = {}) => ({
  ...existing,
  ...body,
  id: existing.id ?? body.id,
  name: body.name ?? existing.name ?? '',
  unit: body.unit ?? existing.unit ?? 'Ԫ',
  variable_key: body.variable_key ?? body.variableKey ?? existing.variable_key ?? '',
  department: body.department ?? existing.department ?? '',
  period_start: compactMonth(body.period_start ?? body.period ?? existing.period_start),
  period_end: compactMonth(body.period_end ?? body.periodEnd ?? existing.period_end ?? body.period_start ?? body.period),
  status: body.status ?? existing.status ?? 'DRAFT',
  description: body.description ?? existing.description ?? '',
  created_by: existing.created_by ?? body.created_by ?? 'mock',
  updated_by: body.updated_by ?? 'mock',
  created_at: existing.created_at ?? body.created_at ?? now(),
  updated_at: now(),
  detail_total: Number(existing.detail_total ?? body.detail_total ?? 0),
  pending_count: Number(existing.pending_count ?? body.pending_count ?? 0),
})

const normalizeScoreBase = (body: AnyRecord, existing: AnyRecord = {}) => ({
  ...existing,
  ...body,
  id: existing.id ?? body.id,
  name: body.name ?? existing.name ?? '',
  variable_key: body.variable_key ?? body.variableKey ?? existing.variable_key ?? '',
  description: body.description ?? existing.description ?? '',
  score_type: body.score_type ?? body.scoreType ?? existing.score_type ?? 'NUMERIC',
  max_score: Number(body.max_score ?? body.maxScore ?? existing.max_score ?? 100),
  department: body.department ?? existing.department ?? '',
  period_start: compactMonth(body.period_start ?? body.period ?? existing.period_start),
  period_end: compactMonth(body.period_end ?? body.periodEnd ?? existing.period_end ?? body.period_start ?? body.period),
  status: body.status ?? existing.status ?? 'DRAFT',
  created_by: existing.created_by ?? body.created_by ?? 'mock',
  updated_by: body.updated_by ?? 'mock',
  created_at: existing.created_at ?? body.created_at ?? now(),
  updated_at: now(),
})

const treeify = <T extends AnyRecord>(items: T[], idKey: string, parentKey = 'parentId') => {
  const map = new Map<number, T & { children?: T[] }>()
  items.forEach(item => map.set(Number(item[idKey]), { ...item, children: [] }))
  const roots: (T & { children?: T[] })[] = []
  map.forEach(item => {
    const parentId = Number(item[parentKey] || 0)
    const parent = map.get(parentId)
    if (parent && parent !== item) parent.children!.push(item)
    else roots.push(item)
  })
  const stripEmpty = (node: T & { children?: T[] }) => {
    if (node.children?.length) node.children = node.children.map(child => stripEmpty(child as any)) as any
    else delete node.children
    return node
  }
  return roots.map(stripEmpty)
}

const menu = (
  menuId: number,
  menuName: string,
  title: string,
  parentId: number,
  sort: number,
  icon: string,
  menuType: string,
) => ({
  menuId, menuName, title, parentId, sort, path: '', paths: '', component: '', icon,
  menuType, action: '', permission: '', noCache: false, breadcrumb: '',
  visible: '1', isFrame: '0', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null,
})

const createFunctionalEmployeeRuleGraph = () => ({
  id: 'graph_functional_employee',
  name: '普通员工职能规则',
  description: '职能评分接入演示，引用变量映射表中的绩效基数、最终得分、迟到扣款和漏卡扣款。',
  tags: ['职能评分', 'demo'],
  department: '人力资源部',
  status: 1,
  author: 'mock',
  createdAt: now(),
  updatedAt: now(),
  requestParams: {
    functional_performance_base: 8200,
    functional_final_score: 92,
    attendance_days: 22,
    late_penalty_amount: 0,
    missed_punch_penalty_amount: 0,
  },
  graphData: {
    contentType: 'application/vnd.gorules.decision',
    nodes: [
      {
        id: 'request',
        type: 'inputNode',
        name: 'request',
        position: { x: 80, y: 180 },
        content: {
          schema: JSON.stringify(
            {
              type: 'object',
              properties: {
                functional_performance_base: { type: 'number', title: '职能绩效基数' },
                functional_final_score: { type: 'number', title: '职能最终考核得分' },
                attendance_days: { type: 'number', title: '出勤天数' },
                late_penalty_amount: { type: 'number', title: '迟到扣款' },
                missed_punch_penalty_amount: { type: 'number', title: '漏卡扣款' },
              },
            },
            null,
            2,
          ),
        },
      },
      {
        id: 'functional_employee_rule',
        type: 'expressionNode',
        name: '普通员工职能规则',
        position: { x: 430, y: 180 },
        content: {
          description: 'functional_performance_amount = functional_performance_base * functional_final_score / 100 - late_penalty_amount - missed_punch_penalty_amount',
          expressions: [
            {
              key: 'functional_performance_amount',
              label: '职能绩效金额',
              value: 'functional_performance_base * functional_final_score / 100 - late_penalty_amount - missed_punch_penalty_amount',
            },
          ],
        },
      },
    ],
    edges: [
      {
        id: 'edge_request_functional_employee_rule',
        sourceId: 'request',
        targetId: 'functional_employee_rule',
      },
    ],
  },
})

const defaultState = () => ({
  users: [
    { userId: 1, username: 'admin', nickName: '系统管理员', phone: '13800000000', email: 'admin@example.com', sex: '0', avatar: '', status: '2', roleId: 1, deptId: 1, postId: 1, remark: '', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null, deptIds: [1], postIds: [1], roleIds: [1] },
    { userId: 2, username: 'hr', nickName: '绩效HR', phone: '13800000001', email: 'hr@example.com', sex: '1', avatar: '', status: '2', roleId: 2, deptId: 2, postId: 2, remark: '', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null, deptIds: [2], postIds: [2], roleIds: [2] },
  ],
  roles: [
    { roleId: 1, roleName: '系统管理员', roleKey: 'admin', roleSort: 1, dataScope: '1', status: '2', remark: '', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null, menuIds: [], deptIds: [] },
    { roleId: 2, roleName: '绩效管理员', roleKey: 'performance_admin', roleSort: 2, dataScope: '2', status: '2', remark: '', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null, menuIds: [], deptIds: [1, 2] },
  ],
  depts: [
    { deptId: 1, parentId: 0, deptPath: '0,1', deptName: '总部', sort: 1, leader: '系统管理员', phone: '', email: '', status: 2, createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null },
    { deptId: 2, parentId: 1, deptPath: '0,1,2', deptName: '人力资源部', sort: 2, leader: '绩效HR', phone: '', email: '', status: 2, createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null },
    { deptId: 3, parentId: 1, deptPath: '0,1,3', deptName: '销售一部', sort: 3, leader: '销售经理', phone: '', email: '', status: 2, createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null },
  ],
  posts: [
    { postId: 1, postCode: 'admin', postName: '系统管理员', sort: 1, status: '2', remark: '', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null },
    { postId: 2, postCode: 'hr', postName: '绩效HR', sort: 2, status: '2', remark: '', createBy: 1, updateBy: 1, createdAt: now(), updatedAt: now(), deletedAt: null },
  ],
  menus: [
    menu(1, 'Home', '工作台', 0, 1, 'Home', 'C'),
    menu(2, 'Indicator', '指标定义', 0, 2, 'BarChart3', 'C'),
    menu(10, 'ConfigManagement', '配置管理', 0, 10, 'Settings', 'M'),
    menu(11, 'DataConfig', '数据配置', 10, 1, 'Database', 'C'),
    menu(12, 'ScoringView', '职能评分', 10, 2, 'ClipboardCheck', 'C'),
    menu(13, 'PerformanceBaseMaintain', '绩效基数维护', 10, 3, 'Settings', 'C'),
    menu(3, 'RuleEngine', '规则引擎', 0, 20, 'Cpu', 'C'),
    menu(4, 'Template', '绩效模板', 0, 30, 'LayoutTemplate', 'C'),
    menu(5, 'Result', '结果展示', 0, 40, 'PieChart', 'C'),
    menu(90, 'SystemManagement', '系统管理', 0, 90, 'Settings2', 'M'),
    menu(91, 'SysUserManage', '用户管理', 90, 1, 'Users', 'C'),
    menu(92, 'SysRoleManage', '角色管理', 90, 2, 'Shield', 'C'),
    menu(93, 'SysMenuManage', '菜单管理', 90, 3, 'Menu', 'C'),
    menu(94, 'SysDeptManage', '部门管理', 90, 4, 'Building2', 'C'),
    menu(95, 'SysPostManage', '岗位管理', 90, 5, 'Briefcase', 'C'),
    menu(96, 'Dict', '字典管理', 90, 6, 'BookOpen', 'C'),
    menu(97, 'SysConfigManage', '系统参数', 90, 7, 'Settings2', 'C'),
    menu(101, 'AiConfigManage', 'AI设置', 90, 8, 'Settings2', 'C'),
    menu(102, 'VariableMapping', '变量映射表', 90, 9, 'BookOpen', 'C'),
    menu(98, 'OperLog', '操作日志', 90, 10, 'Activity', 'C'),
    menu(99, 'SysLoginLogManage', '登录日志', 90, 11, 'Key', 'C'),

    menu(100, 'StaffMaintenance', '\u7ec4\u7ec7\u67b6\u6784', 90, 12, 'Users', 'C'),
  ],
  dictTypes: [{ dictId: 1, dictName: '系统状态', dictType: 'sys_normal_disable', status: '2', remark: '', createdAt: now(), updatedAt: now() }],
  dictData: [
    { dictCode: 1, dictSort: 1, dictLabel: '正常', dictValue: '2', dictType: 'sys_normal_disable', cssClass: '', listClass: 'success', isDefault: 'Y', status: '2', remark: '', createdAt: now(), updatedAt: now() },
    { dictCode: 2, dictSort: 2, dictLabel: '停用', dictValue: '1', dictType: 'sys_normal_disable', cssClass: '', listClass: 'danger', isDefault: 'N', status: '2', remark: '', createdAt: now(), updatedAt: now() },
  ],
  configs: [{ configId: 1, configName: '系统名称', configKey: 'sys.name', configValue: '绩效管理系统', configType: 'Y', remark: '', createdAt: now(), updatedAt: now() }],
  dbConfigs: [{ id: 1, type: 'MySQL', host: 'localhost', port: 3306, database: 'pms_demo', username: 'demo', password: '', description: '本地演示连接', created_at: now(), updated_at: now(), created_by: 'mock' }],
  metrics: [
    { id: 1, name: '销售额', variable_name: 'sales_amount', year: 2026, month: 4, db_config_id: 1, unit: '元', department: '销售一部', category: '销售', type: 'SOURCE_DATA', sql_query: 'select 100000 as sales_amount', status: 'ACTIVE', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock' },
  ],
  targets: [
    { id: 1, name: '销售目标', unit: '元', variable_key: 'target_sales', department: '销售一部', period_start: '2026-04', period_end: '2026-04', status: 'DRAFT', description: '演示目标', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock', detail_total: 0, pending_count: 0 },
    { id: 2, name: '销售额目标', unit: '万元', variable_key: 'target_sales', department: '商业业务部', period_start: '2026-05', period_end: '2026-12', status: 'ACTIVE', description: '商业销售额目标值', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock', detail_total: 0, pending_count: 0 },
    { id: 3, name: '毛利额目标', unit: '万元', variable_key: 'target_margin', department: '商业业务部', period_start: '2026-05', period_end: '2026-12', status: 'ACTIVE', description: '商业毛利额目标值', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock', detail_total: 0, pending_count: 0 },
    { id: 4, name: 'AB品销售目标', unit: '万元', variable_key: 'target_ab_product_sales', department: '商业业务部', period_start: '2026-05', period_end: '2026-12', status: 'ACTIVE', description: '商业AB品销售额目标值', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock', detail_total: 0, pending_count: 0 },
    { id: 5, name: '新工业X品销售目标', unit: '万元', variable_key: 'target_x_product_sales', department: '商业业务部', period_start: '2026-05', period_end: '2026-12', status: 'ACTIVE', description: '商业新工业X品销售目标值', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock', detail_total: 0, pending_count: 0 },
  ],
  targetDetails: [] as AnyRecord[],
  scoreBases: [
    { id: 1, name: '主管能力评分', variable_key: 'manager_score', description: '演示评分项目', score_type: 'NUMERIC', max_score: 100, period_start: '2026-04', period_end: '2026-04', department: '销售一部', status: 'DRAFT', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock' },
    { id: 2, name: '组织管理评分', variable_key: 'org_management_score', description: '商业业务部组织管理考核评分', score_type: 'NUMERIC', max_score: 120, period_start: '2026-05', period_end: '2026-12', department: '商业业务部', status: 'ACTIVE', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock' },
    { id: 3, name: '上级主管评分', variable_key: 'supervisor_score', description: '商业业务部上级主管评分', score_type: 'NUMERIC', max_score: 120, period_start: '2026-05', period_end: '2026-12', department: '商业业务部', status: 'ACTIVE', created_at: now(), updated_at: now(), created_by: 'mock', updated_by: 'mock' },
  ],
  scoreDetails: [] as AnyRecord[],
  salesProducts: [] as AnyRecord[],
  templates: [{ id: 1, name: '销售个人绩效模板', templateType: 'PERSONAL', description: '演示个人模板', userIds: ['2'], linkedRuleGraphId: '', schemeName: '默认方案', status: 'DRAFT', period: '2026-04', createdAt: now(), updatedAt: now(), kpis: [] }],
  executionLogs: [] as AnyRecord[],
  scoreResults: [
    { id: 1, year: 2026, month: 4, name: '绩效HR', salesman_id: '2', dept: '人力资源部', group: '默认组', post: '绩效HR', score: 90, performance_amount: 1000, grade: 'A', status: 'COMPLETED', created_at: now(), updated_at: now() },
  ],
  ruleGraphs: [
    { id: 'graph_demo', name: '演示绩效图谱', description: '本地演示图谱', tags: ['demo'], department: '销售一部', status: 1, author: 'mock', createdAt: now(), updatedAt: now(), graphData: { nodes: [], edges: [] }, requestParams: {} },
    createFunctionalEmployeeRuleGraph(),
  ],
  staff: [
    { id: 1, name: '\u7ee9\u6548HR', department: '\u4eba\u529b\u8d44\u6e90\u90e8', group: '\u9ed8\u8ba4\u7ec4', position: '\u7ee9\u6548HR', remark: '', zhiyid: '2', zhiybh: 'HR001' },
    { id: 2, name: '\u9500\u552e\u7ecf\u7406', department: '\u9500\u552e\u4e00\u90e8', group: '\u9ed8\u8ba4\u7ec4', position: '\u9500\u552e\u7ecf\u7406', remark: '', zhiyid: '3', zhiybh: 'XS001' },
    { id: 3, name: '\u738b\u9500\u552e', department: '\u9500\u552e\u4e00\u90e8', group: '\u534e\u4e1c\u7ec4', position: '\u5ba2\u6237\u7ecf\u7406', remark: '', zhiyid: '4', zhiybh: 'XS002' },
    { id: 4, name: '\u674e\u8fd0\u8425', department: '\u8fd0\u8425\u7ba1\u7406\u90e8', group: '\u9ed8\u8ba4\u7ec4', position: '\u8fd0\u8425\u4e13\u5458', remark: '', zhiyid: '5', zhiybh: 'YY001' },
    { id: 5, name: '\u5f20\u4f1f', department: '\u9500\u552e\u4e00\u90e8', group: '\u534e\u5357\u7ec4', position: '\u5ba2\u6237\u7ecf\u7406', remark: '', zhiyid: '6', zhiybh: 'XS003' },
    { id: 6, name: '\u8d75\u6562', department: '\u9500\u552e\u4e00\u90e8', group: '\u534e\u5317\u7ec4', position: '\u9ad8\u7ea7\u5ba2\u6237\u7ecf\u7406', remark: '', zhiyid: '7', zhiybh: 'XS004' },
    { id: 7, name: '\u5218\u82b3', department: '\u9500\u552e\u4e00\u90e8', group: '\u534e\u4e1c\u7ec4', position: '\u5ba2\u6237\u7ecf\u7406', remark: '', zhiyid: '8', zhiybh: 'XS005' },
    { id: 8, name: '\u9648\u660e', department: '\u9500\u552e\u4e00\u90e8', group: '\u9ed8\u8ba4\u7ec4', position: '\u9500\u552e\u4e13\u5458', remark: '', zhiyid: '9', zhiybh: 'XS006' },
    { id: 9, name: '\u5468\u6d77', department: '\u4eba\u529b\u8d44\u6e90\u90e8', group: '\u9ed8\u8ba4\u7ec4', position: 'HRBP', remark: '', zhiyid: '10', zhiybh: 'HR002' },
    { id: 10, name: '\u5434\u9759', department: '\u8fd0\u8425\u7ba1\u7406\u90e8', group: '\u9ed8\u8ba4\u7ec4', position: '\u8fd0\u8425\u4e3b\u7ba1', remark: '', zhiyid: '11', zhiybh: 'YY002' },
  ],
  departmentProfiles: [
      { department: '\u4eba\u529b\u8d44\u6e90\u90e8', positions: ['\u7ee9\u6548HR', 'HRBP'], positionRelations: [{ position: 'HRBP', managerType: 'LOCAL_POSITION', managerPosition: '\u7ee9\u6548HR', aggregationLevel: 3 }, { position: '\u7ee9\u6548HR', managerType: 'GLOBAL_POSITION', managerPosition: '', aggregationLevel: 1 }] },
      { department: '\u9500\u552e\u4e00\u90e8', positions: ['\u9500\u552e\u7ecf\u7406', '\u5ba2\u6237\u7ecf\u7406', '\u9500\u552e\u4e13\u5458', '\u9ad8\u7ea7\u5ba2\u6237\u7ecf\u7406'], positionRelations: [{ position: '\u5ba2\u6237\u7ecf\u7406', managerType: 'LOCAL_POSITION', managerPosition: '\u9500\u552e\u7ecf\u7406', aggregationLevel: 3 }, { position: '\u9500\u552e\u4e13\u5458', managerType: 'LOCAL_POSITION', managerPosition: '\u9500\u552e\u7ecf\u7406', aggregationLevel: 3 }, { position: '\u9ad8\u7ea7\u5ba2\u6237\u7ecf\u7406', managerType: 'LOCAL_POSITION', managerPosition: '\u9500\u552e\u7ecf\u7406', aggregationLevel: 2 }, { position: '\u9500\u552e\u7ecf\u7406', managerType: 'GLOBAL_POSITION', managerPosition: '\u7ee9\u6548HR', aggregationLevel: 1 }] },
      { department: '\u8fd0\u8425\u7ba1\u7406\u90e8', positions: ['\u8fd0\u8425\u4e13\u5458', '\u8fd0\u8425\u4e3b\u7ba1'], positionRelations: [{ position: '\u8fd0\u8425\u4e13\u5458', managerType: 'LOCAL_POSITION', managerPosition: '\u8fd0\u8425\u4e3b\u7ba1', aggregationLevel: 3 }, { position: '\u8fd0\u8425\u4e3b\u7ba1', managerType: 'GLOBAL_POSITION', managerPosition: '', aggregationLevel: 2 }] },
  ],
  notificationConfigs: [
    { id: 1, name: '\u90e8\u95e8\u7ee9\u6548\u63a8\u9001', department: '\u9500\u552e\u4e00\u90e8', effectiveStartMonth: '2026-04', effectiveEndMonth: '2026-04', monthlyPushDay: 1, monthlyPushTime: '09:00', pushAt: '', scheduleCycle: '2026-04~2026-04', scheduleTime: '09:00', scene: 'TARGET_FILL', scenes: ['TARGET_FILL'], title: '\u7ee9\u6548\u4efb\u52a1\u5f85\u5904\u7406', content: '\u4f60\u6709\u672c\u6708\u7ee9\u6548\u4efb\u52a1\u9700\u8981\u5904\u7406\uff0c\u8bf7\u70b9\u51fb\u94fe\u63a5\u8fdb\u5165\u7cfb\u7edf\u586b\u5199\u3002', channels: ['TODO', 'WECOM'], recipientIds: [2, 3], projects: [{ id: 'demo_target', projectType: 'TARGET', projectId: '1', projectName: '\u9500\u552e\u76ee\u6807', scenes: ['TARGET_FILL'], recipientIds: [2, 3], staffScope: 'DEPARTMENT', actionUrl: '#layer2_config_target?tab=entry&projectId=1&department=%E9%94%80%E5%94%AE%E4%B8%80%E9%83%A8&period=2026-04&scene=TARGET_FILL' }], enabled: true, createdAt: now(), updatedAt: now() },
  ] as AnyRecord[],
  todos: [] as AnyRecord[],
  wecomMessages: [] as AnyRecord[],
})

type MockState = ReturnType<typeof defaultState>

const collectDepartments = (state: MockState) => {
  const names = new Set<string>()
  const add = (value: any) => {
    const name = String(value || '').trim()
    if (name) names.add(name)
  }

  state.staff.forEach(item => add(item.department))
  state.metrics.forEach(item => add(item.department))
  state.targets.forEach(item => add(item.department))
  state.scoreBases.forEach(item => add(item.department))
  state.salesProducts.forEach(item => add(item.department))
  state.templates.forEach(item => add(item.department))
  state.scoreResults.forEach(item => add(item.dept))
  state.ruleGraphs.forEach(item => add(item.department))
  ;(state as AnyRecord).departmentProfiles?.forEach((item: AnyRecord) => add(item.department))

  return Array.from(names)
}

const normalizeState = (state: MockState): MockState => {
  state.staff = Array.isArray(state.staff) ? state.staff : []
  state.menus = Array.isArray(state.menus) ? state.menus : []
  state.menus = state.menus.filter(item => item.menuName !== 'NotificationCenter')
  state.notificationConfigs = Array.isArray(state.notificationConfigs) ? state.notificationConfigs : []
  state.todos = Array.isArray(state.todos) ? state.todos : []
  state.wecomMessages = Array.isArray(state.wecomMessages) ? state.wecomMessages : []
  ;(state as AnyRecord).departmentProfiles = Array.isArray((state as AnyRecord).departmentProfiles) ? (state as AnyRecord).departmentProfiles : []
  const demoStaff = defaultState().staff
  const demoState = defaultState()
  state.targets = Array.isArray(state.targets) ? state.targets : []
  state.scoreBases = Array.isArray(state.scoreBases) ? state.scoreBases : []
  state.ruleGraphs = Array.isArray(state.ruleGraphs) ? state.ruleGraphs : []
  demoState.targets.forEach(item => {
    if (!state.targets.some(target => target.department === item.department && target.variable_key === item.variable_key)) {
      state.targets.push(item)
    }
  })
  demoState.scoreBases.forEach(item => {
    if (!state.scoreBases.some(base => base.department === item.department && base.variable_key === item.variable_key)) {
      state.scoreBases.push(item)
    }
  })
  demoState.ruleGraphs.forEach(item => {
    const existingIndex = state.ruleGraphs.findIndex(graph => graph.id === item.id || graph.name === item.name)
    if (existingIndex >= 0) {
      state.ruleGraphs[existingIndex] = {
        ...state.ruleGraphs[existingIndex],
        ...item,
        createdAt: state.ruleGraphs[existingIndex].createdAt || item.createdAt,
        updatedAt: now(),
      }
    } else {
      state.ruleGraphs.push(item)
    }
  })
  demoStaff.forEach(item => {
    const existing = state.staff.find(staff => staff.zhiybh === item.zhiybh)
    if (!existing) {
      state.staff.push(item)
      return
    }
    const hasBrokenText = /[?锟\uFFFD]/.test(String(existing.name || '') + String(existing.department || '') + String(existing.position || ''))
    if (hasBrokenText) Object.assign(existing, item)
  })
  if (state.notificationConfigs.length === 0) state.notificationConfigs = defaultState().notificationConfigs
  state.notificationConfigs = state.notificationConfigs.map(config => {
    const cycleParts = String(config.scheduleCycle || '').split('~')
    const legacyStart = /^\d{4}-\d{2}/.test(cycleParts[0] || '') ? compactMonth(cycleParts[0]) : ''
    const legacyEnd = /^\d{4}-\d{2}/.test(cycleParts[1] || '') ? compactMonth(cycleParts[1]) : ''
    const effectiveStartMonth = config.effectiveStartMonth || legacyStart || '2026-04'
    const effectiveEndMonth = config.effectiveEndMonth || legacyEnd || effectiveStartMonth
    const pushAt = ''
    const legacyDateTime = String(config.pushAt || config.scheduleTime || '')
    const monthlyPushDay = Number(config.monthlyPushDay || (legacyDateTime.includes('T') ? legacyDateTime.slice(8, 10) : 1)) || 1
    const monthlyPushTime = config.monthlyPushTime || (legacyDateTime.includes('T') ? legacyDateTime.slice(11, 16) : config.scheduleTime) || '09:00'
    return {
      ...config,
      effectiveStartMonth,
      effectiveEndMonth,
      monthlyPushDay,
      monthlyPushTime,
      pushAt,
      scheduleCycle: config.scheduleCycle || (effectiveStartMonth + '~' + effectiveEndMonth),
      scheduleTime: monthlyPushTime,
      projects: Array.isArray(config.projects) ? config.projects : [],
    }
  })
  state.targets = state.targets.map(target => normalizeTarget(target, target))
  state.scoreBases = state.scoreBases.map(base => normalizeScoreBase(base, base))
  state.targets.forEach(target => {
    const details = state.targetDetails.filter(detail => Number(detail.targetId) === Number(target.id))
    target.detail_total = details.length
    target.pending_count = details.filter(detail => detail.status === 'PENDING').length
  })
  return state
}

const loadState = (): MockState => {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) {
    const state = normalizeState(defaultState())
    saveState(state)
    return state
  }
  const state = normalizeState({ ...defaultState(), ...JSON.parse(stored) })
  saveState(state)
  return state
}

const saveState = (state: MockState) => {
  const payload = safeSerializeForStorage(state)
  try {
    localStorage.setItem(STORAGE_KEY, payload)
    return
  } catch {}

  const fallback = clone(state) as AnyRecord
  fallback.executionLogs = []
  fallback.todos = []
  fallback.wecomMessages = []
  fallback.ruleGraphs = Array.isArray(fallback.ruleGraphs)
    ? fallback.ruleGraphs.map((graph: AnyRecord) => ({
        ...graph,
        graphData: {
          __truncated: true,
          nodeCount: Array.isArray(graph?.graphData?.nodes) ? graph.graphData.nodes.length : undefined,
          edgeCount: Array.isArray(graph?.graphData?.edges) ? graph.graphData.edges.length : undefined,
        },
      }))
    : []

  localStorage.setItem(STORAGE_KEY, JSON.stringify(fallback))
}

const response = (config: InternalAxiosRequestConfig, data: any, status = 200): AxiosResponse => ({
  data,
  status,
  statusText: 'OK',
  headers: {},
  config,
})

const crud = (state: MockState, collection: keyof MockState, idKey: string, path: string, method: string, body: AnyRecord, params: AnyRecord) => {
  const rows = state[collection] as AnyRecord[]
  const idMatch = path.match(/\/(\d+)$/)
  const id = idMatch ? Number(idMatch[1]) : Number(body[idKey])

  if (method === 'get' && isListPath(path)) {
    const filtered = rows.filter(row => matchesParams(row, params))
    return path.endsWith('/list') ? paginate(filtered, params) : filtered
  }
  if (method === 'get') return rows.find(row => Number(row[idKey]) === id) || null
  if (method === 'post') {
    const item = { ...body, [idKey]: nextId(rows, idKey), createdAt: now(), updatedAt: now(), created_at: now(), updated_at: now(), deletedAt: null }
    rows.push(item)
    saveState(state)
    return item
  }
  if (method === 'put') {
    const index = rows.findIndex(row => Number(row[idKey]) === id)
    if (index >= 0) rows[index] = { ...rows[index], ...body, [idKey]: id, updatedAt: now(), updated_at: now() }
    saveState(state)
    return rows[index] || null
  }
  if (method === 'delete') {
    const index = rows.findIndex(row => Number(row[idKey]) === id)
    if (index >= 0) rows.splice(index, 1)
    saveState(state)
    return null
  }
}

const toBackendMetric = (m: any) => {
  if (!m) return m;
  const copy = { ...m };
  
  // 复制/映射基本属性
  copy.ID = m.id || m.ID;
  copy.Name = m.name || m.Name;
  copy.VariableName = m.variable_name || m.VariableName || m.variableName;
  copy.Year = m.year || m.Year;
  copy.Month = m.month || m.Month;
  copy.DBConfigID = m.db_config_id || m.DBConfigID || m.dbConfigId;
  copy.Unit = m.unit || m.Unit;
  copy.Department = m.department || m.Department;
  copy.Category = m.category || m.Category;
  copy.Type = m.type || m.Type || m.metricType || m.metric_type;
  copy.SQLQuery = m.sql_query || m.sql || m.SQLQuery;
  copy.Status = m.status || m.Status;
  copy.CreatedAt = m.created_at || m.CreatedAt;
  copy.UpdatedAt = m.updated_at || m.UpdatedAt;
  copy.TargetUsers = m.target_users || m.TargetUsers || m.targetUserIds;

  // 新增业务变量中心属性
  copy.ValueType = m.value_type || m.ValueType || m.valueType;
  copy.DataSource = m.data_source || m.DataSource || m.dataSource;
  copy.Description = m.description || m.Description;
  copy.AllowActivityCondition = m.allow_activity_condition !== undefined ? m.allow_activity_condition : m.AllowActivityCondition;
  copy.AllowCalcComponent = m.allow_calc_component !== undefined ? m.allow_calc_component : m.AllowCalcComponent;
  copy.AllowImport = m.allow_import !== undefined ? m.allow_import : m.AllowImport;
  copy.IsDerived = m.is_derived !== undefined ? m.is_derived : m.IsDerived;
  copy.StartMonth = m.start_month || m.StartMonth || m.startMonth;
  copy.EndMonth = m.end_month || m.EndMonth || m.endMonth;
  
  // 派生公式配置
  copy.DerivedConfig = m.derived_config || m.DerivedConfig || m.derivedConfig;
  if (copy.DerivedConfig && typeof copy.DerivedConfig !== 'string') {
    copy.DerivedConfig = JSON.stringify(copy.DerivedConfig);
  }
  
  // 活动临时变量配置
  copy.ActivityTempConfig = m.activity_temp_config || m.ActivityTempConfig || m.activityTempConfig;
  if (copy.ActivityTempConfig && typeof copy.ActivityTempConfig !== 'string') {
    copy.ActivityTempConfig = JSON.stringify(copy.ActivityTempConfig);
  }
  
  return copy;
};

const handle = (config: InternalAxiosRequestConfig) => {
  const state = loadState()
  const method = (config.method || 'get').toLowerCase()
  const path = normalizePath(config.url)
  const body = parseBody(config.data)
  const params = config.params || {}

  if (path.startsWith('/auth/')) {
    const user = { userId: 1, username: 'admin', nickName: '系统管理员', avatar: '', phone: '13800000000', email: 'admin@example.com', roleId: 1, roleName: '系统管理员', roleKey: 'admin', deptId: 1, deptName: '总部', postId: 1, postName: '系统管理员' }
    const mockCaptchaSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="112" height="48" viewBox="0 0 112 48"><rect width="112" height="48" rx="8" fill="#eef2ff"/><text x="56" y="31" text-anchor="middle" font-size="24" font-family="Arial" fill="#4338ca" font-weight="700">1234</text></svg>'
    const mockCaptchaImage = 'data:image/svg+xml;utf8,' + encodeURIComponent(mockCaptchaSvg)
    if (path === '/auth/login') return ok({ token: 'mock-token', user })
    if (path === '/auth/me') return ok(user)
    if (path === '/auth/captcha') return ok({ captcha_id: 'mock-captcha', image: mockCaptchaImage })
    if (path === '/auth/captcha/verify') return ok(true)
    if (path === '/auth/public-key') return ok({ publicKey: '' })
    return ok(null)
  }

  if (path === '/staff/get_department') return ok(collectDepartments(state))
  if (path === '/staff/department-profile/detail' && method === 'get') {
    const department = String(params.department || '').trim()
    const profiles = ((state as AnyRecord).departmentProfiles || []) as AnyRecord[]
    const profile = profiles.find(item => String(item.department || '').trim() === department)
    const staffRows = state.staff.filter(item => String(item.department || '').trim() === department)
    const positions = Array.from(
      new Set([
        ...((profile?.positions as any[]) || []),
        ...staffRows.map(item => String(item.position || '').trim()).filter(Boolean),
      ]),
    )
    return ok({
      department,
      positions,
      positionRelations: Array.isArray(profile?.positionRelations)
        ? profile.positionRelations.map((item: AnyRecord) => ({
            ...item,
            aggregationLevel: [1, 2, 3].includes(Number(item.aggregationLevel)) ? Number(item.aggregationLevel) : 3,
          }))
        : [],
    })
  }
  if (path === '/staff/department-profile/save' && method === 'post') {
    const department = String(body.department || '').trim()
    const originalName = String(body.originalName || '').trim()
    const positions = Array.isArray(body.positions)
      ? Array.from(new Set(body.positions.map((item: any) => String(item || '').trim()).filter(Boolean)))
      : []
    const positionRelations = Array.isArray(body.positionRelations)
      ? body.positionRelations
          .map((item: AnyRecord) => ({
            position: String(item.position || '').trim(),
            managerType: String(item.managerType || 'LOCAL_POSITION').trim() || 'LOCAL_POSITION',
            managerPosition: String(item.managerPosition || '').trim(),
            managerStaffId: String(item.managerStaffId || '').trim(),
            managerStaffName: String(item.managerStaffName || '').trim(),
            aggregationLevel: [1, 2, 3].includes(Number(item.aggregationLevel)) ? Number(item.aggregationLevel) : 3,
          }))
          .filter(item => item.position)
      : []
    const staffs = Array.isArray(body.staffs) ? body.staffs : []
    if (!department) return ok(null, 'department is required')

    if (originalName && originalName !== department) {
      state.staff.forEach(item => {
        if (item.department === originalName) item.department = department
      })
      state.targets.forEach(item => {
        if (item.department === originalName) item.department = department
      })
      state.scoreBases.forEach(item => {
        if (item.department === originalName) item.department = department
      })
      state.ruleGraphs.forEach(item => {
        if (item.department === originalName) item.department = department
      })
    }

    state.staff = state.staff.filter(item => item.department !== department)
    staffs.forEach((item: AnyRecord) => {
      state.staff.push({
        id: Number(item.id) || nextId(state.staff, 'id'),
        name: item.name || '',
        department,
        group: item.group || '默认组',
        position: item.position || '',
        remark: item.remark || '',
        zhiyid: item.zhiyid || '',
        zhiybh: item.zhiybh || '',
      })
    })

    const profiles = (state as AnyRecord).departmentProfiles as AnyRecord[]
    const existingIndex = profiles.findIndex(item => item.department === department || item.department === originalName)
    const profile = { department, positions, positionRelations }
    if (existingIndex >= 0) profiles[existingIndex] = profile
    else profiles.push(profile)

    saveState(state)
    return ok({ department, positions, staffCount: staffs.length })
  }
  if (path === '/staff' && method === 'get') {
    return ok(state.staff.filter(s => Object.entries(params || {}).every(([key, value]) => {
      if (!value || key === '_t') return true
      if (key === 'keyword') return (String(s.name || '') + String(s.department || '') + String(s.position || '') + String(s.zhiybh || '')).includes(String(value))
      return String(s[key] ?? '').includes(String(value))
    })))
  }
  if (path.startsWith('/staff/') || (path === '/staff' && method !== 'get')) return ok(crud(state, 'staff', 'id', path, method, body, params))
  if (path === '/staff-wechat/list') {
    const items = state.staff.map(s => ({
      id: s.id,
      name: s.name,
      account: s.zhiybh,
      deptId: s.id,
      deptName: s.department,
      postId: s.id,
      postName: s.position,
      mobile: '',
      gender: '0',
      corpEmail: '',
    }))
    return ok(paginate(items, params))
  }

  if (path === '/notifications/configs') return ok(crud(state, 'notificationConfigs', 'id', path, method, body, params))
  if (path.startsWith('/notifications/configs/')) return ok(crud(state, 'notificationConfigs', 'id', path, method, body, params))
  if (path === '/notifications/todos' && method === 'get') return ok(state.todos)
  if (path.match(/^\/notifications\/todos\/\d+\/done$/) && method === 'put') {
    const id = Number(path.split('/')[3])
    const todo = state.todos.find(item => Number(item.id) === id)
    if (todo) {
      todo.status = 'DONE'
      todo.updatedAt = now()
    }
    saveState(state)
    return ok(todo || null)
  }
  if (path === '/notifications/wecom-messages' && method === 'get') return ok(state.wecomMessages)
  if (path === '/notifications/push' && method === 'post') {
    const projectConfigs = Array.isArray(body.projects) && body.projects.length
      ? body.projects
      : [{ projectName: '', scenes: Array.isArray(body.scenes) && body.scenes.length ? body.scenes : [body.scene], recipientIds: body.recipientIds || [] }]
    let todoCount = 0
    let wecomCount = 0
    projectConfigs.forEach((project: AnyRecord) => {
      const recipients = state.staff.filter(item => (project.recipientIds || []).map(Number).includes(Number(item.id)))
      const scenes = Array.isArray(project.scenes) && project.scenes.length ? project.scenes : [body.scene]
      scenes.forEach((scene: string) => {
      recipients.forEach(staff => {
        const title = project.projectName ? String(body.title) + ' - ' + String(project.projectName) : body.title
        const actionUrl = project.actionUrl || ''
        if ((body.channels || []).includes('TODO')) {
          state.todos.unshift({
            id: nextId(state.todos, 'id'),
            title,
            content: body.content,
            recipientId: staff.id,
            recipientName: staff.name,
            scene,
            status: 'PENDING',
            sourceConfigId: body.configId,
            actionUrl,
            createdAt: now(),
            updatedAt: now(),
          })
          todoCount += 1
        }
        if ((body.channels || []).includes('WECOM')) {
          state.wecomMessages.unshift({
            id: nextId(state.wecomMessages, 'id'),
            title,
            content: body.content,
            recipientId: staff.id,
            recipientName: staff.name,
            scene,
            status: 'SENT',
            sourceConfigId: body.configId,
            actionUrl,
            createdAt: now(),
          })
          wecomCount += 1
        }
      })
      })
    })
    saveState(state)
    return ok({ todoCount, wecomCount })
  }

  if (path === '/sys-menu/tree' || path === '/sys-menu/user-menus') return ok(treeify(state.menus, 'menuId'))
  if (path === '/sys-menu/user-permissions') return ok(['*:*:*'])
  if (path === '/sys-dept/tree') return ok(treeify(state.depts, 'deptId'))
  if (path === '/sys-role/menuTree') return ok(treeify(state.menus, 'menuId'))
  if (path === '/sys-role/deptTree') return ok(treeify(state.depts, 'deptId'))
  if (path === '/sys-role/assign-menus') {
    const role = state.roles.find(r => r.roleId === body.roleId)
    if (role) role.menuIds = body.menuIds || []
    saveState(state)
    return ok(null)
  }
  if (path === '/sys-role/assign-depts') {
    const role = state.roles.find(r => r.roleId === body.roleId)
    if (role) role.deptIds = body.deptIds || []
    saveState(state)
    return ok(null)
  }

  if (path.startsWith('/sys-user')) return ok(crud(state, 'users', 'userId', path, method, body, params))
  if (path.startsWith('/sys-role')) return ok(crud(state, 'roles', 'roleId', path, method, body, params))
  if (path.startsWith('/sys-menu')) return ok(crud(state, 'menus', 'menuId', path, method, body, params))
  if (path.startsWith('/sys-dept')) return ok(crud(state, 'depts', 'deptId', path, method, body, params))
  if (path.startsWith('/sys-post')) return ok(crud(state, 'posts', 'postId', path, method, body, params))
  if (path.startsWith('/sys-config')) return ok(crud(state, 'configs', 'configId', path, method, body, params))
  if (path.startsWith('/sys-dict-type')) return ok(crud(state, 'dictTypes', 'dictId', path, method, body, params))
  if (path === '/sys-dict-data/by-type') return ok(state.dictData.filter(d => d.dictType === params.dictType))
  if (path.startsWith('/sys-dict-data')) return ok(crud(state, 'dictData', 'dictCode', path, method, body, params))

  if (path === '/database-config/test') return ok({ message: '本地演示模式：连接测试通过' })
  if (path.startsWith('/database-config')) {
    if (path === '/database-config/list') return ok(state.dbConfigs)
    return ok(crud(state, 'dbConfigs', 'id', path, method, body, params))
  }

  if (path === '/metrics/execute-sql') return ok({ columns: ['sample_value'], rows: [{ sample_value: 100 }], total: 1 })
  if (path.includes('/sync') || path.includes('/copy-to-period') || path.includes('/trigger-timer-a')) return ok({ success: true, message: '本地演示模式已处理' })
  if (path.startsWith('/metrics')) {
    const idMatch = path.match(/\/(\d+)$/)
    const id = idMatch ? Number(idMatch[1]) : Number(body?.id)

    // 1. 删除校验：已发布活动引用拦截
    if (method === 'delete' && id) {
      const toDelete = state.metrics.find(m => Number(m.id) === id)
      if (toDelete) {
        const dataSource = toDelete.data_source || toDelete.dataSource
        if (dataSource === 'ACTIVITY_DATA') {
          let activityId = ''
          try {
            const config = typeof toDelete.activity_temp_config === 'string'
              ? JSON.parse(toDelete.activity_temp_config)
              : (toDelete.activity_temp_config || toDelete.activityTempConfig)
            activityId = config?.activityId
          } catch (e) {}

          if (activityId) {
            let activityDefs = []
            try {
              const stored = localStorage.getItem('pms_activityDefs')
              if (stored) activityDefs = JSON.parse(stored)
            } catch (e) {}
            const act = activityDefs.find((a: any) => a.id === activityId || a.name === activityId)
            if (act && act.status === 'active') {
              return response(config, { code: 400, message: '该变量已被已发布活动「' + act.name + '」引用，无法直接删除，只能停用', data: null })
            }
          }
        }
      }
    }

    // 2. 新增和更新时的唯一性校验
    if ((method === 'post' || method === 'put') && body) {
      const varName = body.variable_name || body.variableName
      const dept = body.department
      const startMonth = body.start_month || body.startMonth || (body.year && body.month ? String(body.year) + '-' + String(body.month).padStart(2, '0') : '')
      const endMonth = body.end_month || body.endMonth || startMonth

      if (varName && dept && startMonth) {
        const hasOverlap = state.metrics.some(m => {
          // 排除自身
          if (id && Number(m.id) === id) return false
          const mVarName = m.variable_name || m.VariableName || m.variableName
          const mDept = m.department || m.Department
          if (mVarName !== varName || mDept !== dept) return false

            const mStart = m.start_month || m.StartMonth || m.startMonth || (m.year && m.month ? String(m.year) + '-' + String(m.month).padStart(2, '0') : '')
          const mEnd = m.end_month || m.EndMonth || m.endMonth || mStart

          return startMonth <= mEnd && endMonth >= mStart
        })

        if (hasOverlap) {
          return response(config, { code: 400, message: '同一生效期内已存在相同变量名「' + varName + '」，不可重复创建', data: null })
        }
      }
    }

    // 3. 执行基础 CRUD 逻辑
    const result = crud(state, 'metrics', 'id', path, method, body, params)

    // 4. 对返回的数据进行 Case 兼容包装
    if (method === 'get' && path === '/metrics') {
      const paginated = paginate(result as any[], params)
      const mappedItems = (paginated.items || []).map(toBackendMetric)
      return ok({ ...paginated, items: mappedItems })
    }

    if (method === 'post') {
      return ok({ metric: toBackendMetric(result), sync_status: 'MOCK', message: '创建成功' })
    }

    if (method === 'get' && !isListPath(path)) {
      return ok(toBackendMetric(result))
    }

    return ok(toBackendMetric(result))
  }

  if (path.match(/^\/targets\/\d+\/details\/pending-count$/)) {
    const targetId = Number(path.split('/')[2])
    return ok({ count: state.targetDetails.filter(d => Number(d.targetId) === targetId && d.status === 'PENDING').length })
  }
  if (path.match(/^\/targets\/\d+\/details$/)) {
    const targetId = Number(path.split('/')[2])
    const target = state.targets.find(t => t.id === targetId)
    const year = Number(params.year)
    const month = Number(params.month)
    const items = state.targetDetails.filter(d => {
      if (Number(d.targetId) !== targetId) return false
      if (Number.isFinite(year) && Number(d.year) !== year) return false
      if (Number.isFinite(month) && Number(d.month) !== month) return false
      if (params.keyword && !String(d.entryObjectName || '').includes(String(params.keyword))) return false
      return true
    })
    return ok({ target, ...paginate(items, params) })
  }
  if (path.match(/^\/targets\/\d+\/details\/import$/) || path.match(/^\/targets\/\d+\/details\/confirm$/)) {
    const targetId = Number(path.split('/')[2])
    const items = (body.items || []).map((item: AnyRecord) => ({ ...item, id: nextId(state.targetDetails, 'id'), targetId, status: path.endsWith('/confirm') ? 'CONFIRMED' : 'PENDING', createdAt: now(), updatedAt: now() }))
    state.targetDetails.push(...items)
    saveState(state)
    return ok({ message: '瀵煎叆鎴愬姛', count: items.length, requested_count: items.length, imported_count: items.length, filtered_count: 0, filtered_truncated: false })
  }
  if (path.match(/^\/targets\/\d+\/details\/pending$/) && method === 'delete') {
    const targetId = Number(path.split('/')[2])
    const before = state.targetDetails.length
    state.targetDetails = state.targetDetails.filter(d => !(Number(d.targetId) === targetId && d.status === 'PENDING'))
    saveState(state)
    return ok({ message: '娓呯悊鎴愬姛', count: before - state.targetDetails.length })
  }
  if (path === '/targets/details/confirm-bulk') {
    const targetId = Number(body.target_id || body.targetId)
    let count = 0
    state.targetDetails.forEach(d => {
      if (!targetId || Number(d.targetId) === targetId) {
        d.status = 'CONFIRMED'
        d.updatedAt = now()
        count += 1
      }
    })
    saveState(state)
    return ok({ message: '确认成功', count })
  }
  if (path.startsWith('/targets/details/')) {
    return ok(crud(state, 'targetDetails', 'id', path, method, body, params))
  }
  if (path.startsWith('/targets')) {
    if (method === 'get' && path === '/targets') {
      const filtered = state.targets.filter(target => {
        const keyword = String(params.keyword || '').trim()
        const period = compactMonth(params.period_month || params.period || '')
        const rangeStart = compactMonth(params.period_month_start || period)
        const rangeEnd = compactMonth(params.period_month_end || period)
        if (keyword && !(String(target.name || '') + String(target.variable_key || '')).includes(keyword)) return false
        if (params.department && target.department !== params.department) return false
        if ((rangeStart || rangeEnd) && !overlapsMonthRange(target.period_start, target.period_end, rangeStart, rangeEnd)) return false
        return matchesParams(target, { ...params, keyword: '', period_month: '', period: '', department: '' })
      })
      return ok(paginate(filtered, params))
    }
    if (method === 'post') {
      const item = normalizeTarget({ ...body, id: nextId(state.targets, 'id') })
      state.targets.push(item)
      saveState(state)
      return ok(item)
    }
    if (method === 'put') {
      const id = Number(path.match(/\/(\d+)$/)?.[1] || body.id)
      const index = state.targets.findIndex(target => Number(target.id) === id)
      if (index >= 0) state.targets[index] = normalizeTarget({ ...body, id }, state.targets[index])
      saveState(state)
      return ok(state.targets[index] || null)
    }
    return ok(crud(state, 'targets', 'id', path, method, body, params))
  }

  if (path.match(/^\/score-base\/\d+\/details$/)) {
    const baseId = Number(path.split('/')[2])
    const base = state.scoreBases.find(s => s.id === baseId)
    const year = Number(params.year)
    const month = Number(params.month)
    const items = state.scoreDetails.filter(d => {
      if (Number(d.baseId) !== baseId) return false
      if (Number.isFinite(year) && Number(d.year) !== year) return false
      if (Number.isFinite(month) && Number(d.month) !== month) return false
      if (params.keyword && !String(d.staff_name || '').includes(String(params.keyword))) return false
      return true
    })
    return ok({ base, ...paginate(items, params) })
  }
  if (path.match(/^\/score-base\/\d+\/details\/import$/)) {
    const baseId = Number(path.split('/')[2])
    const items = (body.items || []).map((item: AnyRecord) => ({ ...item, id: nextId(state.scoreDetails, 'id'), baseId, score_status: 'PENDING', created_at: now(), updated_at: now() }))
    state.scoreDetails.push(...items)
    saveState(state)
    return ok({ message: '瀵煎叆鎴愬姛', count: items.length, requested_count: items.length, imported_count: items.length, filtered_count: 0, filtered_truncated: false })
  }
  if (path.match(/^\/score-base\/\d+\/details\/confirm$/)) {
    const baseId = Number(path.split('/')[2])
    const year = Number(params.year)
    const month = Number(params.month)
    let count = 0
    state.scoreDetails.forEach(d => {
      if (Number(d.baseId) !== baseId) return
      if (Number.isFinite(year) && Number(d.year) !== year) return
      if (Number.isFinite(month) && Number(d.month) !== month) return
      d.score_status = 'CONFIRMED'
      count += 1
    })
    saveState(state)
    return ok({ message: '确认成功', count })
  }
  if (path.match(/^\/score-base\/\d+\/details\/pending$/) && method === 'delete') {
    const baseId = Number(path.split('/')[2])
    const year = Number(params.year)
    const month = Number(params.month)
    const before = state.scoreDetails.length
    state.scoreDetails = state.scoreDetails.filter(d => {
      if (Number(d.baseId) !== baseId || d.score_status !== 'PENDING') return true
      if (Number.isFinite(year) && Number(d.year) !== year) return true
      if (Number.isFinite(month) && Number(d.month) !== month) return true
      return false
    })
    saveState(state)
    return ok({ message: '娓呯悊鎴愬姛', count: before - state.scoreDetails.length })
  }
  if (path.match(/^\/score-base\/\d+\/details\/pending\/clear-users$/)) {
    const baseId = Number(path.split('/')[2])
    const names = new Set((body.staff_names || []).map((name: any) => String(name)))
    const year = Number(body.year)
    const month = Number(body.month)
    const before = state.scoreDetails.length
    state.scoreDetails = state.scoreDetails.filter(d => {
      if (Number(d.baseId) !== baseId || d.score_status !== 'PENDING') return true
      if (Number.isFinite(year) && Number(d.year) !== year) return true
      if (Number.isFinite(month) && Number(d.month) !== month) return true
      if (names.size && !names.has(String(d.staff_name))) return true
      return false
    })
    saveState(state)
    return ok({ message: '娓呯悊鎴愬姛', count: before - state.scoreDetails.length })
  }
  if (path.startsWith('/score-base/details/')) return ok(crud(state, 'scoreDetails', 'id', path, method, body, params))
  if (path.startsWith('/score-base')) {
    if (method === 'get' && path === '/score-base') {
      const filtered = state.scoreBases.filter(base => {
        const keyword = String(params.keyword || '').trim()
        const period = compactMonth(params.period_month || params.period || '')
        const rangeStart = compactMonth(params.period_month_start || period)
        const rangeEnd = compactMonth(params.period_month_end || period)
        if (keyword && !(String(base.name || '') + String(base.variable_key || '')).includes(keyword)) return false
        if (params.department && base.department !== params.department) return false
        if ((rangeStart || rangeEnd) && !overlapsMonthRange(base.period_start, base.period_end, rangeStart, rangeEnd)) return false
        return matchesParams(base, { ...params, keyword: '', period_month: '', period: '', department: '' })
      })
      return ok(paginate(filtered, params))
    }
    if (method === 'post') {
      const item = normalizeScoreBase({ ...body, id: nextId(state.scoreBases, 'id') })
      state.scoreBases.push(item)
      saveState(state)
      return ok(item)
    }
    if (method === 'put') {
      const id = Number(path.match(/\/(\d+)$/)?.[1] || body.id)
      const index = state.scoreBases.findIndex(base => Number(base.id) === id)
      if (index >= 0) state.scoreBases[index] = normalizeScoreBase({ ...body, id }, state.scoreBases[index])
      saveState(state)
      return ok(state.scoreBases[index] || null)
    }
    return ok(crud(state, 'scoreBases', 'id', path, method, body, params))
  }

  if (path === '/sales-products/import' || path === '/sales-products/import/override') {
    const items = (body.items || []).map((item: AnyRecord) => ({ ...item, id: nextId(state.salesProducts, 'id'), batch_id: 'mock_' + Date.now(), status: 'PENDING', created_at: now(), updated_at: now() }))
    if (path.endsWith('/override')) state.salesProducts = state.salesProducts.filter(p => !(p.department === body.department && p.year === body.year && p.month === body.month))
    state.salesProducts.push(...items)
    saveState(state)
    return ok({ batch_id: items[0]?.batch_id || '', count: items.length, requested_count: items.length, imported_count: items.length, filtered_count: 0, filtered_truncated: false, inserted_count: items.length, deleted_count: 0 })
  }
  if (path === '/sales-products/confirm') {
    state.salesProducts.forEach(p => { p.status = 'CONFIRMED' })
    saveState(state)
    return ok({ count: state.salesProducts.length })
  }
  if (path.startsWith('/sales-products')) {
    const result = crud(state, 'salesProducts', 'id', path, method, body, params)
    if (method === 'get') return ok(paginate(result as any[], params))
    return ok(result)
  }

  if (path === '/template/list') {
    const page = Number(params.page || 1)
    const size = Number(params.size || 10)
    const list = state.templates.slice((page - 1) * size, page * size)
    return ok({ total: state.templates.length, page, size, list })
  }
  if (path.startsWith('/template')) return ok(crud(state, 'templates', 'id', path, method, body, params))

  if (path === '/score-calculation/submit') {
    const execution = { execution_id: 'exec_' + Date.now(), template_id: body.template_id, template_name: '本地演示模板', period: String(body.year) + '-' + String(body.month).padStart(2, '0'), department: body.department || '全部', status: 'COMPLETED', total_count: 1, success_count: 1, failed_count: 0, started_at: now(), finished_at: now() }
    state.executionLogs.unshift(execution)
    saveState(state)
    return ok({ execution_id: execution.execution_id, total_count: 1 })
  }
  if (path === '/score-calculation/status') return ok(state.executionLogs.find(e => e.execution_id === params.execution_id) || state.executionLogs[0] || null)
  if (path === '/score-calculation/logs') {
    const page = Number(params.page || 1)
    const size = Number(params.size || 10)
    return ok({ total: state.executionLogs.length, page, size, list: state.executionLogs.slice((page - 1) * size, page * size) })
  }

  if (path === '/score-result/list') return ok({ ...paginate(state.scoreResults, params), page_size: Number(params.page_size || 10) })
  if (path === '/score-result/periods') return ok([{ year: 2026, month: 4 }])
  if (path === '/score-result/stats') return ok({ total_count: state.scoreResults.length, completed_count: state.scoreResults.length, pending_count: 0, avg_score: 90, max_score: 90, min_score: 90, grade_distribution: { A: 1, B: 0, C: 0, D: 0, E: 0 } })
  if (path.startsWith('/score-result/')) {
    const item = state.scoreResults.find(r => r.id === Number(path.split('/')[2])) || state.scoreResults[0]
    return ok({ ...item, employee_info: item, source_metrics: {}, calculated_metrics: {}, calculation_result: { score: item?.score || 0, grade: item?.grade || 'A', final_performance_score: item?.score || 0, total_commission: item?.performance_amount || 0 }, summary_results_cn: [] })
  }

  if (path.includes('/log')) return ok(paginate([], params))
  if (path === '/simulate/run') return ok({ performance: '0ms', result: body.context || {}, trace: {} })
  if (path === '/validation/data') return ok({ warnings: [] })

  if (path === '/rule-engine/list') {
    const page = Number(params.page || 1)
    const size = Number(params.size || 10)
    const filtered = state.ruleGraphs.filter(g => {
      if (params.department && g.department !== params.department) return false
      if (params.keyword && !String(g.name || '').includes(String(params.keyword))) return false
      return true
    })
    const list = filtered.map(g => ({
      id: g.id,
      name: g.name,
      description: g.description,
      tags: g.tags,
      department: g.department || '',
      status: g.status,
      author: g.author,
      node_count: g.graphData?.nodes?.length || 0,
      edge_count: g.graphData?.edges?.length || 0,
      created_at: g.createdAt,
      updated_at: g.updatedAt,
    }))
    return ok({ total: list.length, page, size, list: list.slice((page - 1) * size, page * size) })
  }
  if (path === '/rule-engine/save') {
    const id = String(params.id || ('graph_' + Date.now()))
    const existing = state.ruleGraphs.findIndex(g => g.id === id)
    const item = {
      id,
      name: body.name || '未命名规则',
      description: body.description || '',
      tags: body.tags || [],
      department: body.department ?? state.ruleGraphs[existing]?.department ?? '',
      status: 1,
      author: 'mock',
      createdAt: now(),
      updatedAt: now(),
      graphData: body.graphData || { nodes: [], edges: [] },
      requestParams: body.requestParams || {},
    }
    if (existing >= 0) state.ruleGraphs[existing] = { ...state.ruleGraphs[existing], ...item, createdAt: state.ruleGraphs[existing].createdAt }
    else state.ruleGraphs.push(item)
    saveState(state)
    return ok({ id, name: item.name, createdAt: item.createdAt, updatedAt: item.updatedAt })
  }
  if (path.startsWith('/rule-engine/')) {
    const id = path.split('/')[2]
    if (method === 'delete') {
      state.ruleGraphs = state.ruleGraphs.filter(g => g.id !== id)
      saveState(state)
      return ok({ bound_templates: [] })
    }
    return ok(state.ruleGraphs.find(g => g.id === id) || state.ruleGraphs[0])
  }
  return ok(null)
}

export const mockAdapter: AxiosAdapter = async (config) => {
  await new Promise(resolve => setTimeout(resolve, 80))
  const data = handle(config)
  return response(config, data)
}
