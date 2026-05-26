import type {
  AiRuleAssistantReply,
  AiRuleConfirmationCard,
  AiRuleConversationState,
  AiRuleDataContext,
  AiRuleMessage,
  AiRulePendingTask,
  AiRulePatchCandidate,
  AiRulePatchProposal,
  AiRuleUploadedFile,
  MinimaxConfig,
} from '@/types/aiRuleAssistant'
import * as XLSX from 'xlsx'
import { getMetrics } from '@/api/metricApi'
import { getDepartments, getStaff } from '@/api/staffApi'
import { getTargets } from '@/api/targetApi'

const MINIMAX_CONFIG_KEY = 'pms_rule_ai_minimax_config'
const DEFAULT_EMBEDDED_KNOWLEDGE = [
  'GoRules 表达式规则：',
  '1. 不支持 if(条件, 值1, 值2)，必须使用 条件 ? 值1 : 值2。',
  '2. 不支持 &&，逻辑与必须使用 and。',
  '3. min() 接收数组参数，必须写成 min([a, b])。',
  '4. 当前节点内引用前面已经定义过的表达式 key，必须使用 $.field。',
  '5. 跨节点引用必须使用 referenceBase.field。',
  '6. referenceBase = outputPath || nodeId。',
  '7. 不允许写 $nodeId.field，也不允许写 $.outputPath.field。',
].join('\n')
const DEFAULT_MINIMAX_CONFIG: MinimaxConfig = {
  apiKey: '',
  baseUrl: 'https://api.minimaxi.com/v1/chat/completions',
  model: 'MiniMax-M1',
  backendBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8090/api',
  undoSnapshotLimit: 20,
  embeddedKnowledge: DEFAULT_EMBEDDED_KNOWLEDGE,
}

const makeId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
const makeAiNodeId = (name: string, prefix = 'ai_node') => {
  const slug = String(name || prefix)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${prefix}_${slug || 'generated'}`
}

type DecisionNode = Record<string, any>
type RuleMatch = {
  candidate: AiRulePatchCandidate
  proposal: AiRulePatchProposal
  score: number
}

type GraphSource = {
  label: string
  graph: AiRuleDataContext['graph']
}

export function loadMinimaxConfig(): MinimaxConfig {
  try {
    const raw = localStorage.getItem(MINIMAX_CONFIG_KEY)
    if (!raw) return DEFAULT_MINIMAX_CONFIG
    return { ...DEFAULT_MINIMAX_CONFIG, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_MINIMAX_CONFIG
  }
}

export function saveMinimaxConfig(config: MinimaxConfig) {
  localStorage.setItem(MINIMAX_CONFIG_KEY, JSON.stringify(config))
}

function trimSlash(value: string) {
  return value.replace(/\/+$/, '')
}

function buildUrl(baseUrl: string, path: string, params?: Record<string, any>) {
  const url = new URL(`${trimSlash(baseUrl)}${path}`)
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    url.searchParams.set(key, String(value))
  })
  url.searchParams.set('_t', String(Date.now()))
  return url.toString()
}

async function fetchBackendData<T>(baseUrl: string, path: string, params?: Record<string, any>): Promise<T> {
  const token = localStorage.getItem('token')
  const response = await fetch(buildUrl(baseUrl, path, params), {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Cache-Control': 'no-cache',
    },
  })

  if (!response.ok) {
    throw new Error(`后台请求失败：${response.status}`)
  }

  const payload = await response.json()
  if (payload?.code !== 0) {
    throw new Error(payload?.message || '后台返回失败')
  }

  return payload.data as T
}

export async function testBackendConnection(backendBaseUrl?: string) {
  const baseUrl = trimSlash(backendBaseUrl || DEFAULT_MINIMAX_CONFIG.backendBaseUrl)
  const departments = await fetchBackendData<string[]>(baseUrl, '/staff/get_department')
  return {
    success: true,
    message: `后台连接成功，读取到 ${departments.length} 个部门`,
  }
}

export function getAiChatHistoryKey(graphId?: string | null) {
  return `pms_rule_ai_chat_${graphId || 'draft'}`
}

export function loadAiChatHistory(graphId?: string | null): AiRuleMessage[] {
  try {
    const raw = localStorage.getItem(getAiChatHistoryKey(graphId))
    if (!raw) return []
    return JSON.parse(raw)
  } catch {
    return []
  }
}

export function saveAiChatHistory(graphId: string | null | undefined, messages: AiRuleMessage[]) {
  try {
    localStorage.setItem(getAiChatHistoryKey(graphId), JSON.stringify(messages))
  } catch {
    // Ignore chat history persistence errors to avoid breaking the UI.
  }
}

export function getAiConversationStateKey(graphId?: string | null) {
  return `pms_rule_ai_conversation_${graphId || 'draft'}`
}

function hydrateStoredMessage(message: any): AiRuleMessage {
  const baseMessage: AiRuleMessage = {
    id: String(message?.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
    role: message?.role === 'assistant' || message?.role === 'system' ? message.role : 'user',
    content: String(message?.content || ''),
    createdAt: String(message?.createdAt || new Date().toISOString()),
    source: message?.source === 'minimax' ? 'minimax' : 'mock',
    proposal: message?.proposal || null,
    candidates: Array.isArray(message?.candidates) ? message.candidates : undefined,
    confirmation: message?.confirmation || null,
    pendingTask: message?.pendingTask || null,
    debug: message?.debug && typeof message.debug === 'object' ? { ...message.debug } : undefined,
  }

  if (baseMessage.debug?.normalizedProposal) return baseMessage

  if (baseMessage.proposal?.operations?.length) {
    return {
      ...baseMessage,
      debug: {
        ...(baseMessage.debug || {}),
        normalizedProposal: JSON.stringify(baseMessage.proposal, null, 2),
      },
    }
  }

  if (baseMessage.debug?.rawModelResponse) {
    const parsed = parseAssistantJson(baseMessage.debug.rawModelResponse)
    const proposal = parsed?.proposal || null
    return {
      ...baseMessage,
      proposal,
      debug: {
        ...(baseMessage.debug || {}),
        normalizedProposal: proposal ? JSON.stringify(proposal, null, 2) : undefined,
      },
    }
  }

  return baseMessage
}

function hydrateStoredDebugRecord(record: any): AiRuleDebugRecord {
  const baseRecord: AiRuleDebugRecord = {
    ...record,
    normalizedProposal: typeof record?.normalizedProposal === 'string' ? record.normalizedProposal : undefined,
  }
  if (baseRecord.normalizedProposal) return baseRecord
  if (!record?.rawModelResponse) return baseRecord
  const parsed = parseAssistantJson(record.rawModelResponse)
  return {
    ...baseRecord,
    normalizedProposal: parsed?.proposal ? JSON.stringify(parsed.proposal, null, 2) : undefined,
  }
}

export function loadAiConversationState(graphId?: string | null): AiRuleConversationState {
  try {
    const raw = localStorage.getItem(getAiConversationStateKey(graphId))
    if (!raw) {
      return {
        graphId,
        messages: loadAiChatHistory(graphId),
        uploads: [],
        confirmationDrafts: {},
        pendingTask: null,
        debugRecords: [],
      }
    }
    const parsed = JSON.parse(raw)
    return {
      graphId,
      messages: Array.isArray(parsed?.messages) ? parsed.messages.map(hydrateStoredMessage) : loadAiChatHistory(graphId).map(hydrateStoredMessage),
      uploads: Array.isArray(parsed?.uploads) ? parsed.uploads : [],
      confirmationDrafts: parsed?.confirmationDrafts && typeof parsed.confirmationDrafts === 'object' ? parsed.confirmationDrafts : {},
      pendingTask: parsed?.pendingTask && typeof parsed.pendingTask === 'object' ? parsed.pendingTask : null,
      debugRecords: Array.isArray(parsed?.debugRecords) ? parsed.debugRecords.map(hydrateStoredDebugRecord) : [],
    }
  } catch {
    return {
      graphId,
      messages: loadAiChatHistory(graphId).map(hydrateStoredMessage),
      uploads: [],
      confirmationDrafts: {},
      pendingTask: null,
      debugRecords: [],
    }
  }
}

export function saveAiConversationState(graphId: string | null | undefined, state: AiRuleConversationState) {
  const clampText = (value: any, limit: number) => {
    const text = String(value || '')
    return text.length > limit ? `${text.slice(0, limit)}\n...[truncated]` : text
  }

  const compactMessages = (state.messages || []).map(message => ({
    ...message,
    debug: message.debug
      ? {
          ...message.debug,
          requestInstruction: clampText(message.debug.requestInstruction, 20000),
          requestPayload: clampText(message.debug.requestPayload, 60000),
          rawModelResponse: clampText(message.debug.rawModelResponse, 120000),
          normalizedProposal: clampText(message.debug.normalizedProposal, 60000),
        }
      : undefined,
  }))

  const compactDebugRecords = (state.debugRecords || []).map(record => ({
    ...record,
    requestInstruction: clampText(record.requestInstruction, 20000),
    requestPayload: clampText(record.requestPayload, 60000),
    rawModelResponse: clampText(record.rawModelResponse, 120000),
    normalizedProposal: clampText(record.normalizedProposal, 60000),
  }))

  try {
    localStorage.setItem(
      getAiConversationStateKey(graphId),
      JSON.stringify({
        graphId,
        messages: compactMessages,
        uploads: state.uploads || [],
        confirmationDrafts: state.confirmationDrafts || {},
        pendingTask: state.pendingTask || null,
        debugRecords: compactDebugRecords,
      }),
    )
  } catch {
    try {
      localStorage.setItem(
        getAiConversationStateKey(graphId),
        JSON.stringify({
          graphId,
          messages: compactMessages.map(message => ({
            ...message,
            debug: message.debug
              ? {
                  requestInstruction: message.debug.requestInstruction,
                  normalizedProposal: message.debug.normalizedProposal,
                }
              : undefined,
          })),
          uploads: [],
          confirmationDrafts: state.confirmationDrafts || {},
          pendingTask: state.pendingTask || null,
          debugRecords: [],
        }),
      )
    } catch {
      // Ignore persistence failure; in-memory state should continue to work.
    }
  }
  saveAiChatHistory(graphId, compactMessages)
}

function summarizeWorkbookForAi(workbook: XLSX.WorkBook) {
  const sheets = workbook.SheetNames.map(name => {
    const sheet = workbook.Sheets[name]
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, {
      defval: '',
      raw: false,
    })
    const columns = rows.length
      ? Array.from(new Set(rows.flatMap(row => Object.keys(row || {}))))
      : []
    const positionKeys = ['岗位', '职位', '岗位名称', '职务', '角色', 'post', 'position']
    const departmentKeys = ['部门', '所属部门', '部门名称', 'group', '组别', '团队']
    const matchedPositionKey = columns.find(column =>
      positionKeys.some(key => normalizeText(column).includes(normalizeText(key))),
    )
    const matchedDepartmentKey = columns.find(column =>
      departmentKeys.some(key => normalizeText(column).includes(normalizeText(key))),
    )
    const uniquePositions = matchedPositionKey
      ? Array.from(new Set(rows.map(item => String(item?.[matchedPositionKey] || '').trim()).filter(Boolean))).slice(0, 100)
      : []
    const uniqueDepartments = matchedDepartmentKey
      ? Array.from(new Set(rows.map(item => String(item?.[matchedDepartmentKey] || '').trim()).filter(Boolean))).slice(0, 100)
      : []
    return {
      name,
      rowCount: rows.length,
      columns,
      positionColumn: matchedPositionKey,
      departmentColumn: matchedDepartmentKey,
      uniquePositions,
      uniqueDepartments,
      rows: rows.slice(0, 150),
    }
  })

  return {
    kind: 'excel',
    sheetCount: workbook.SheetNames.length,
    sheets,
  }
}

export async function readAssistantBackendData(department?: string | null, backendBaseUrl?: string) {
  const baseUrl = trimSlash(backendBaseUrl || DEFAULT_MINIMAX_CONFIG.backendBaseUrl)

  let useMock = false
  let departments: string[] = []
  let staff: Array<Record<string, any>> = []
  let metricsPayload: { items: Array<Record<string, any>> } = { items: [] }
  let targetsPayload: { items: Array<Record<string, any>> } = { items: [] }

  try {
    ;[departments, staff, metricsPayload, targetsPayload] = await Promise.all([
      fetchBackendData<string[]>(baseUrl, '/staff/get_department'),
      fetchBackendData<Array<Record<string, any>>>(baseUrl, '/staff', department ? { department } : undefined),
      fetchBackendData<{ items: Array<Record<string, any>> }>(baseUrl, '/metrics', {
        department: department || undefined,
        page: 1,
        page_size: 20,
      }),
      fetchBackendData<{ items: Array<Record<string, any>> }>(baseUrl, '/targets', {
        department: department || undefined,
        page: 1,
        page_size: 20,
      }),
    ])
  } catch (error) {
    console.warn('Backend read failed, fallback to mock API.', error)
    useMock = true
    const [deptRes, staffRes, metricRes, targetRes] = await Promise.all([
      getDepartments(),
      getStaff(department ? { department } : undefined),
      getMetrics({ department: department || undefined, page: 1, pageSize: 20 }),
      getTargets({ department: department || undefined, page: 1, pageSize: 20 }),
    ])
    departments = deptRes.data.data || []
    staff = staffRes.data.data || []
    metricsPayload = { items: metricRes.data.data?.items || [] }
    targetsPayload = { items: targetRes.data.data?.items || [] }
  }

  return {
    source: useMock ? 'mock' : 'backend',
    departments,
    staff,
    metrics: metricsPayload.items || [],
    targets: targetsPayload.items || [],
  }
}

function normalizeText(value: string) {
  return String(value || '')
    .replace(/["'`]/g, '')
    .replace(/[锛堬級()锛屻€傘€佲€溾€濃€樷€欙細:锛?\-_/\\|]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase()
}

function sanitizePlainText(content: string) {
  return String(content || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```(?:json|markdown|md|text)?/gi, '')
    .replace(/```/g, '')
    .replace(/^\s*#{1,6}\s*/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/\r/g, '')
    .trim()
}

function looksLikeStableNodeId(value: string) {
  const text = String(value || '').trim()
  if (!text) return false
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(text)) return true
  if (/^(ai_|fn_|expr_|dt_|sw_|node_)/i.test(text)) return true
  return false
}

function normalizeNodeId(rawId: any, fallbackName?: string, prefix = 'ai_node') {
  const candidate = String(rawId || '').trim()
  if (looksLikeStableNodeId(candidate)) return candidate
  if (candidate && !/^(新节点id|新增节点id|new[-_ ]?node(id)?)/i.test(candidate)) return candidate
  if (fallbackName) return makeAiNodeId(fallbackName, prefix)
  return makeAiNodeId(prefix, prefix)
}

function stringifyAny(value: any) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    return value
      .map(item => {
        if (typeof item === 'string') return item
        if (typeof item?.text === 'string') return item.text
        if (typeof item?.content === 'string') return item.content
        return JSON.stringify(item)
      })
      .join('\n')
  }
  if (value && typeof value === 'object') {
    if (typeof value.content === 'string') return value.content
    return JSON.stringify(value, null, 2)
  }
  return String(value ?? '')
}

function resolveNodeReferenceBase(node: any) {
  const outputPath = String(node?.content?.outputPath || node?.config?.outputPath || '').trim()
  const nodeId = String(node?.id || '').trim()
  return outputPath || nodeId || null
}

function summarizeGraph(graph: AiRuleDataContext['graph']) {
  const nodes = graph.nodes || []
  const decisionNodes = nodes.filter(node => node.type === 'decisionTableNode')
  return {
    nodeCount: nodes.length,
    edgeCount: (graph.edges || []).length,
    decisionTableCount: decisionNodes.length,
    nodeNames: nodes.slice(0, 50).map(node => ({ id: node.id, name: node.name, type: node.type })),
    decisionTables: decisionNodes.slice(0, 20).map(node => ({
      id: node.id,
      name: node.name,
      outputPath: node.content?.outputPath || node.config?.outputPath || null,
      referenceBase: resolveNodeReferenceBase(node),
      outputs: (node.content?.outputs || []).map((item: any) => item.field || item.name),
    })),
  }
}

function summarizeNodeContent(node: Record<string, any> | null | undefined) {
  if (!node) return null

  if (node.type === 'decisionTableNode') {
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      outputPath: node.content?.outputPath || node.config?.outputPath || null,
      referenceBase: resolveNodeReferenceBase(node),
      inputs: (node.content?.inputs || []).map((item: any) => item.field || item.name),
      outputs: (node.content?.outputs || []).map((item: any) => item.field || item.name),
      rules: (node.content?.rules || []).slice(0, 20),
    }
  }

  if (node.type === 'expressionNode') {
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      outputPath: node.content?.outputPath || node.config?.outputPath || null,
      referenceBase: resolveNodeReferenceBase(node),
      expressions: (node.content?.expressions || []).slice(0, 20).map((item: any) => ({
        key: item.key,
        value: item.value,
      })),
    }
  }

  if (node.type === 'switchNode') {
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      hitPolicy: node.content?.hitPolicy,
      statements: (node.content?.statements || []).slice(0, 50).map((item: any) => ({
        id: item.id,
        condition: item.condition,
        isDefault: !!item.isDefault,
      })),
    }
  }

  if (node.type === 'functionNode') {
    return {
      id: node.id,
      name: node.name,
      type: node.type,
      code: String(node.content?.source || node.content?.code || '').slice(0, 2000),
    }
  }

  return {
    id: node.id,
    name: node.name,
    type: node.type,
    content: node.content,
  }
}

function buildFullGraphContext(graph: AiRuleDataContext['graph']) {
  return {
    nodes: (graph.nodes || []).map(node => summarizeNodeContent(node)),
    edges: (graph.edges || []).map(edge => ({
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      sourceHandle: (edge as any).sourceHandle,
      type: edge.type,
    })),
  }
}

function dedupeCandidates(candidates: AiRulePatchCandidate[]) {
  const seen = new Set<string>()
  return candidates.filter(candidate => {
    const key = [candidate.nodeId, candidate.nodeName, candidate.rowIndex ?? 'node', candidate.outputField ?? ''].join('|')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function summarizeUploadedJson(parsedJson: any) {
  if (parsedJson?.kind === 'excel' && Array.isArray(parsedJson.sheets)) {
    const allPositions = Array.from(
      new Set(
        parsedJson.sheets.flatMap((sheet: any) => (Array.isArray(sheet?.uniquePositions) ? sheet.uniquePositions : [])),
      ),
    ).slice(0, 200)
    const allDepartments = Array.from(
      new Set(
        parsedJson.sheets.flatMap((sheet: any) => (Array.isArray(sheet?.uniqueDepartments) ? sheet.uniqueDepartments : [])),
      ),
    ).slice(0, 200)
    return {
      kind: 'excel',
      sheetCount: parsedJson.sheetCount || parsedJson.sheets.length,
      sheets: parsedJson.sheets.map((sheet: any) => ({
        name: sheet.name,
        rowCount: sheet.rowCount,
        columns: sheet.columns || [],
        positionColumn: sheet.positionColumn,
        departmentColumn: sheet.departmentColumn,
        uniquePositions: (sheet.uniquePositions || []).slice(0, 50),
        uniqueDepartments: (sheet.uniqueDepartments || []).slice(0, 50),
        rows: (sheet.rows || []).slice(0, 120),
      })),
      allPositions,
      allDepartments,
    }
  }
  if (parsedJson?.nodes && parsedJson?.edges) {
    return {
      nodeCount: Array.isArray(parsedJson.nodes) ? parsedJson.nodes.length : 0,
      edgeCount: Array.isArray(parsedJson.edges) ? parsedJson.edges.length : 0,
      decisionTables: Array.isArray(parsedJson.nodes)
        ? parsedJson.nodes
            .filter((node: any) => node.type === 'decisionTableNode')
            .slice(0, 20)
            .map((node: any) => ({
              id: node.id,
              name: node.name,
              outputFields: (node.content?.outputs || []).map((item: any) => item.field || item.name),
            }))
        : [],
    }
  }
  if (Array.isArray(parsedJson)) return { type: 'array', length: parsedJson.length }
  if (parsedJson && typeof parsedJson === 'object') return { keys: Object.keys(parsedJson).slice(0, 20) }
  return { value: String(parsedJson) }
}

function buildUploadPayload(file: AiRuleUploadedFile) {
  if (file.parsedJson?.kind === 'excel') {
    return {
      name: file.name,
      parsedJson: summarizeUploadedJson(file.parsedJson),
      content: undefined,
    }
  }
  return {
    name: file.name,
    parsedJson: file.parsedJson ? summarizeUploadedJson(file.parsedJson) : undefined,
    content: file.content.slice(0, 12000),
  }
}

function buildGraphAnswer(context: AiRuleDataContext) {
  const summary = summarizeGraph(context.graph)
  return [
    `当前规则《${context.graphName || '未命名规则'}》共有 ${summary.nodeCount} 个节点。`,
    `其中决策表 ${summary.decisionTableCount} 个。`,
    context.activeNode ? `当前打开节点：${context.activeNode.name}（${context.activeNode.type}）。` : '',
    summary.decisionTables.length
      ? `关键决策表包括：${summary.decisionTables.map(item => item.name).join('、')}。`
      : '当前图谱中没有决策表节点。',
  ]
    .filter(Boolean)
    .join('\n')
}

function buildBackendAnswer(context: AiRuleDataContext) {
  return [
    '已读取上下文数据。',
    `部门 ${context.departments?.length || 0} 个，人员 ${(context.staff || []).length} 条，指标 ${(context.metrics || []).length} 条，目标 ${(context.targets || []).length} 条。`,
    context.department ? `当前部门：${context.department}。` : '当前未按部门过滤。',
  ].join('\n')
}

function buildUploadsAnswer(context: AiRuleDataContext) {
  if (!context.uploads?.length) return '当前没有上传文件。'
  const names = context.uploads.map(file => {
    if (file.parsedJson?.nodes && file.parsedJson?.edges) {
      return `${file.name}（图谱 ${file.parsedJson.nodes.length} 节点）`
    }
    return file.name
  })
  return `当前已上传 ${context.uploads.length} 个文件：${names.join('、')}。`
}

function buildDecisionTableGuidance(prompt: string, context: AiRuleDataContext) {
  const targetNode =
    (context.mentionedNodes || []).find(node => node.type === 'decisionTableNode') ||
    (context.activeNode?.type === 'decisionTableNode' ? context.activeNode : null)
  if (!targetNode) return null

  const graphNode = (context.graph.nodes || []).find(node => node.id === targetNode.id)
  if (!graphNode || graphNode.type !== 'decisionTableNode') return null

  const inputs = (graphNode.content?.inputs || []).map((item: any) => item.field || item.name).filter(Boolean)
  const outputs = (graphNode.content?.outputs || []).map((item: any) => item.field || item.name).filter(Boolean)
  const rules = graphNode.content?.rules || []
  const normalizedPrompt = normalizeText(prompt)

  if (/(怎么改|如何改|怎么做|如何做|需要加|新增)/.test(prompt) && /(内勤|岗位|规则)/.test(prompt)) {
    const base = [
      `当前节点“${targetNode.name}”是一个决策表。`,
      `现有条件列：${inputs.join('、') || '无'}。`,
      `现有输出列：${outputs.join('、') || '无'}。`,
      `当前共有 ${rules.length} 条规则。`,
    ]

    if (!inputs.some(item => normalizeText(item).includes(normalizeText('post')) || normalizeText(item).includes(normalizeText('岗位')))) {
      base.push('如果要支持“内勤”岗位，首先需要在这个决策表中增加一个岗位相关的条件列，否则无法区分负责人和内勤。')
    } else {
      base.push('如果要支持“内勤”岗位，可以直接在当前决策表中新增内勤对应的规则行。')
    }

    if (normalizedPrompt.includes(normalizeText('内勤'))) {
      base.push('建议做法：')
      base.push(`1. 在条件列中确认存在“岗位/post”字段。`)
      base.push(`2. 新增一条或多条岗位为“内勤”的规则行。`)
      base.push(`3. 按需要补齐分组、档位或基础工资等输出值。`)
    }

    return base.join('\n')
  }

  return null
}

export function buildProposalFromCandidate(
  candidate: AiRulePatchCandidate,
  graph: AiRuleDataContext['graph'],
  sourcePrompt: string,
): AiRulePatchProposal | null {
  const valueMatch = sourcePrompt.match(/([0-9]+(?:\.[0-9]+)?)/g)
  const nextValue = valueMatch?.[valueMatch.length - 1]
  if (!nextValue) return null

  const node = (graph.nodes || []).find(item => item.id === candidate.nodeId)
  if (!node || node.type !== 'decisionTableNode' || candidate.rowIndex === undefined || !candidate.outputField) {
    return null
  }

  const outputs = node.content?.outputs || []
  const rules = node.content?.rules || []
  const targetRow = rules[candidate.rowIndex]
  if (!targetRow) return null

  const output =
    outputs.find((item: any) => item.field === candidate.outputField || item.name === candidate.outputField) ||
    (outputs.length === 1 ? outputs[0] : null)
  if (!output) return null

  const targetField = output.id || output.field
  const oldValue = String(targetRow?.[targetField] ?? targetRow?.[output.field] ?? '')

  return {
    summary: `修改${candidate.nodeName}：第 ${candidate.rowIndex + 1} 行 ${candidate.outputField} 改为 ${nextValue}`,
    operations: [
      {
        type: 'updateDecisionTableCell',
        nodeId: candidate.nodeId,
        nodeName: candidate.nodeName,
        rowIndex: candidate.rowIndex,
        field: output.field,
        oldValue,
        newValue: nextValue,
      },
    ],
  }
}

function inferDecisionTableSchemaProposal(
  text: string,
  context: AiRuleDataContext,
): AiRulePatchProposal | null {
  const raw = sanitizePlainText(text)
  if (!/决策表/.test(raw) || !/输出列|输出字段|outputs/.test(raw)) return null

  const nodeIdMatch = raw.match(/nodeId:\s*([A-Za-z0-9_\-]+)/i)
  const nodeNameMatch = raw.match(/决策表[「“"]([^」”"]+)[」”"]/)
  const explicitArrayMatch = raw.match(/outputs\s*定义为\s*\[([^\]]+)\]/i)
  const arrayFields = explicitArrayMatch
    ? explicitArrayMatch[1]
        .split(',')
        .map(item => item.replace(/["'`\s]/g, '').trim())
        .filter(Boolean)
    : []
  const inlineFields = Array.from(
    raw.matchAll(/添加输出列\s*[`"'“”]?([A-Za-z_][A-Za-z0-9_]*)[`"'“”]?/g),
  )
    .map(match => String(match[1] || '').trim())
    .filter(Boolean)
  const outputFields = Array.from(new Set([...arrayFields, ...inlineFields]))
  if (!outputFields.length) return null

  const nodeId = String(nodeIdMatch?.[1] || '').trim()
  const nodeName = String(nodeNameMatch?.[1] || '').trim()
  const targetNode =
    (nodeId && (context.graph.nodes || []).find(node => String(node.id) === nodeId)) ||
    (nodeName && (context.graph.nodes || []).find(node => String(node.name || '').trim() === nodeName)) ||
    null
  if (!targetNode || targetNode.type !== 'decisionTableNode') return null

  const currentInputs = (targetNode.content?.inputs || []).map((item: any) => ({
    key: item.field || item.name || item.id,
    label: item.name || item.field || item.id,
    kind: 'input' as const,
  }))
  const currentOutputs = (targetNode.content?.outputs || []).map((item: any) => ({
    key: item.field || item.name || item.id,
    label: item.name || item.field || item.id,
    kind: 'output' as const,
  }))
  const nextOutputs = Array.from(
    new Map(
      [...currentOutputs, ...outputFields.map(field => ({ key: field, label: field, kind: 'output' as const }))].map(item => [item.key, item]),
    ).values(),
  )

  return {
    summary: `为「${targetNode.name}」决策表添加输出列 ${outputFields.join('、')}`,
    operations: [
      {
        type: 'updateDecisionTableSchema',
        nodeId: String(targetNode.id),
        nodeName: targetNode.name,
        decisionInputs: currentInputs,
        decisionOutputs: nextOutputs,
        outputField: nextOutputs.map(item => item.key).join(','),
      },
    ],
  }
}

function makeSwitchStatementId(scope: 'post' | 'group', value: string, index: number) {
  const text = String(value || '').trim()
  const known: Record<string, string> = {
    部门负责人: 'dept_manager',
    三级机构负责人: 'group_leader',
    开票员: 'billing_clerk',
    内勤: 'office_staff',
    商务经理: 'biz_manager',
    活动A品提成: 'activity_a',
    商业一组: 'group_1',
    商业二组: 'group_2',
  }
  return known[text] || `${scope}_${index + 1}`
}

function inferSwitchFrameworkProposal(text: string, context: AiRuleDataContext): AiRulePatchProposal | null {
  const raw = sanitizePlainText(text)
  if (!/switch_post|岗位分流|按岗位分流|post\s*==/.test(raw)) return null

  const postValues = Array.from(raw.matchAll(/post\s*==\s*["“]([^"”]+)["”]/g))
    .map(match => String(match[1] || '').trim())
    .filter(Boolean)
  const groupValues = Array.from(raw.matchAll(/group\s*==\s*["“]([^"”]+)["”]/g))
    .map(match => String(match[1] || '').trim())
    .filter(Boolean)
  const uniquePostValues = Array.from(new Set(postValues))
  const uniqueGroupValues = Array.from(new Set(groupValues))
  if (!uniquePostValues.length) return null

  const inputNode = (context.graph.nodes || []).find(node => node.type === 'inputNode' && String(node.name || '').toLowerCase() === 'request') ||
    (context.graph.nodes || []).find(node => node.type === 'inputNode')
  const operations: any[] = [
    {
      type: 'addSwitchNode',
      nodeId: 'switch_post',
      nodeName: '岗位分流',
      statements: uniquePostValues.map((value, index) => ({
        id: makeSwitchStatementId('post', value, index),
        condition: `post == "${value}"`,
        label: value,
      })),
    },
  ]

  if (uniqueGroupValues.length) {
    operations.push({
      type: 'addSwitchNode',
      nodeId: 'switch_group',
      nodeName: '组别分流',
      statements: uniqueGroupValues.map((value, index) => ({
        id: makeSwitchStatementId('group', value, index),
        condition: `group == "${value}"`,
        label: value,
      })),
    })
  }

  if (inputNode?.id) {
    operations.push({
      type: 'addEdge',
      sourceId: String(inputNode.id),
      targetId: 'switch_post',
      sourceHandle: null,
    })
  }

  if (uniqueGroupValues.length) {
    uniquePostValues.forEach((value, index) => {
      if (!/三级机构负责人|开票员/.test(value)) return
      operations.push({
        type: 'addEdge',
        sourceId: 'switch_post',
        targetId: 'switch_group',
        sourceHandle: makeSwitchStatementId('post', value, index),
      })
    })
  }

  return {
    summary: '根据模型正文推导岗位与组别分流框架',
    operations,
  }
}

function extractTargetValue(prompt: string) {
  const match = prompt.match(/(?:鏀规垚|鏀逛负|璋冩垚|璋冩暣涓簗璁句负|璁剧疆涓簗鏇存柊涓簗鏉冮噸涓簗鍙樻垚)\s*([0-9.]+)/)
  return match?.[1] || null
}

function extractRenameValue(prompt: string) {
  const match = prompt.match(/(?:鏀瑰悕涓簗閲嶅懡鍚嶄负|鍚嶇О鏀规垚)\s*([^\n锛屻€傦紱]+)/)
  return match?.[1]?.trim() || null
}

function isModificationIntent(prompt: string) {
  return /(淇敼|鏀规垚|璋冩暣|璁句负|璁剧疆涓簗鏇存柊|鍙樻垚|閲嶅懡鍚峾鏀瑰悕)/.test(prompt)
}

function getDecisionNodes(graph: AiRuleDataContext['graph']) {
  return (graph.nodes || []).filter(node => node.type === 'decisionTableNode')
}

function getCandidateGraphs(context: AiRuleDataContext): GraphSource[] {
  const graphs: GraphSource[] = [{ label: 'current', graph: context.graph }]
  ;(context.uploads || []).forEach(file => {
    if (file.parsedJson?.nodes && file.parsedJson?.edges) {
      graphs.push({
        label: file.name,
        graph: file.parsedJson,
      })
    }
  })
  return graphs
}

function getRowDisplay(row: Record<string, any>, inputs: any[]) {
  return inputs
    .map((column: any) => {
      const key = column.id || column.field
      const rawValue = row[key] ?? row[column.field] ?? ''
      return String(rawValue).replace(/^"+|"+$/g, '')
    })
    .filter(Boolean)
    .join(' / ')
}

function inferDecisionNodeCandidates(
  prompt: string,
  graph: AiRuleDataContext['graph'],
  preferredNodeIds: string[] = [],
) {
  const normalizedPrompt = normalizeText(prompt)
  const value = extractTargetValue(prompt)
  const nodes = getDecisionNodes(graph)
  const matches: RuleMatch[] = []

  for (const node of nodes as DecisionNode[]) {
    const nodeName = String(node.name || '')
    const nodeNameNormalized = normalizeText(nodeName)
    const inputs = node.content?.inputs || []
    const outputs = node.content?.outputs || []
    const rules = node.content?.rules || []
    if (!outputs.length || !rules.length || !value) continue

    const explicitNodeMatch = nodeNameNormalized && normalizedPrompt.includes(nodeNameNormalized)
    const output =
      outputs.find((item: any) => {
        const field = normalizeText(item.field || '')
        const name = normalizeText(item.name || '')
        return (field && normalizedPrompt.includes(field)) || (name && normalizedPrompt.includes(name))
      }) || outputs[0]

    rules.forEach((row: Record<string, any>, rowIndex: number) => {
      let score = 0
      const reasons: string[] = []

      if (explicitNodeMatch) {
        score += 10
        reasons.push(`命中节点“${nodeName}”`)
      }

      if (preferredNodeIds.includes(node.id)) {
        score += 12
        reasons.push('命中当前指定节点')
      }

      inputs.forEach((column: any) => {
        const key = column.id || column.field
        const rowValue = String(row[key] ?? row[column.field] ?? '')
        const cleanValue = normalizeText(rowValue)
        if (cleanValue && normalizedPrompt.includes(cleanValue)) {
          score += 6
          reasons.push(`命中条件“${String(rowValue).replace(/^"+|"+$/g, '')}”`)
        }
      })

      const fieldMatch = normalizeText(output.field || '')
      if (fieldMatch && normalizedPrompt.includes(fieldMatch)) {
        score += 4
        reasons.push(`命中字段“${output.field}”`)
      }

      if (score <= 0) return

      matches.push({
        score,
        candidate: {
          nodeId: node.id,
          nodeName,
          outputField: output.field,
          rowIndex,
          matchReason: reasons.join('，') || '按当前上下文匹配',
        },
        proposal: {
          summary: `将“${nodeName}”中 ${getRowDisplay(row, inputs) || `第 ${rowIndex + 1} 行`} 的“${output.field}”改为 ${value}`,
          operations: [
            {
              type: 'updateDecisionTableCell',
              nodeId: node.id,
              nodeName,
              rowIndex,
              field: output.field,
              oldValue: String(row[output.id] ?? row[output.field] ?? ''),
              newValue: value,
            },
          ],
        },
      })
    })
  }

  return matches.sort((a, b) => b.score - a.score)
}

function inferDecisionTablePatch(
  prompt: string,
  graph: AiRuleDataContext['graph'],
  preferredNodeIds: string[] = [],
): AiRuleAssistantReply | null {
  const matches = inferDecisionNodeCandidates(prompt, graph, preferredNodeIds)
  if (!matches.length) return null

  const topMatch = matches[0]
  const sameNodeBatch = matches.filter(item => {
    return (
      item.candidate.nodeId === topMatch.candidate.nodeId &&
      item.candidate.outputField === topMatch.candidate.outputField &&
      item.score >= topMatch.score - 2
    )
  })

  if (
    sameNodeBatch.length > 1 &&
    (preferredNodeIds.includes(topMatch.candidate.nodeId) ||
      normalizeText(prompt).includes(normalizeText(topMatch.candidate.nodeName)))
  ) {
    const operations = sameNodeBatch.map(item => item.proposal.operations[0]).filter(Boolean)
    if (operations.length > 1) {
      return {
        source: 'mock',
        content: `已根据当前图谱生成批量修改建议。\n将“${topMatch.candidate.nodeName}”中匹配的 ${operations.length} 行“${topMatch.candidate.outputField}”统一修改。`,
        proposal: {
          summary: `批量修改“${topMatch.candidate.nodeName}”中 ${operations.length} 行“${topMatch.candidate.outputField}”`,
          operations,
        },
        candidates: sameNodeBatch.map(item => item.candidate),
      }
    }
  }

  if (matches.length === 1 || matches[0].score - matches[1].score >= 4) {
    return {
      source: 'mock',
      content: `已根据当前图谱生成修改建议。\n${matches[0].proposal.summary}`,
      proposal: matches[0].proposal,
      candidates: [matches[0].candidate],
    }
  }

  const topCandidates = matches.slice(0, 5).map(item => item.candidate)
  return {
    source: 'mock',
    content: '你的描述存在歧义。我找到了多个可能的规则，请先选择更准确的规则后再修改。',
    proposal: null,
    candidates: topCandidates,
  }
}

function normalizeDecisionProposal(
  proposal: AiRulePatchProposal | null | undefined,
  context: AiRuleDataContext,
  prompt: string,
) {
  if (!proposal?.operations?.length) return proposal

  const containsCreationOrRoutingOperations = proposal.operations.some(operation =>
    operation.type === 'addDecisionTableNode' ||
    operation.type === 'addExpressionNode' ||
    operation.type === 'addFunctionNode' ||
    operation.type === 'addSwitchNode' ||
    operation.type === 'addEdge' ||
    operation.type === 'updateSwitchStatements' ||
    operation.type === 'updateDecisionTableSchema' ||
    operation.type === 'updateInputSchema',
  )
  if (containsCreationOrRoutingOperations) return proposal

  const preferredNodeIds = (context.mentionedNodes || []).map(node => node.id)
  const fallback = inferDecisionTablePatch(prompt, context.graph, preferredNodeIds)
  if (!fallback?.proposal) return proposal

  const fallbackOperations = fallback.proposal.operations.filter(operation => operation.type === 'updateDecisionTableCell')
  if (!fallbackOperations.length) return proposal

  const normalizedOperations = proposal.operations.map(operation => {
    if (operation.type === 'updateExpressionValue' || operation.type === 'renameNode' || operation.type === 'addDecisionTableRow') {
      return operation
    }

    const matchedFallback =
      fallbackOperations.find(fallbackOperation => {
        return (
          (operation.rowIndex !== undefined && fallbackOperation.rowIndex === operation.rowIndex) ||
          (operation.field && fallbackOperation.field === operation.field && operation.nodeName === fallbackOperation.nodeName)
        )
      }) || fallbackOperations[0]

    return {
      ...operation,
      type: 'updateDecisionTableCell' as const,
      nodeId: matchedFallback.nodeId,
      nodeName: matchedFallback.nodeName,
      rowIndex: matchedFallback.rowIndex,
      field: matchedFallback.field,
      oldValue: matchedFallback.oldValue,
      newValue: operation.newValue ?? matchedFallback.newValue,
    }
  })

  return {
    ...proposal,
    operations: normalizedOperations,
  }
}

function inferExpressionPatch(prompt: string, context: AiRuleDataContext): AiRuleAssistantReply | null {
  const replacement = extractExpressionReplacement(prompt)
  if (!replacement) return null

  const proposal = buildExpressionProposal('修改表达式节点', replacement, context, prompt)
  if (!proposal) return null

  const target = extractExpressionTarget(prompt, context)
  return {
    source: 'mock',
    content: `已根据当前表达式节点生成修改建议。\n将 ${target?.node.name || '当前节点'} 的表达式修改为 ${replacement}`,
    proposal,
    candidates: target ? [{ nodeId: target.node.id, nodeName: target.node.name, matchReason: `命中表达式键 ${target.expression.key}` }] : undefined,
  }
}

function inferModificationReply(prompt: string, context: AiRuleDataContext): AiRuleAssistantReply | null {
  const expressionReply = inferExpressionPatch(prompt, context)
  if (expressionReply?.proposal) return expressionReply

  const graphSources = getCandidateGraphs(context)
  const preferredNodeIds = (context.mentionedNodes || []).map(node => node.id)
  const replies = graphSources
    .map(source => {
      const decisionReply = inferDecisionTablePatch(
        prompt,
        source.graph,
        source.label === 'current' ? preferredNodeIds : [],
      )
      if (decisionReply?.proposal || decisionReply?.candidates?.length) {
        return {
          ...decisionReply,
          content:
            source.label === 'current'
              ? decisionReply.content
              : `${decisionReply.content}\n当前命中的是上传图谱“${source.label}”中的规则。`,
        }
      }

      const renameReply = inferRenameNodePatch(prompt, source.graph)
      if (renameReply?.proposal || renameReply?.candidates?.length) {
        return {
          ...renameReply,
          content:
            source.label === 'current'
              ? renameReply.content
              : `${renameReply.content}\n当前命中的是上传图谱“${source.label}”中的节点。`,
        }
      }
      return null
    })
    .filter(Boolean) as AiRuleAssistantReply[]

  if (!replies.length) {
    if (isModificationIntent(prompt)) {
      return {
        source: 'mock',
        content: '我已读取当前规则和上传图谱，但你的描述还不足以唯一定位要修改的规则。请直接给出节点名，或补充分组、岗位等条件值。',
        proposal: null,
      }
    }
    return null
  }

  if (replies.length === 1) {
    if (replies[0].candidates?.length) {
      replies[0].candidates = dedupeCandidates(replies[0].candidates)
    }
    return replies[0]
  }

  const candidates = dedupeCandidates(replies.flatMap(reply => reply.candidates || []))
  return {
    source: 'mock',
    content: '我已经从当前规则和已上传图谱中找到了多个可能项，请先选择一个候选后再修改。',
    proposal: null,
    candidates,
  }
}

function inferRenameNodePatch(prompt: string, graph: AiRuleDataContext['graph']): AiRuleAssistantReply | null {
  const renameValue = extractRenameValue(prompt)
  if (!renameValue) return null

  const nodes = (graph.nodes || []).filter(node => node.name)
  const normalizedPrompt = normalizeText(prompt)
  const matched = nodes.filter(node => {
    const nodeName = normalizeText(node.name || '')
    return nodeName && normalizedPrompt.includes(nodeName)
  })

  if (!matched.length) return null

  if (matched.length > 1) {
    return {
      source: 'mock',
      content: '你的重命名描述命中了多个节点，请先明确要修改哪个节点。',
      proposal: null,
      candidates: matched.slice(0, 5).map(node => ({
        nodeId: node.id,
        nodeName: node.name || '',
        matchReason: '命中节点名称',
      })),
    }
  }

  return {
    source: 'mock',
    content: `已生成重命名建议：将“${matched[0].name}”改为“${renameValue}”。`,
    proposal: {
      summary: `将节点“${matched[0].name}”重命名为“${renameValue}”`,
      operations: [
        {
          type: 'renameNode',
          nodeId: matched[0].id,
          nodeName: matched[0].name,
          oldName: matched[0].name,
          newName: renameValue,
        },
      ],
    },
    candidates: [
      {
        nodeId: matched[0].id,
        nodeName: matched[0].name || '',
        matchReason: '命中节点名称',
      },
    ],
  }
}

function buildMockReply(prompt: string, context: AiRuleDataContext): AiRuleAssistantReply {
  const normalized = prompt.trim()
  const patchReply = inferModificationReply(normalized, context)
  if (patchReply) return patchReply

  const guidance = buildDecisionTableGuidance(normalized, context)
  if (guidance) {
    return { source: 'mock', content: guidance, proposal: null }
  }

  if (/(后台|数据)/.test(normalized)) {
    return { source: 'mock', content: buildBackendAnswer(context), proposal: null }
  }

  if (/(上传|文件)/.test(normalized)) {
    return { source: 'mock', content: buildUploadsAnswer(context), proposal: null }
  }

  return {
    source: 'mock',
    content: `${buildGraphAnswer(context)}\n\n${buildBackendAnswer(context)}`,
    proposal: null,
  }
}

function shouldRequireRuleProposal(prompt: string) {
  return /(创建|建立|搭建|生成|设计|输出|补充|新增|修改|修正|纠正|应用|建图|框架|节点|决策表|表达式|公式|测算|数据测算|计算|提成|权重|档位|分流|汇总|检查|审阅|查看|引用|路径|outputPath|patch|proposal)/i.test(prompt)
}

function sanitizeGoRulesExpressionSyntax(expression: string) {
  let next = String(expression || '').trim()
  if (!next) return next

  next = next.replace(/\s*\&\&\s*/g, ' and ')

  next = next.replace(/\bmin\s*\(\s*([^()[\],]+?)\s*,\s*([^()[\],]+?)\s*\)/g, 'min([$1, $2])')

  next = next.replace(
    /\bif\s*\(\s*([^,()]+?)\s*,\s*([^,()]+?)\s*,\s*([^()]+?)\s*\)/g,
    '($1) ? $2 : $3',
  )

  return next.replace(/\s+/g, ' ').trim()
}

function prefixLocalExpressionRefs(expression: string, availableKeys: string[]) {
  let next = String(expression || '')
  const keys = Array.from(new Set((availableKeys || []).map(key => String(key || '').trim()).filter(Boolean)))
    .sort((a, b) => b.length - a.length)
  if (!next || !keys.length) return next

  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    next = next.replace(new RegExp(`(?<![\\w$.])${escaped}(?![\\w.(])`, 'g'), `$.${key}`)
  }

  return next
}

function rewriteNodeIdRefsToOutputPath(
  expression: string,
  graph: AiRuleDataContext['graph'],
  currentNodeId?: string,
) {
  let next = String(expression || '')
  if (!next) return next

  const referenceBaseByNodeId = new Map<string, string>()
  ;(graph.nodes || []).forEach((node: any) => {
    const nodeId = String(node?.id || '').trim()
    const referenceBase = resolveNodeReferenceBase(node)
    if (nodeId && referenceBase) referenceBaseByNodeId.set(nodeId, referenceBase)
  })

  if (!referenceBaseByNodeId.size) return next

  next = next.replace(/\$([A-Za-z0-9_-]+)\.([A-Za-z_][A-Za-z0-9_]*)/g, (match, nodeId, field) => {
    const normalizedNodeId = String(nodeId || '').trim()
    if (currentNodeId && normalizedNodeId === String(currentNodeId).trim()) {
      return `$.${field}`
    }
    const referenceBase = referenceBaseByNodeId.get(normalizedNodeId)
    if (!referenceBase) return match
    return `${referenceBase}.${field}`
  })

  return next
}

function normalizeGoRulesProposalSyntax(
  proposal: AiRulePatchProposal | null | undefined,
  context: AiRuleDataContext,
) {
  if (!proposal?.operations?.length) return proposal

  return {
    ...proposal,
    operations: proposal.operations.map(operation => {
      if (operation.type === 'addExpressionNode') {
        const availableKeys: string[] = []
        return {
          ...operation,
          expressions: Array.isArray(operation.expressions)
            ? operation.expressions.map(item => {
                const key = String(item?.key || '').trim()
                const value = prefixLocalExpressionRefs(
                  rewriteNodeIdRefsToOutputPath(
                    sanitizeGoRulesExpressionSyntax(String(item?.value || '')),
                    context.graph,
                    String(operation.nodeId || '').trim(),
                  ),
                  availableKeys,
                )
                if (key) availableKeys.push(key)
                return {
                  ...item,
                  value,
                }
              })
            : operation.expressions,
        }
      }

      if (operation.type === 'updateExpressionValue') {
        const graphNode = (context.graph.nodes || []).find(node => String(node.id) === String(operation.nodeId || ''))
        const expressionKey = String(operation.expressionKey || operation.field || '').trim()
        const existingKeys = Array.isArray(graphNode?.content?.expressions)
          ? graphNode.content.expressions
              .map((item: any) => String(item?.key || '').trim())
              .filter(Boolean)
          : []
        const currentIndex = expressionKey ? existingKeys.indexOf(expressionKey) : -1
        const availableKeys = currentIndex > 0 ? existingKeys.slice(0, currentIndex) : []
        return {
          ...operation,
          newValue: prefixLocalExpressionRefs(
            rewriteNodeIdRefsToOutputPath(
              sanitizeGoRulesExpressionSyntax(String(operation.newValue || '')),
              context.graph,
              String(operation.nodeId || '').trim(),
            ),
            availableKeys,
          ),
        }
      }

      if (operation.type === 'addSwitchNode' || operation.type === 'updateSwitchStatements') {
        return {
          ...operation,
          newStatements: Array.isArray(operation.newStatements)
            ? operation.newStatements.map(statement => ({
                ...statement,
                condition: sanitizeGoRulesExpressionSyntax(String(statement?.condition || '')),
              }))
            : operation.newStatements,
          statements: Array.isArray((operation as any).statements)
            ? (operation as any).statements.map((statement: any) => ({
                ...statement,
                condition: sanitizeGoRulesExpressionSyntax(String(statement?.condition || '')),
              }))
            : (operation as any).statements,
        }
      }

      return operation
    }),
  }
}

function buildMinimaxPayload(prompt: string, context: AiRuleDataContext, config?: MinimaxConfig) {
  const shouldRequireProposal = shouldRequireRuleProposal(prompt)
  const systemPrompt = [
    '你是绩效规则助手。',
    '只输出纯文本或纯 JSON，不要使用 Markdown，不要输出代码块标记。',
    '如果需要修改规则，返回 JSON。',
    'JSON 结构必须是 {"content":"...","proposal":{"summary":"...","operations":[...]}}。',
    '凡是用户要求创建、建立、搭建、生成、设计、输出、补充、新增、修改、应用、建图、框架、节点、决策表、表达式、权重、档位、分流、汇总，都视为需要修改规则，必须返回 proposal。',
    '凡是用户要求“数据测算”“测算公式”“生成测算节点”“生成计算表达式”“修正引用路径”“检查公式引用”，也都视为需要修改规则，必须返回 proposal。',
    '如果用户要求“设计”节点或图谱，不要只输出设计说明；必须同时给出可执行 proposal.operations。',
    '当 taskMode 为 proposal_required 时，禁止只返回 content，禁止只返回 confirmation，必须返回 proposal；若部分参数缺失，先返回能创建的节点/表/连线，缺失项写入 content 说明。',
    '当用户要求检查公式、审阅引用路径、修正 outputPath、生成数据测算表达式时，不要反问“是否需要我生成 proposal”，必须直接返回 proposal。',
    '如果需要确认信息，也返回 JSON。',
      '确认结构必须是 {"content":"...","confirmation":{"title":"...","description":"...","submitLabel":"确认并继续","fields":[{"key":"group","label":"内勤所属组","inputType":"text","required":true},{"key":"performance_base","label":"绩效基础工资","inputType":"number","required":true}]}}。',
      '当信息不足时，不要中断任务。返回 confirmation 描述缺失槽位；收到 context.pendingTask 和 context.confirmationValues 后，继续原任务，不要重复询问已确认字段。',
      '当用户要求“创建框架”“搭建节点”“开始构建节点”“按此框架构建”或已经给出 switch/节点/连线结构时，必须返回 proposal，不要只返回 confirmation。',
      '如果只有少量非阻塞参数缺失，应先返回可创建的节点和连线 proposal；不要因为后续公式参数待确认而阻止框架节点创建。',
    '如果需要澄清歧义，也返回 JSON。',
    '歧义结构必须是 {"content":"...","candidates":[{"nodeId":"...","nodeName":"...","outputField":"...","rowIndex":0,"matchReason":"..."}]}。',
      'operations 仅允许 addExpressionNode、addFunctionNode、addDecisionTableNode、addSwitchNode、updateDecisionTableCell、updateDecisionTableSchema、addDecisionTableRow、generateMockInput、renameNode、updateExpressionValue、updateFunctionSource、updateSwitchStatements、addEdge。',
      '新增节点时必须提供真实 nodeId，不允许使用“新节点id”“新增节点id”或中文名称代替 nodeId。',
      '新增表达式节点使用 addExpressionNode；新增函数节点使用 addFunctionNode；如果使用 addNode，则必须提供 nodeType，并且 nodeType 只能是 expressionNode 或 functionNode。',
      'functionNode 的最小结构必须包含 nodeId、nodeName、source；expressionNode 的最小结构必须包含 nodeId、nodeName、expressions。',
      '节点选择规则：优先使用决策表和表达式。岗位/组别/部门/区间映射、固定档位工资、分档评分、权重配置，优先使用 decisionTableNode；单步公式、封顶/保底、比例、简单派生，优先使用 expressionNode；只有在存在多阶段顺序计算、跨多字段聚合、循环遍历、复杂分段扣罚、多中间变量复用、全局累计池时，才允许使用 functionNode。',
      '对于“规则框架搭建”“根据Excel梳理规则”“为某岗位搭建考核规则”这类场景，默认先拆成决策表节点和表达式节点，不要直接输出单个大函数节点。',
      '加权评分、达成率计算、封顶值处理、分段提成、固定映射关系，如果能够拆成有限个表达式或决策表，必须拆开，不允许偷懒合并成 functionNode。',
      '只有当用户明确要求“一个函数节点包住全部逻辑”，或者逻辑确实包含循环遍历、全局累计池、复杂状态机、多阶段可变流程时，才允许返回一个 addFunctionNode。',
      '当用户说“用函数节点实现”“一个函数节点解决”“规则框架先用函数包起来”时，必须返回单个 addFunctionNode，并把完整逻辑写入 source。',
      '每个 addFunctionNode 必须额外返回 functionReason，明确说明为什么该规则不能用决策表或表达式稳定表示。',
      '新增或修改连线时，sourceId 和 targetId 必须使用真实 nodeId；如果从 switch 分支连出，还必须提供 sourceHandle，sourceHandle 必须是 statement.id。',
    'GoRules 的 switchNode 条件必须是可执行表达式，不允许只写中文标签。必须写成 post == "部门负责人"、group == "商业一组"、post == "开票员" 这种格式。',
    'switchNode 的 statements 中必须提供 condition，condition 必须包含字段名和比较运算符；不要只返回 label/value，不要返回“部门负责人”“商业一组”这种裸中文文本。',
    '如果同一个 switch 需要先按岗位再按组别分流，岗位 switch 使用 post == "..."；组别 switch 使用 group == "..."；不要输出换行拼接的中文字符串。',
    'GoRules 表达式不支持 if(条件, 值1, 值2)；必须使用三元运算符：条件 ? 值1 : 值2。',
    'GoRules 表达式不支持 &&；逻辑与必须使用关键字 and。',
    'GoRules 的 min() 接收数组参数；不能写 min(a, b)，必须写成 min([a, b])。',
    'GoRules 同一表达式节点内，引用当前节点前面已经定义过的 key，必须写成 $.key。',
    'GoRules 跨节点字段引用，必须写成 目标节点的 referenceBase.field。',
    'referenceBase 的取值规则：优先使用 outputPath；如果 outputPath 为空，则使用节点 id。',
    '不要写 $.outputPath.field；$. 只用于当前节点自引用。',
    '不要写 $nodeId.field；跨节点引用应改写为 referenceBase.field。',
    '不要臆造不存在的别名，如 perf_output、score_cap；必须从 context.fullGraph 中读取目标节点的 outputPath 或 id。',
    '例如：如果决策表节点的 outputPath 是 sales_weight，则应写 sales_weight.ab_product_weight。',
    '例如：如果目标表达式节点没有 outputPath，且节点 id 是 n_1778738140018，则应写 n_1778738140018.org_management_score。',
    '例如：当前表达式节点内引用前一个 key sales_achieve_rate，则应写 $.sales_achieve_rate。',
    '表达式正确示例：gross_margin_rate = $.gross_profit / $.sales_amount * 100',
    '表达式正确示例：ab_score = sales_weight.ab_product_weight > 0 ? $.ab_rate * sales_weight.ab_product_weight : 0',
    '表达式正确示例：score = sales_rate > 120 ? 120 : sales_rate',
    '表达式正确示例：qualified = sales_rate > 100 and gross_rate > 100 ? 1 : 0',
    '表达式正确示例：cap_rate = min([sales_rate, 120])',
    '如果用户问“怎么改”，并且 context.fullGraph 已提供完整图谱，必须直接指出要修改的节点名称、节点类型、输入列、输出列、要新增还是修改哪一行，不要要求用户重复提供节点名。',
      '如果修改决策表，operation 中必须明确 type=updateDecisionTableCell 或 type=addDecisionTableRow。',
      '如果新增决策表，必须使用 addDecisionTableNode，并且必须同时提供 decisionInputs、decisionOutputs、decisionRows；其中 decisionRows 不能为空。',
      'addDecisionTableNode 正确示例：{"type":"addDecisionTableNode","nodeId":"n_perf_weight","nodeName":"绩效权重配置","decisionInputs":[{"key":"post","label":"岗位"},{"key":"group","label":"组别"}],"decisionOutputs":[{"key":"sales_weight","label":"销售额权重"},{"key":"gross_profit_weight","label":"毛利权重"}],"decisionRows":[{"conditions":{"post":"部门负责人","group":""},"fields":{"sales_weight":15,"gross_profit_weight":35}}]}',
      '如果需要给现有决策表补输入列或输出列定义，使用 updateDecisionTableSchema，并提供 decisionInputs / decisionOutputs；不要只在 content 里描述。',
    '修改现有决策表单元格时，operation 中必须明确 nodeId、nodeName、rowIndex、field、newValue；如果知道条件值，还要同时给出 rowMatch，例如 {"group":"省外一组","post":"三级机构负责人"}。',
    '如果是新增规则行，使用 addDecisionTableRow，并在 row 中提供完整字段值。',
    '如果修改 switch 节点，必须基于 context.fullGraph 中该 switch 的现有 statements 和 edges 返回完整新结构，不允许丢掉现有分支。',
    '如果新增 switch 分支，需要返回 type=updateSwitchNode 或 updateSwitchStatements，并提供完整 newStatements；如果新增连线，需要返回 addEdge，并给出 sourceId、targetId、sourceHandle；condition 可选。',
    '如果新增 switch 节点，使用 addSwitchNode，statements 里的每一项必须至少包含 id 和 condition，condition 必须是 GoRules 可执行表达式。',
    '如果修改表达式，operation 中必须明确 nodeId、nodeName、expressionKey、oldValue、newValue，newValue 必须是公式，不是解释文字。',
    '如果修改函数节点，operation 中必须明确 nodeId、nodeName、newValue，newValue 必须是完整函数源码。',
    '当返回 proposal 时，content 里必须明确说明修改位置：节点名、节点 id、目标行号、目标字段。',
    '错误示例：targetId="新节点id"、sourceId="绩效工资档位"、operation 缺 type、functionNode 缺 source、switch 连线缺 sourceHandle。这些都不允许输出。',
    config?.embeddedKnowledge?.trim() ? `以下是当前系统配置的附加知识，请严格遵守：\n${config.embeddedKnowledge.trim()}` : '',
  ].join('\n')

  return {
    model: context.graphName,
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: JSON.stringify(
          {
            instruction: prompt,
            context: {
              graphName: context.graphName,
              department: context.department,
              currentUserName: context.currentUserName,
              activeNode: context.activeNode,
              graphSummary: summarizeGraph(context.graph),
              activeNodeDetail: context.activeNode
                ? summarizeNodeContent((context.graph.nodes || []).find(node => node.id === context.activeNode?.id))
                : null,
              graphContextReady: !!context.graphContextReady,
              fullGraph: context.graphContextReady ? buildFullGraphContext(context.graph) : null,
              departments: context.departments?.slice(0, 20),
              staff: context.staff?.slice(0, 20),
              metrics: context.metrics?.slice(0, 20),
              targets: context.targets?.slice(0, 20),
              recentConversation: (context.chatHistory || []).slice(-12),
              taskMode: shouldRequireProposal ? 'proposal_required' : 'answer_only_allowed',
              outputContract: shouldRequireProposal
                ? '本次必须返回 {"content":"...","proposal":{"summary":"...","operations":[...]}}，不能只返回说明文字。'
                : '本次如果只是解释或命名规范，可以不返回 proposal。',
              mentionedNodes: (context.mentionedNodes || []).map(node => ({
                id: node.id,
                name: node.name,
                type: node.type,
                summary: node.summary,
                detail: node.detail,
              })),
                uploads: context.uploads?.map(file => buildUploadPayload(file)),
                pendingTask: context.pendingTask
                  ? {
                      taskId: context.pendingTask.taskId,
                      originalInstruction: context.pendingTask.originalInstruction,
                      confirmationValues: context.pendingTask.confirmationValues || {},
                    }
                  : null,
                confirmationValues: context.pendingTask?.confirmationValues || {},
              },
            },
          null,
          2,
        ),
      },
    ],
  }
}

async function requestMinimaxRaw(payload: any, config: MinimaxConfig) {
  const response = await fetch(config.baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      ...payload,
      model: config.model,
    }),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`模型请求失败：${response.status}${text ? ` ${text}` : ''}`)
  }

  const responseData = await response.json()
  return responseData?.choices?.[0]?.message?.content ?? responseData?.reply ?? responseData?.content ?? responseData
}

function buildProposalRepairPayload(prompt: string, context: AiRuleDataContext, previousContent: string, config?: MinimaxConfig) {
  const basePayload = buildMinimaxPayload(prompt, context, config)
  return {
    ...basePayload,
    messages: [
      ...basePayload.messages,
      {
        role: 'assistant',
        content: previousContent,
      },
      {
        role: 'user',
        content: [
          '上一条回复没有返回 proposal，无法应用修改。',
          '请不要重新解释，不要输出 Markdown，不要输出代码块。',
          '请只把上一条回复转换为严格 JSON，格式必须是：',
          '{"content":"...","proposal":{"summary":"...","operations":[...]}}',
          'operations 只能使用允许的类型：addExpressionNode、addFunctionNode、addDecisionTableNode、addSwitchNode、updateDecisionTableCell、updateDecisionTableSchema、addDecisionTableRow、renameNode、updateExpressionValue、updateFunctionSource、updateSwitchStatements、addEdge。',
          '如果上一条内容包含节点、决策表、表达式、switch、连线、权重、档位或公式，请全部转成 proposal.operations。',
          '决策表必须使用 decisionInputs、decisionOutputs、decisionRows，规则行使用 {conditions:{...}, fields:{...}}。',
          'switch 必须使用 statements，且每个 statement 包含 id 和 condition。',
        ].join('\n'),
      },
    ],
  }
}

function finalizeAssistantReply(
  reply: AiRuleAssistantReply,
  prompt: string,
  context: AiRuleDataContext,
  requestPayload: any,
  rawContent: any,
) {
  const normalizedReply = normalizeAssistantReply(reply, prompt, context)
  return {
    ...normalizedReply,
    debug: {
      ...normalizedReply.debug,
      requestInstruction: prompt,
      requestPayload: JSON.stringify(requestPayload, null, 2),
      rawModelResponse: stringifyAny(rawContent),
      normalizedProposal: normalizedReply.proposal ? JSON.stringify(normalizedReply.proposal, null, 2) : undefined,
    },
  }
}

function extractJsonBlock(text: string) {
  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fencedMatch?.[1]) return fencedMatch[1].trim()
  return text.trim()
}

function tryParseJsonCandidate(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function unwrapEscapedJsonText(text: string) {
  const raw = String(text || '').trim()
  if (!raw) return ''

  const candidates = [
    raw,
    raw.replace(/^\uFEFF/, ''),
    raw.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\t/g, '\t'),
    raw.replace(/\\"/g, '"').replace(/\\\\/g, '\\'),
  ]

  for (const candidate of candidates) {
    if (!candidate) continue
    const direct = tryParseJsonCandidate(candidate)
    if (typeof direct === 'string' && direct.trim()) return direct.trim()
  }

  const quotedJsonMatch = raw.match(/^"(.*)"$/s)
  if (quotedJsonMatch?.[1]) {
    return quotedJsonMatch[1]
      .replace(/\\"/g, '"')
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .trim()
  }

  return raw
}

function extractBalancedJsonCandidates(text: string) {
  const source = String(text || '')
  const results: string[] = []
  let depth = 0
  let start = -1
  let inString = false
  let quoteChar = ''
  let escaped = false

  for (let i = 0; i < source.length; i += 1) {
    const char = source[i]

    if (escaped) {
      escaped = false
      continue
    }

    if (inString) {
      if (char === '\\') {
        escaped = true
        continue
      }
      if (char === quoteChar) {
        inString = false
        quoteChar = ''
      }
      continue
    }

    if (char === '"' || char === "'") {
      inString = true
      quoteChar = char
      continue
    }

    if (char === '{') {
      if (depth === 0) start = i
      depth += 1
      continue
    }

    if (char === '}') {
      if (depth === 0) continue
      depth -= 1
      if (depth === 0 && start >= 0) {
        results.push(source.slice(start, i + 1))
        start = -1
      }
    }
  }

  return results
}

function extractEmbeddedJson(text: string) {
  const raw = String(text || '').trim()
  if (!raw) return null

  const attemptTexts = Array.from(
    new Set([
      raw,
      unwrapEscapedJsonText(raw),
      raw.replace(/^来源\s*[:：].*$/m, '').trim(),
      unwrapEscapedJsonText(raw.replace(/^来源\s*[:：].*$/m, '').trim()),
    ].filter(Boolean)),
  )

  for (const attemptText of attemptTexts) {
    const direct = tryParseJsonCandidate(attemptText)
    if (direct && typeof direct === 'object') return direct

    if (typeof direct === 'string') {
      const nested = extractEmbeddedJson(direct)
      if (nested) return nested
    }

    for (const candidate of extractBalancedJsonCandidates(attemptText)) {
      const parsedCandidate = tryParseJsonCandidate(candidate)
      if (parsedCandidate && typeof parsedCandidate === 'object') return parsedCandidate

      if (typeof parsedCandidate === 'string') {
        const nested = extractEmbeddedJson(parsedCandidate)
        if (nested) return nested
      }
    }
  }

  return null
}

function extractQuotedField(text: string, key: string) {
  const patterns = [
    new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`, 'is'),
    new RegExp(`'${key}'\\s*:\\s*'((?:\\\\.|[^'\\\\])*)'`, 'is'),
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match?.[1]) {
      return match[1]
        .replace(/\\"/g, '"')
        .replace(/\\'/g, "'")
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .trim()
    }
  }
  return ''
}

function extractNumberField(text: string, key: string) {
  const match = text.match(new RegExp(`"${key}"\\s*:\\s*(\\d+)`, 'i'))
  return match?.[1] ? Number(match[1]) : undefined
}

function countMatches(text: string, pattern: RegExp) {
  return (text.match(pattern) || []).length
}

function inferFunctionComplexity(source: string) {
  const text = String(source || '')
  const score =
    (/\bfor\b|\bwhile\b|\bmap\b|\breduce\b|\bfilter\b|\bforEach\b/.test(text) ? 3 : 0) +
    (/\bif\b/g.test(text) ? Math.min(countMatches(text, /\bif\b/g), 4) : 0) +
    (/\blet\b|\bconst\b/.test(text) ? Math.min(countMatches(text, /\blet\b|\bconst\b/g), 4) : 0) +
    (/\breturn\s*\{[\s\S]*?\}/.test(text) ? 2 : 0) +
    (text.length > 900 ? 3 : text.length > 450 ? 2 : 0) +
    (countMatches(text, /function\s+\w+\s*\(/g) > 1 ? 2 : 0)

  return {
    score,
    isComplex: score >= 6,
  }
}

function looksLikeSummaryNode(name?: string) {
  return /(汇总|输出|结果|summary|output|final)/i.test(String(name || ''))
}

function deriveNodeName(operation: any, fallbackSource?: string) {
  const explicitName = String(operation?.nodeName || operation?.name || '').trim()
  if (explicitName) return explicitName
  const sourceText = String(fallbackSource || operation?.source || operation?.code || operation?.functionBody || '').trim()
  const fnMatch = sourceText.match(/function\s+([A-Za-z0-9_\u4e00-\u9fa5$]+)\s*\(/)
  if (fnMatch?.[1]) return fnMatch[1]
  const expressionKey = String(operation?.outputField || operation?.expressionKey || operation?.key || '').trim()
  if (expressionKey) return expressionKey
  const nodeId = String(operation?.nodeId || '').trim()
  return nodeId || ''
}

function parseLooseExpressionLine(line: string) {
  const text = String(line || '').trim()
  if (!text) return null
  if (text.startsWith('//')) {
    return {
      key: 'comment',
      label: '说明',
      value: text,
    }
  }
  const match = text.match(/^([A-Za-z0-9_\u4e00-\u9fa5$]+)\s*[:=]\s*(.+)$/)
  if (match) {
    return {
      key: String(match[1]).trim(),
      label: undefined,
      value: String(match[2]).trim(),
    }
  }
  return {
    key: `expr_${Math.random().toString(36).slice(2, 8)}`,
    label: undefined,
    value: text,
  }
}

function normalizeSwitchStatement(item: any) {
  if (!item || typeof item !== 'object') return null
  const label = String(item.label || '').trim()
  const value = String(item.value || '').trim()
  const explicitCondition = String(item.condition || '').trim()
  const derivedCondition =
    explicitCondition ||
    (value
      ? value.startsWith('==') || value.startsWith('!=') || value.includes('岗位') || value.includes('group') || value.includes('post')
        ? value
        : `== ${value}`
      : label
        ? `== "${label}"`
        : '')
  if (!derivedCondition && !item.isDefault) return null
  return {
    id: String(item.id || makeId('stmt')).trim(),
    condition: derivedCondition,
    isDefault: !!item.isDefault,
    label: label || undefined,
    value: value || undefined,
  }
}

function looksLikeExecutableSwitchCondition(condition?: string) {
  const text = String(condition || '').trim()
  if (!text) return false
  if (/^(true|false)$/i.test(text)) return true
  if (/(==|!=|>=|<=|>|<)/.test(text) && /[A-Za-z_][A-Za-z0-9_.]*/.test(text)) return true
  if (/\bin\b/.test(text) && /[A-Za-z_][A-Za-z0-9_.]*/.test(text)) return true
  return false
}

function parseDecisionTableSource(rawSource: any, rawRemarks: any) {
  const source = String(rawSource || '').replace(/\r/g, '').trim()
  if (!source) {
    return {
      outputField: '',
      decisionRows: [] as Array<{ conditions?: Record<string, string>; fields?: Record<string, string> }>,
      decisionInputs: [] as Array<{ key: string; label?: string; kind?: 'input' | 'output' }>,
      decisionOutputs: [] as Array<{ key: string; label?: string; kind?: 'input' | 'output' }>,
    }
  }

  const parsedJsonSource = tryParseJsonCandidate(source)
  if (parsedJsonSource && typeof parsedJsonSource === 'object') {
    const decisionInputs = Array.from(
      new Map(
        [
          ...Object.entries(parsedJsonSource.inputVariables || {}).map(([key, value]) => [
            String(key).trim(),
            {
              key: String(key).trim(),
              label: String(value ?? '').trim() || undefined,
              kind: 'input' as const,
            },
          ]),
          ...((Array.isArray(parsedJsonSource.columns) ? parsedJsonSource.columns : [])
            .filter((item: any) => item?.type === 'input' && item?.input)
            .map((item: any) => [
              String(item.input).trim(),
              {
                key: String(item.input).trim(),
                label: String(item.label || '').trim() || undefined,
                kind: 'input' as const,
              },
            ])),
        ].filter(item => item[0]),
      ).values(),
    )
    const decisionOutputs = Array.from(
      new Map(
        [
          ...Object.entries(parsedJsonSource.outputVariables || {}).map(([key, value]) => [
            String(key).trim(),
            {
              key: String(key).trim(),
              label: String(value ?? '').trim() || undefined,
              kind: 'output' as const,
            },
          ]),
          ...((Array.isArray(parsedJsonSource.columns) ? parsedJsonSource.columns : [])
            .filter((item: any) => item?.type === 'output' && item?.output)
            .map((item: any) => [
              String(item.output).trim(),
              {
                key: String(item.output).trim(),
                label: String(item.label || '').trim() || undefined,
                kind: 'output' as const,
              },
            ])),
        ].filter(item => item[0]),
      ).values(),
    )
    const outputField = Array.from(
      new Set(
        [
          ...decisionOutputs.map(item => item.key),
        ].filter(Boolean),
      ),
    ).join(',')

    const decisionRows = (Array.isArray(parsedJsonSource.rows) ? parsedJsonSource.rows : []).map((row: any) => {
      const conditions: Record<string, string> = {}
      const fields: Record<string, string> = {}
      Object.entries(row?.conditions || {}).forEach(([key, value]) => {
        conditions[String(key).trim()] = String(value ?? '').trim()
      })
      Object.entries(row?.fields || {}).forEach(([key, value]) => {
        fields[String(key).trim()] = String(value ?? '').trim()
      })
      Object.entries(row?.formulas || {}).forEach(([key, value]) => {
        fields[String(key).trim()] = String(value ?? '').trim()
      })
      return { conditions, fields }
    }).filter(row => Object.keys(row.conditions || {}).length || Object.keys(row.fields || {}).length)

    return {
      outputField,
      decisionRows,
      decisionInputs,
      decisionOutputs,
    }
  }

  const lines = source
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
  if (lines.length < 2) {
    return {
      outputField: '',
      decisionRows: [] as Array<{ conditions?: Record<string, string>; fields?: Record<string, string> }>,
      decisionInputs: [] as Array<{ key: string; label?: string; kind?: 'input' | 'output' }>,
      decisionOutputs: [] as Array<{ key: string; label?: string; kind?: 'input' | 'output' }>,
    }
  }

  const headers = lines[0].split(';').map(item => item.trim()).filter(Boolean)
  const rows = lines.slice(1).map(line => line.split(';').map(item => item.trim()))
  const lastHeader = headers[headers.length - 1] || ''
  const looksLikeOutputTable =
    /base|rate|weight|score|commission|cap|salary|档位|工资|提成|比例|权重|评分|封顶/i.test(lastHeader)

  const decisionRows = rows.map(values => {
    const conditions: Record<string, string> = {}
    const fields: Record<string, string> = {}
    headers.forEach((header, index) => {
      const value = values[index] ?? ''
      if (!value) return
      if (looksLikeOutputTable && index === headers.length - 1) {
        fields[header] = value
      } else {
        conditions[header] = value
      }
    })
    return { conditions, fields }
  }).filter(row => Object.keys(row.conditions || {}).length || Object.keys(row.fields || {}).length)

  let outputField = ''
  if (looksLikeOutputTable) {
    outputField = lastHeader
  } else {
    const remarks = String(rawRemarks || '')
    const knownFieldMatches = Array.from(
      new Set(
        (remarks.match(/[A-Za-z_][A-Za-z0-9_]*/g) || []).filter(token =>
          /weight|cap|rate|score|base|commission|salary/i.test(token),
        ),
      ),
    )
    outputField = knownFieldMatches.join(',')
  }

  return {
    outputField,
    decisionRows,
    decisionInputs: headers
      .filter((header, index) => !(looksLikeOutputTable && index === headers.length - 1))
      .map(header => ({
        key: header,
        label: header,
        kind: 'input' as const,
      })),
    decisionOutputs: outputField
      ? outputField
          .split(',')
          .map(item => item.trim())
          .filter(Boolean)
          .map(field => ({
            key: field,
            label: field,
            kind: 'output' as const,
          }))
      : [],
  }
}

function normalizeDecisionTableSchemaItems(items: any[], kind: 'input' | 'output') {
  if (!Array.isArray(items)) return []
  return items
    .map((item: any) => {
      const key = String(item?.key || item?.name || item?.field || '').trim()
      if (!key) return null
      return {
        key,
        label: String(item?.label || item?.name || key).trim() || key,
        kind,
      }
    })
    .filter(Boolean) as Array<{ key: string; label?: string; kind?: 'input' | 'output' }>
}

function normalizeDecisionRowsFromRuleArray(
  rules: any[],
  decisionInputs: Array<{ key: string; label?: string; kind?: 'input' | 'output' }>,
  decisionOutputs: Array<{ key: string; label?: string; kind?: 'input' | 'output' }>,
) {
  if (!Array.isArray(rules)) return []
  return rules
    .map((row: any) => {
      const normalizedConditions: Record<string, string> = {}
      const normalizedFields: Record<string, string> = {}

      if (row?.conditions && !Array.isArray(row.conditions) && typeof row.conditions === 'object') {
        Object.entries(row.conditions).forEach(([key, value]) => {
          const fieldKey = String(key || '').trim()
          if (!fieldKey) return
          normalizedConditions[fieldKey] = String(value ?? '').trim()
        })
      }

      if (row?.fields && !Array.isArray(row.fields) && typeof row.fields === 'object') {
        Object.entries(row.fields).forEach(([key, value]) => {
          const fieldKey = String(key || '').trim()
          if (!fieldKey) return
          normalizedFields[fieldKey] = String(value ?? '').trim()
        })
      }

      if (row?.formulas && !Array.isArray(row.formulas) && typeof row.formulas === 'object') {
        Object.entries(row.formulas).forEach(([key, value]) => {
          const fieldKey = String(key || '').trim()
          if (!fieldKey) return
          normalizedFields[fieldKey] = String(value ?? '').trim()
        })
      }

      if (Array.isArray(row?.conditions)) {
        row.conditions.forEach((condition: any) => {
          const inputIndex = Number(condition?.inputIndex)
          const inputField = decisionInputs[inputIndex]?.key
          if (!inputField) return
          normalizedConditions[inputField] = String(condition?.value ?? '').trim()
        })
      }

      if (Array.isArray(row?.outputs)) {
        row.outputs.forEach((value: any, outputIndex: number) => {
          const outputField = decisionOutputs[outputIndex]?.key
          if (!outputField) return
          normalizedFields[outputField] = String(value ?? '').trim()
        })
      }

      return {
        conditions: normalizedConditions,
        fields: normalizedFields,
      }
    })
    .filter(row => Object.keys(row.conditions || {}).length || Object.keys(row.fields || {}).length)
}

function looksLikeJsonSchema(text: string) {
  const value = String(text || '').trim()
  return value.startsWith('{') && /"type"\s*:\s*"object"/.test(value) && /"properties"\s*:/.test(value)
}

function extractLooseProposal(text: string): AiRulePatchProposal | null {
  if (!/operations/i.test(text) || !/nodeId/i.test(text) || !/newValue/i.test(text)) {
    return null
  }
  if (/^{"content":/s.test(String(text || '').trim())) {
    return null
  }

  const summary = extractQuotedField(text, 'summary') || '应用 AI 规则修改'
  let type =
    extractQuotedField(text, 'type') ||
    (text.includes('updateExpressionValue') ? 'updateExpressionValue' : '')
  const nodeId = extractQuotedField(text, 'nodeId')
  const nodeName = extractQuotedField(text, 'nodeName')
  const expressionKey = extractQuotedField(text, 'expressionKey') || extractQuotedField(text, 'key')
  const field = extractQuotedField(text, 'field') || extractQuotedField(text, 'outputField')
  const oldValue = extractQuotedField(text, 'oldValue')
  const newValue = extractQuotedField(text, 'newValue')
  const rowIndex = extractNumberField(text, 'rowIndex')

  if (!type) {
    const formulaLike = /[?()[\]+\-/*<>=]/.test(newValue) || /\bmin\b|\bmax\b|\bif\b/i.test(newValue)
    if ((expressionKey || field) && rowIndex === undefined && formulaLike) {
      type = 'updateExpressionValue'
    }
  }

  if (!type || !nodeId || !newValue) return null
  if (type === 'updateExpressionValue' && !looksLikePureExpression(newValue)) return null

  return {
    summary,
    operations: [
      {
        type: type as any,
        nodeId,
        nodeName,
        expressionKey,
        field,
        oldValue,
        newValue,
        rowIndex,
      },
    ],
  }
}

function looksLikePureExpression(value: string) {
  const text = String(value || '').trim()
  if (!text) return false
  if (/[\u4e00-\u9fff]/.test(text)) return false
  if (/[`]/.test(text)) return false
  if (/"(?:content|proposal|summary|operations|nodeId|nodeName|expressionKey|oldValue|newValue)"\s*:/.test(text)) return false
  if (/(?:^|\n)\s*(?:节点|表达式键|旧公式|新公式)\s*:/.test(text)) return false
  if (/\boperations\s*:\s*\[/.test(text)) return false
  return looksLikeFormula(text)
}

function normalizeOperation(operation: any): any | null {
  if (!operation || typeof operation !== 'object') return null
  const explicitType = String(operation.type || '').trim()
  const normalizedNodeType = String(operation.nodeType || '').trim()
  const normalizedType =
    explicitType ||
    (normalizedNodeType === 'functionNode'
      ? 'addFunctionNode'
      : normalizedNodeType === 'expressionNode'
          ? 'addExpressionNode'
          : '')
    const normalizedFunctionSource = String(
      operation.newValue || operation.source || operation.code || operation.functionBody || '',
    ).trim()
  const nodeName = deriveNodeName(operation, normalizedFunctionSource)

  const normalizeExpressions = (rawExpressions: any, fallbackKey?: string, fallbackValue?: string) => {
        if (Array.isArray(rawExpressions) && rawExpressions.length > 0) {
          return rawExpressions
            .map((item: any) => {
              if (typeof item === 'string') {
                return parseLooseExpressionLine(item)
              }
              if (!item || (!item.key && !item.value)) return null
              return {
                key: String(item.key || fallbackKey || 'result').trim(),
                label: item.label ? String(item.label).trim() : undefined,
                value: String(item.value || fallbackValue || '').trim(),
              }
            })
            .filter(Boolean)
            .filter((item: any) => item.value)
        }
        if (fallbackValue) {
        return [
          {
            key: String(fallbackKey || 'result').trim(),
            label: undefined,
            value: String(fallbackValue).trim(),
          },
        ]
      }
    return []
  }

  if (normalizedType === 'addExpressionNode') {
    const expressionKey = String(operation.outputField || '').trim() || 'result'
    const expressionValue = String(operation.expression || '').trim()
    return {
      type: 'addExpressionNode',
      nodeId: normalizeNodeId(operation.nodeId, nodeName, 'expr'),
      nodeName,
      position: operation.position,
      dependencies: Array.isArray(operation.dependencies) ? operation.dependencies : [],
      description: operation.description,
      expressions: normalizeExpressions(operation.expressions, expressionKey, expressionValue),
    }
  }

  if (normalizedType === 'addFunctionNode') {
    const source = normalizedFunctionSource
    return {
      type: 'addFunctionNode',
      nodeId: normalizeNodeId(operation.nodeId, nodeName, 'fn'),
      nodeName,
      position: operation.position,
      dependencies: Array.isArray(operation.dependencies) ? operation.dependencies : [],
      description: operation.description,
      functionReason: String(operation.functionReason || operation.reason || '').trim(),
      source,
    }
  }

  if (normalizedType === 'addDecisionTableNode') {
    const parsedDecisionTable = parseDecisionTableSource(operation.source, operation.remarks)
    const explicitDecisionInputs =
      Array.isArray(operation.decisionInputs) && operation.decisionInputs.length
        ? normalizeDecisionTableSchemaItems(operation.decisionInputs, 'input')
        : parsedDecisionTable.decisionInputs
    const explicitDecisionOutputs =
      Array.isArray(operation.decisionOutputs) && operation.decisionOutputs.length
        ? normalizeDecisionTableSchemaItems(operation.decisionOutputs, 'output')
        : parsedDecisionTable.decisionOutputs
    const explicitDecisionRows =
      Array.isArray(operation.decisionRows) && operation.decisionRows.length
        ? operation.decisionRows
        : Array.isArray(operation.rules) && operation.rules.length
          ? normalizeDecisionRowsFromRuleArray(operation.rules, explicitDecisionInputs, explicitDecisionOutputs)
          : Array.isArray(operation.rows) && operation.rows.length
            ? operation.rows
            : parsedDecisionTable.decisionRows
    const outputFields = Array.from(
      new Set(
        [
          ...String(operation.outputField || parsedDecisionTable.outputField || '')
            .split(',')
            .map((item: string) => item.trim())
            .filter(Boolean),
          ...explicitDecisionOutputs.map(item => item.key).filter(Boolean),
        ],
      ),
    )
    return {
      type: 'addDecisionTableNode',
      nodeId: normalizeNodeId(operation.nodeId, nodeName, 'dt'),
      nodeName,
      position: operation.position,
      description: operation.description || operation.remarks,
      outputField: outputFields.join(','),
      decisionInputs: explicitDecisionInputs,
      decisionOutputs: explicitDecisionOutputs,
      decisionRows: explicitDecisionRows,
    }
  }

  if (normalizedType === 'addSwitchNode') {
    return {
      type: 'addSwitchNode',
      nodeId: normalizeNodeId(operation.nodeId, nodeName, 'sw'),
      nodeName,
      position: operation.position,
      description: operation.description,
      sourceId: String(operation.sourceId || '').trim() || undefined,
      sourceHandle: String(operation.sourceHandle || '').trim() || undefined,
      condition: String(operation.condition || '').trim() || undefined,
      newStatements: Array.isArray(operation.statements)
        ? operation.statements.map(normalizeSwitchStatement).filter(Boolean)
        : [],
    }
  }

  if (normalizedType === 'addNode') {
    return {
      type: 'addNode',
      nodeId: normalizeNodeId(operation.nodeId, nodeName),
      nodeName,
      nodeType: operation.nodeType,
      position: operation.position,
      description: operation.description,
    }
  }

  if (normalizedType === 'updateFunctionSource') {
        return {
          type: 'updateFunctionSource',
          nodeId: normalizeNodeId(operation.nodeId, nodeName, 'fn'),
          nodeName,
          oldValue: String(operation.oldValue || operation.source || operation.code || '').trim(),
          newValue: normalizedFunctionSource,
        }
      }

  if (
    operation.nodeId &&
    normalizedFunctionSource &&
    looksLikeJsonSchema(normalizedFunctionSource) &&
    (String(operation.nodeName || '').trim() === 'request' || /request/i.test(String(operation.nodeName || '').trim()))
  ) {
    return {
      type: 'updateInputSchema',
      nodeId: String(operation.nodeId).trim(),
      nodeName: nodeName || 'request',
      oldValue: String(operation.oldValue || '').trim(),
      newValue: normalizedFunctionSource,
    }
  }

  if (normalizedType === 'updateSwitchStatements' || normalizedType === 'updateSwitchNode') {
    return {
      type: 'updateSwitchStatements',
      nodeId: normalizeNodeId(operation.nodeId, nodeName, 'sw'),
      nodeName,
      newStatements: Array.isArray(operation.newStatements) ? operation.newStatements : [],
      targetEdgeStatements: Array.isArray(operation.targetEdgeStatements) ? operation.targetEdgeStatements : [],
    }
  }

  if (normalizedType === 'addEdge') {
    const sourceId = String(operation.sourceId || '').trim()
    const targetId = String(operation.targetId || '').trim()
    if (!sourceId || !targetId) return null
    return {
      type: 'addEdge',
      nodeId: sourceId,
      nodeName,
      sourceId,
      targetId,
      sourceHandle: operation.sourceHandle,
      condition: operation.condition,
    }
  }

  if (normalizedType === 'addDecisionTableRow') {
    const row =
      operation.row && typeof operation.row === 'object'
        ? Object.fromEntries(
            Object.entries(operation.row)
              .map(([key, value]) => [String(key).trim(), value === undefined || value === null ? '' : String(value)])
              .filter(([key]) => !!key),
          )
        : {}
    return {
      type: 'addDecisionTableRow',
      nodeId: String(operation.nodeId || '').trim(),
      nodeName,
      row,
    }
  }

  if (normalizedType === 'updateDecisionTableCell') {
    return {
      type: 'updateDecisionTableCell',
      nodeId: String(operation.nodeId || '').trim(),
      nodeName,
      rowIndex: operation.rowIndex,
      rowMatch:
        operation.rowMatch && typeof operation.rowMatch === 'object'
          ? Object.fromEntries(
              Object.entries(operation.rowMatch)
                .map(([key, value]) => [String(key).trim(), String(value ?? '').trim()])
                .filter(([key]) => !!key),
            )
          : undefined,
      field: String(operation.field || operation.outputField || operation.columnName || '').trim(),
      oldValue: operation.oldValue,
      newValue: operation.newValue,
    }
  }

  if (normalizedType === 'updateDecisionTableSchema') {
    return {
      type: 'updateDecisionTableSchema',
      nodeId: String(operation.nodeId || '').trim(),
      nodeName,
      decisionInputs: Array.isArray(operation.decisionInputs) ? operation.decisionInputs : [],
      decisionOutputs: Array.isArray(operation.decisionOutputs) ? operation.decisionOutputs : [],
      outputField: String(operation.outputField || '').trim(),
    }
  }

  if (normalizedType === 'generateMockInput') {
    const mockInput =
      (operation.mockInput && typeof operation.mockInput === 'object' ? operation.mockInput : null) ||
      (operation.mockData && typeof operation.mockData === 'object' ? operation.mockData : null) ||
      (operation.inputData && typeof operation.inputData === 'object' ? operation.inputData : null) ||
      (operation.testData && typeof operation.testData === 'object' ? operation.testData : null) ||
      (operation.inputJson && typeof operation.inputJson === 'object' ? operation.inputJson : null) ||
      (operation.jsonData && typeof operation.jsonData === 'object' ? operation.jsonData : null) ||
      {}
    return {
      type: 'generateMockInput',
      nodeId: String(operation.nodeId || '').trim(),
      nodeName,
      mockInput,
      scenario: String(operation.scenario || '').trim(),
    }
  }

  if (explicitType) {
    return operation
  }

  if (
    operation.nodeId &&
    operation.newValue !== undefined &&
    (operation.field || operation.outputField || operation.columnName) &&
    operation.rowIndex !== undefined
  ) {
    return {
      type: 'updateDecisionTableCell',
      nodeId: operation.nodeId,
      nodeName: operation.nodeName,
      rowIndex: operation.rowIndex,
      rowMatch:
        operation.rowMatch && typeof operation.rowMatch === 'object'
          ? operation.rowMatch
          : undefined,
      field: operation.field || operation.outputField || operation.columnName,
      oldValue: operation.oldValue,
      newValue: operation.newValue,
    }
  }

    if (
      operation.nodeId &&
      operation.newValue !== undefined &&
      (operation.expressionKey || operation.field || operation.key)
  ) {
    return {
      type: 'updateExpressionValue',
      nodeId: operation.nodeId,
      nodeName: operation.nodeName,
      expressionKey: operation.expressionKey || operation.key || operation.field,
      field: operation.field || operation.expressionKey || operation.key,
      oldValue: operation.oldValue,
        newValue: operation.newValue,
      }
    }

    if (
      operation.nodeId &&
      normalizedFunctionSource &&
      !operation.rowIndex &&
      !operation.field &&
      !operation.outputField &&
      !operation.columnName &&
      !operation.expressionKey &&
      !operation.key &&
      normalizedNodeType !== 'expressionNode'
    ) {
      return {
        type: 'updateFunctionSource',
        nodeId: normalizeNodeId(operation.nodeId, nodeName, 'fn'),
        nodeName,
        oldValue: String(operation.oldValue || '').trim(),
        newValue: normalizedFunctionSource,
      }
    }

  if (operation.updateDecisionTableCell) {
    const payload = operation.updateDecisionTableCell
    if (payload?.rowIndex === -1 && payload?.newValue && typeof payload.newValue === 'object') {
      return {
        type: 'addDecisionTableRow',
        nodeId: operation.nodeId,
        nodeName: operation.nodeName,
        row: payload.newValue,
      }
    }
    return {
      type: 'updateDecisionTableCell',
      nodeId: operation.nodeId,
      nodeName: operation.nodeName,
      rowIndex: payload?.rowIndex,
      rowMatch: Object.fromEntries(
        Object.entries(payload || {}).filter(([key, value]) =>
          !['rowIndex', 'columnName', 'field', 'oldValue', 'value', 'columnType', 'newValue'].includes(key) &&
          value !== undefined &&
          value !== null &&
          String(value) !== '',
        ),
      ) as Record<string, string>,
      field: payload?.field || payload?.columnName,
      oldValue: payload?.oldValue || payload?.value,
      newValue: payload?.newValue,
    }
  }

  if (operation.updateExpressionValue) {
    const payload = operation.updateExpressionValue
    return {
      type: 'updateExpressionValue',
      nodeId: operation.nodeId,
      nodeName: operation.nodeName,
      expressionKey: payload?.expressionKey || payload?.key,
      field: payload?.field,
      oldValue: payload?.oldValue,
      newValue: payload?.newValue,
    }
  }

  if (operation.renameNode) {
    const payload = operation.renameNode
    return {
      type: 'renameNode',
      nodeId: operation.nodeId,
      nodeName: operation.nodeName,
      oldName: payload?.oldName,
      newName: payload?.newName,
    }
  }

  return null
}

function normalizeProposalShape(proposal: any): AiRulePatchProposal | null {
  if (!proposal || typeof proposal !== 'object') return null
  const operations = Array.isArray(proposal.operations)
    ? proposal.operations
        .map(normalizeOperation)
        .filter(Boolean)
          .filter((operation: any) => {
            if (operation.type === 'addDecisionTableRow') {
              const row = operation.row || {}
              return Object.keys(row).length > 0 && Object.values(row).some(value => String(value ?? '').trim() !== '')
            }
              if (operation.type === 'generateMockInput') {
                return operation.mockInput && typeof operation.mockInput === 'object' && Object.keys(operation.mockInput).length > 0
              }
              if (operation.type === 'addExpressionNode') {
                return !!operation.nodeId && !!operation.nodeName && Array.isArray(operation.expressions) && operation.expressions.length > 0
              }
              if (operation.type === 'addDecisionTableNode') {
                return !!operation.nodeId && !!operation.nodeName && Array.isArray(operation.decisionRows) && operation.decisionRows.length > 0
              }
              if (operation.type === 'addSwitchNode') {
                return (
                  !!operation.nodeId &&
                  !!operation.nodeName &&
                  Array.isArray(operation.newStatements) &&
                  operation.newStatements.length > 0 &&
                  operation.newStatements.every((statement: any) => statement.isDefault || looksLikeExecutableSwitchCondition(statement.condition))
                )
              }
              if (operation.type === 'addFunctionNode') {
                const source = String(operation.source || '').trim()
                if (!operation.nodeId || !operation.nodeName || !source) return false
                const { isComplex } = inferFunctionComplexity(source)
                const functionReason = String(operation.functionReason || '').trim()
                if (!functionReason) return false
                return isComplex
              }
              if (operation.type === 'updateFunctionSource') {
                return !!operation.nodeId && String(operation.newValue || '').trim().length > 0
              }
              if (operation.type === 'updateExpressionValue') {
                return (
                  !!operation.nodeId &&
                  !!String(operation.expressionKey || operation.field || '').trim() &&
                  looksLikePureExpression(String(operation.newValue || ''))
                )
              }
              if (operation.type === 'updateDecisionTableSchema') {
                return (
                  !!operation.nodeId &&
                  (
                    (Array.isArray(operation.decisionInputs) && operation.decisionInputs.length > 0) ||
                    (Array.isArray(operation.decisionOutputs) && operation.decisionOutputs.length > 0) ||
                    !!String(operation.outputField || '').trim()
                  )
                )
              }
              if (operation.type === 'updateInputSchema') {
                return !!operation.nodeId && looksLikeJsonSchema(String(operation.newValue || '').trim())
              }
            if (operation.type === 'addEdge') {
              return !!operation.sourceId && !!operation.targetId
            }
            if (operation.type === 'updateSwitchStatements') {
              return (
                Array.isArray(operation.newStatements) &&
                operation.newStatements.length > 0 &&
                operation.newStatements.every((statement: any) => statement.isDefault || looksLikeExecutableSwitchCondition(statement.condition))
              )
            }
            return true
          })
    : []
  if (!operations.length) return null
  return {
    summary: String(proposal.summary || '应用 AI 规则修改').trim(),
    operations,
  }
}

function pruneProposalAgainstGraph(
  proposal: AiRulePatchProposal | null,
  context: AiRuleDataContext,
): AiRulePatchProposal | null {
  if (!proposal?.operations?.length) return proposal
  const existingNodeIds = new Set((context.graph.nodes || []).map(node => String(node.id)))
  const createdNodeIds = new Set(
    proposal.operations
      .filter(operation => operation.type === 'addExpressionNode' || operation.type === 'addFunctionNode' || operation.type === 'addDecisionTableNode' || operation.type === 'addSwitchNode')
      .map(operation => String(operation.nodeId || '').trim())
      .filter(Boolean),
  )
  const nodeNames = new Set((context.graph.nodes || []).map(node => String(node.name || '').trim()).filter(Boolean))
  const createdNames = new Set(
    proposal.operations
      .filter(operation => operation.type === 'addExpressionNode' || operation.type === 'addFunctionNode' || operation.type === 'addDecisionTableNode' || operation.type === 'addSwitchNode')
      .map(operation => String(operation.nodeName || '').trim())
      .filter(Boolean),
  )
  const canResolveNodeRef = (value?: string) => {
    const candidate = String(value || '').trim()
    if (!candidate) return false
    return existingNodeIds.has(candidate) || createdNodeIds.has(candidate) || nodeNames.has(candidate) || createdNames.has(candidate)
  }
  const operations = proposal.operations.filter(operation => {
    if (operation.type !== 'addEdge') return true
    return canResolveNodeRef(operation.sourceId) && canResolveNodeRef(operation.targetId)
  })
  if (!operations.length) return null
  return {
    ...proposal,
    operations,
  }
}

function normalizeConfirmationCard(confirmation: any): AiRuleConfirmationCard | null {
  if (!confirmation || typeof confirmation !== 'object') return null
  const fields = Array.isArray(confirmation.fields)
    ? confirmation.fields
        .map((field: any) => {
          const key = String(field?.key || '').trim()
          const label = String(field?.label || '').trim()
          const inputType = field?.inputType === 'number' ? 'number' : 'text'
          if (!key || !label) return null
          return {
            key,
            label,
            inputType,
            required: field?.required !== false,
            placeholder: field?.placeholder ? String(field.placeholder) : undefined,
            value: field?.value ? String(field.value) : undefined,
          }
        })
        .filter(Boolean)
    : []
  if (!fields.length) return null
  return {
    title: String(confirmation.title || '请确认以下信息').trim(),
    description: confirmation.description ? String(confirmation.description).trim() : undefined,
    submitLabel: confirmation.submitLabel ? String(confirmation.submitLabel).trim() : '确认并继续',
    fields: fields as AiRuleConfirmationCard['fields'],
  }
}

function buildHeuristicConfirmationCard(content: string): AiRuleConfirmationCard | null {
  const text = sanitizePlainText(content)
  if (!/请确认|需要确认|确认以下/.test(text)) return null
  return null
}

function parseAssistantJson(raw: any): AiRuleAssistantReply | null {
    const rawText = stringifyAny(raw)
    const directObject =
      raw && typeof raw === 'object' && !Array.isArray(raw) && (raw.content !== undefined || raw.proposal || raw.confirmation)
        ? raw
        : null
    const cleaned = sanitizePlainText(extractJsonBlock(rawText))
    const parsed = directObject || extractEmbeddedJson(cleaned)
  if (!parsed) {
      const looseProposal = extractLooseProposal(cleaned)
      if (!looseProposal) return null
        return {
          source: 'minimax',
          content: sanitizePlainText(extractQuotedField(cleaned, 'content') || looseProposal.summary),
          proposal: looseProposal,
          confirmation: null,
          pendingTask: null,
          candidates: undefined,
          debug: {
            rawModelResponse: rawText,
            normalizedProposal: JSON.stringify(looseProposal, null, 2),
          },
    }
  }

  const normalizedProposal = normalizeProposalShape(parsed?.proposal) || parsed?.proposal || null
  const explicitConfirmation = normalizeConfirmationCard(parsed?.confirmation)
  const normalizedConfirmation = normalizedProposal
    ? null
    : explicitConfirmation
  const content = sanitizePlainText(stringifyAny(parsed?.content || normalizedProposal?.summary || ''))
  const pendingTask: AiRulePendingTask | null = normalizedConfirmation
    ? {
        taskId: String(parsed?.pendingTask?.taskId || `task_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
        originalInstruction: String(parsed?.pendingTask?.originalInstruction || parsed?.instruction || '').trim(),
        confirmation: normalizedConfirmation,
        confirmationValues:
          parsed?.pendingTask?.confirmationValues && typeof parsed.pendingTask.confirmationValues === 'object'
            ? parsed.pendingTask.confirmationValues
            : {},
      }
    : null
  return {
    source: 'minimax',
    content,
    proposal: normalizedProposal,
    confirmation: normalizedConfirmation,
    pendingTask,
    candidates: Array.isArray(parsed?.candidates) ? parsed.candidates : undefined,
    debug: {
      rawModelResponse: rawText,
      normalizedProposal: normalizedProposal ? JSON.stringify(normalizedProposal, null, 2) : undefined,
    },
  }
}

function extractExpressionReplacement(text: string) {
  const raw = String(text || '').replace(/\r/g, ' ')
  const quote = "[“\"'`]"
  const patterns = [
    new RegExp(`修改为\\s*${quote}?([\\s\\S]+?)${quote}?(?:，|。|；|$)`),
    new RegExp(`改为\\s*${quote}?([\\s\\S]+?)${quote}?(?:，|。|；|$)`),
    new RegExp(`修改成\\s*${quote}?([\\s\\S]+?)${quote}?(?:，|。|；|$)`),
    new RegExp(`改成\\s*${quote}?([\\s\\S]+?)${quote}?(?:，|。|；|$)`),
  ]
  for (const pattern of patterns) {
    const match = raw.match(pattern)
    if (match?.[1]) return match[1].trim()
  }
  return null
}

function extractExpressionTarget(prompt: string, context: AiRuleDataContext) {
  const targetNode =
    (context.mentionedNodes || []).find(node => node.type === 'expressionNode') ||
    (context.activeNode?.type === 'expressionNode' ? context.activeNode : null)
  if (!targetNode) return null

  const graphNode = (context.graph.nodes || []).find(node => node.id === targetNode.id)
  const expressions = graphNode?.content?.expressions || []
  if (!expressions.length) return null

  const normalizedPrompt = normalizeText(prompt)
  const targetExpression =
    expressions
      .map((item: any, index: number) => {
        const keyText = String(item?.key || '')
        const valueText = String(item?.value || '')
        const normalizedKey = normalizeText(keyText)
        const normalizedValue = normalizeText(valueText)
        let score = 0

        if (normalizedKey && normalizedPrompt.includes(normalizedKey)) score += 12
        if (normalizedValue && normalizedPrompt.includes(normalizedValue)) score += 10

        if (/(封顶|上限|限制| capped |cap)/i.test(prompt)) {
          if (/min|max/i.test(valueText)) score += 8
          if (/(capped|cap|limit|上限|封顶)/i.test(keyText)) score += 10
        }

        if (/(达成率|完成率|rate)/i.test(prompt)) {
          if (/(rate|完成率|达成率)/i.test(keyText)) score += 6
        }

        if (/(目标|goal)/i.test(prompt) && /(goal|目标)/i.test(keyText)) score += 3
        if (/(金额|销量|销售额|amount|sale)/i.test(prompt) && /(amount|sale|销量|销售额)/i.test(keyText)) score += 3

        if (index === expressions.length - 1) score += 1

        return { item, score }
      })
      .sort((a, b) => b.score - a.score)[0]?.item || expressions[0]

  return {
    node: targetNode,
    graphNode,
    expression: targetExpression,
  }
}

function looksLikeFormula(value: string) {
  const text = String(value || '').trim()
  if (!text) return false
  if (/[?()[\]+\-/*<>=]/.test(text)) return true
  if (/[a-zA-Z_][a-zA-Z0-9_]*/.test(text) && /\d/.test(text)) return true
  if (/\bmin\b|\bmax\b|\bif\b/.test(text)) return true
  return false
}

function rewriteExpressionFromPrompt(currentExpression: string, prompt: string) {
  const normalizedPrompt = normalizeText(prompt)
  const current = String(currentExpression || '').trim()
  if (!current) return null

  const removeCapIntent =
    normalizedPrompt.includes(normalizeText('取消封顶')) ||
    normalizedPrompt.includes(normalizeText('封顶取消')) ||
    normalizedPrompt.includes(normalizeText('去掉封顶')) ||
    normalizedPrompt.includes(normalizeText('移除封顶')) ||
    normalizedPrompt.includes(normalizeText('取消上限')) ||
    normalizedPrompt.includes(normalizeText('去掉上限')) ||
    normalizedPrompt.includes(normalizeText('移除上限'))

  const uniformLimitMatch = prompt.match(/(?:全岗位|所有岗位|统一).*?(?:改为|改成|设为|设置为)\s*([0-9.]+)/)
  const cancelSupervisorLimit =
    normalizedPrompt.includes(normalizeText('取消对主管岗位的1的限制')) ||
    (normalizedPrompt.includes(normalizeText('取消主管')) && normalizedPrompt.includes(normalizeText('限制')))

  if (uniformLimitMatch && cancelSupervisorLimit) {
    const limit = uniformLimitMatch[1]
    const branchPattern = /post\s*==\s*["“”]?主管["“”]?\s*\?\s*[^:]+:\s*([0-9.]+)/g
    const collapsed = current.replace(branchPattern, limit)
    if (collapsed !== current) {
      return collapsed
    }
  }

  if (removeCapIntent) {
    const minArrayPattern = /min\(\[\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\]\)/i
    const minArgsPattern = /min\(\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\)/i
    const maxArrayPattern = /max\(\[\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\]\)/i
    const maxArgsPattern = /max\(\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\)/i

    const patterns = [minArrayPattern, minArgsPattern, maxArrayPattern, maxArgsPattern]
    for (const pattern of patterns) {
      const match = current.match(pattern)
      if (match?.[1]) {
        return match[1].trim()
      }
    }
  }

  const uniformCapMatch = prompt.match(/(?:封顶|上限).{0,8}?(?:改为|改成|设为|设置为|统一为)\s*([0-9.]+)/)
  if (uniformCapMatch) {
    const limit = uniformCapMatch[1]
    const replaced =
      current
        .replace(/min\(\[\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\]\)/gi, `min([$1, ${limit}])`)
        .replace(/min\(\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\)/gi, `min($1, ${limit})`)
        .replace(/max\(\[\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\]\)/gi, `max([$1, ${limit}])`)
        .replace(/max\(\s*([\s\S]+?)\s*,\s*[0-9.]+\s*\)/gi, `max($1, ${limit})`)
    if (replaced !== current) {
      return replaced
    }
  }

  return null
}

function buildExpressionProposal(
  summary: string,
  newExpression: string,
  context: AiRuleDataContext,
  prompt: string,
): AiRulePatchProposal | null {
  const target = extractExpressionTarget(prompt, context)
  if (!target) return null

  const currentExpression = String(target.expression.value || '')
  const finalExpression =
    looksLikeFormula(newExpression)
      ? newExpression
      : rewriteExpressionFromPrompt(currentExpression, prompt) || currentExpression

  return {
    summary,
    operations: [
      {
        type: 'updateExpressionValue',
        nodeId: target.node.id,
        nodeName: target.node.name,
        expressionKey: target.expression.key,
        field: target.expression.key,
        oldValue: currentExpression,
        newValue: finalExpression,
      },
    ],
  }
}

function normalizeExpressionProposal(
  proposal: AiRulePatchProposal | null | undefined,
  context: AiRuleDataContext,
  prompt: string,
) {
  if (!proposal?.operations?.length) return proposal

  const hasExplicitExpressionUpdates = proposal.operations.some(operation => {
    return (
      operation.type === 'updateExpressionValue' &&
      !!String(operation.nodeId || '').trim() &&
      !!String(operation.expressionKey || operation.field || '').trim() &&
      operation.newValue !== undefined
    )
  })
  if (hasExplicitExpressionUpdates) return proposal

  const target = extractExpressionTarget(prompt, context)
  if (!target) return proposal

  const normalizedOperations = proposal.operations.map(operation => {
    const sameNode =
      !operation.nodeId ||
      operation.nodeId === target.node.id ||
      operation.nodeName === target.node.name

    if (!sameNode) return operation

    const rawValue = String(operation.newValue || '').trim()
    const finalExpression =
      looksLikeFormula(rawValue)
        ? rawValue
        : rewriteExpressionFromPrompt(String(target.expression.value || ''), prompt) ||
          extractExpressionReplacement(prompt) ||
          rawValue

    if (!finalExpression) return operation

    return {
      ...operation,
      type: 'updateExpressionValue' as const,
      nodeId: target.node.id,
      nodeName: target.node.name,
      expressionKey: operation.expressionKey || operation.field || target.expression.key,
      field: operation.field || operation.expressionKey || target.expression.key,
      oldValue: operation.oldValue || String(target.expression.value || ''),
      newValue: finalExpression,
    }
  })

  return {
    ...proposal,
    operations: normalizedOperations,
  }
}

function normalizeDecisionHeaderKey(header: string) {
  const raw = String(header || '').replace(/`/g, '').trim()
  const lower = raw.toLowerCase()
  const knownMap: Record<string, string> = {
    岗位: 'post',
    职位: 'post',
    post: 'post',
    position: 'post',
    组别: 'group',
    小组: 'group',
    group: 'group',
    部门: 'department',
    department: 'department',
    销售额权重: 'sales_weight',
    销售权重: 'sales_weight',
    sales_weight: 'sales_weight',
    毛利权重: 'gross_profit_weight',
    gross_profit_weight: 'gross_profit_weight',
    ab品权重: 'ab_product_weight',
    ab品销售权重: 'ab_product_weight',
    ab_product_weight: 'ab_product_weight',
    x品权重: 'x_product_weight',
    x新品权重: 'x_product_weight',
    新工业x品权重: 'x_product_weight',
    x_product_weight: 'x_product_weight',
    组织管理权重: 'org_management_weight',
    org_management_weight: 'org_management_weight',
    上级评分权重: 'supervisor_weight',
    上级主管评分权重: 'supervisor_weight',
    supervisor_weight: 'supervisor_weight',
    责任利润率: 'resp_profit_rate',
    resp_profit_rate: 'resp_profit_rate',
    封顶值: 'cap',
    评分封顶值: 'cap',
    cap: 'cap',
    提成比例: 'commission_rate',
    commission_rate: 'commission_rate',
    绩效基础工资: 'performance_base',
    performance_base: 'performance_base',
  }
  return knownMap[lower] || knownMap[raw] || lower.replace(/[^a-z0-9_\u4e00-\u9fa5]+/g, '_').replace(/^_+|_+$/g, '')
}

function normalizeDecisionCellValue(value: string) {
  const raw = String(value || '').trim()
  if (!raw || raw === '-' || raw === '空' || raw === '无') return ''
  const percentMatch = raw.match(/^(-?\d+(?:\.\d+)?)%$/)
  if (percentMatch) return percentMatch[1]
  return raw
}

function inferDecisionTableNodeProposal(text: string): AiRulePatchProposal | null {
  const raw = sanitizePlainText(text)
  if (!/决策表|decisionTable/i.test(raw)) return null
  const tableLines = raw
    .split('\n')
    .map(line => line.trim())
    .filter(line => /^\|.*\|$/.test(line))
  if (tableLines.length < 3) return null

  const headerLine = tableLines[0]
  const separatorIndex = tableLines.findIndex(line => /^\|\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line))
  const dataLines = tableLines.slice(separatorIndex >= 0 ? separatorIndex + 1 : 2)
  const headers = headerLine
    .split('|')
    .map(item => item.trim())
    .filter(Boolean)
  if (headers.length < 2 || !dataLines.length) return null

  const normalizedHeaders = headers.map(header => ({
    key: normalizeDecisionHeaderKey(header),
    label: header,
  }))
  const inputKeySet = new Set(['post', 'group', 'department', 'position'])
  const decisionInputs = normalizedHeaders
    .filter(item => inputKeySet.has(item.key) || /岗位|组别|部门|条件/.test(item.label))
    .map(item => ({ key: item.key === 'position' ? 'post' : item.key, label: item.label, kind: 'input' as const }))
  const inputKeys = new Set(decisionInputs.map(item => item.key))
  const decisionOutputs = normalizedHeaders
    .filter(item => !inputKeys.has(item.key))
    .map(item => ({ key: item.key, label: item.label, kind: 'output' as const }))
  if (!decisionInputs.length || !decisionOutputs.length) return null

  const decisionRows = dataLines
    .map(line => line.split('|').map(item => item.trim()).filter((_, index, arr) => !(index === 0 && arr[index] === '') && !(index === arr.length - 1 && arr[index] === '')))
    .map(values => {
      const conditions: Record<string, string> = {}
      const fields: Record<string, string> = {}
      normalizedHeaders.forEach((header, index) => {
        const value = normalizeDecisionCellValue(values[index] || '')
        if (inputKeys.has(header.key)) {
          conditions[header.key] = value
        } else {
          fields[header.key] = value
        }
      })
      return { conditions, fields }
    })
    .filter(row => Object.values(row.conditions).some(value => String(value).trim()) || Object.values(row.fields).some(value => String(value).trim()))
  if (!decisionRows.length) return null

  const nodeName =
    raw.match(/nodeName[:：]\s*([^\n]+)/i)?.[1]?.trim() ||
    raw.match(/决策表[：:「“"]\s*([^」”"\n]+)/)?.[1]?.trim() ||
    'AI生成决策表'
  return {
    summary: `创建决策表：${nodeName}`,
    operations: [
      {
        type: 'addDecisionTableNode',
        nodeId: normalizeNodeId('', nodeName, 'dt'),
        nodeName,
        outputField: decisionOutputs.map(item => item.key).join(','),
        decisionInputs,
        decisionOutputs,
        decisionRows,
      },
    ],
  }
}

function normalizeAssistantReply(reply: AiRuleAssistantReply, prompt: string, context: AiRuleDataContext): AiRuleAssistantReply {
  const target = extractExpressionTarget(prompt, context)

  if (reply.proposal?.operations?.length) {
      const normalizedProposal = pruneProposalAgainstGraph(
        normalizeDecisionProposal(
        normalizeGoRulesProposalSyntax(normalizeExpressionProposal(reply.proposal, context, prompt), context),
        context,
        prompt,
        ),
        context,
      )
      reply = {
        ...reply,
        proposal: normalizedProposal,
      }

    if (!target) return reply

    const hasValidExpressionOperation = reply.proposal?.operations?.some(operation => {
      if (operation.type !== 'updateExpressionValue') return false
      if (operation.nodeId !== target.node.id) return false
      if (!operation.expressionKey && !operation.field) return true
      return operation.expressionKey === target.expression.key || operation.field === target.expression.key
    })

    if (hasValidExpressionOperation) return reply

    const hasValidDecisionOperation = reply.proposal?.operations?.some(operation => {
      return (
        operation.type === 'updateDecisionTableCell' &&
        !!operation.nodeId &&
        operation.rowIndex !== undefined &&
        !!operation.field &&
        operation.newValue !== undefined
      )
    })

    if (!target) return reply

    const replacement = extractExpressionReplacement(reply.content) || extractExpressionReplacement(prompt)
    if (!replacement) return reply

    return {
      ...reply,
      proposal: buildExpressionProposal(reply.proposal.summary || reply.content, replacement, context, prompt),
    }
  }

  const inferredSwitchFrameworkProposal = inferSwitchFrameworkProposal(reply.content, context)
  if (inferredSwitchFrameworkProposal) {
    return {
      ...reply,
      proposal: inferredSwitchFrameworkProposal,
      confirmation: null,
    }
  }

  const inferredDecisionSchemaProposal = inferDecisionTableSchemaProposal(reply.content, context)
  if (inferredDecisionSchemaProposal) {
    return {
      ...reply,
      proposal: inferredDecisionSchemaProposal,
      confirmation: null,
    }
  }

  const inferredDecisionTableProposal = inferDecisionTableNodeProposal(reply.content)
  if (inferredDecisionTableProposal) {
    return {
      ...reply,
      proposal: inferredDecisionTableProposal,
      confirmation: null,
    }
  }

  if (!target) return reply

  const newExpression = extractExpressionReplacement(reply.content) || extractExpressionReplacement(prompt)
  if (!newExpression) return reply

  return {
    ...reply,
    proposal: buildExpressionProposal(reply.proposal?.summary || reply.content || `修改 ${target.node.name} 表达式`, newExpression, context, prompt),
  }
}

function resolveDecisionRowIndex(node: any, operation: any) {
  const rules = node.content?.rules || []
  if (operation.rowIndex !== undefined && rules[operation.rowIndex]) {
    return operation.rowIndex
  }

  const inputs = node.content?.inputs || []
  const rowMatchEntries = Object.entries(operation.rowMatch || {}).filter(([, value]) => value !== undefined && value !== null && String(value) !== '')
  if (rowMatchEntries.length) {
    const matchedIndex = rules.findIndex((row: any) => {
      return rowMatchEntries.every(([key, value]) => {
        const input = inputs.find((item: any) => item.field === key || item.name === key || item.id === key)
        const candidateFields = [input?.id, input?.field, input?.name, key].filter(Boolean)
        return candidateFields.some(field => String(row?.[field] ?? '').trim() === String(value).trim())
      })
    })
    if (matchedIndex >= 0) return matchedIndex
  }

  return -1
}

function looksLikeDecisionInputField(field: string) {
  const key = String(field || '').trim().toLowerCase()
  if (!key) return false
  return /(^|_)(post|position|group|department|dept|role|岗位|组别|部门|条件)($|_)/i.test(key)
}

function addDecisionColumnAliases(map: Map<string, any>, item: any) {
  ;[item?.id, item?.field, item?.name, item?.key]
    .map(value => String(value || '').trim())
    .filter(Boolean)
    .forEach(value => map.set(value, item))
}

function buildDecisionColumnLookup(columns: any[]) {
  const lookup = new Map<string, string>()
  columns.forEach(item => {
    ;[item?.id, item?.field, item?.name, item?.key]
      .map(value => String(value || '').trim())
      .filter(Boolean)
      .forEach(value => lookup.set(value, String(item.id || item.field || item.name || value)))
  })
  return lookup
}

function assignDecisionRuleValue(rule: Record<string, any>, key: string, value: any, lookup: Map<string, string>) {
  const normalizedKey = String(key || '').trim()
  if (!normalizedKey) return
  const targetKey = lookup.get(normalizedKey) || normalizedKey
  rule[targetKey] = value
}

function toDecisionRuleCellValue(value: any) {
  if (value === undefined || value === null) return ''
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  const raw = String(value).trim()
  if (!raw) return ''
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return raw
  if (/^(true|false|null)$/i.test(raw)) return raw.toLowerCase()
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) return raw
  return JSON.stringify(raw)
}

function buildDecisionRuleFromParts(row: any, inputs: any[], outputs: any[]) {
  const inputLookup = buildDecisionColumnLookup(inputs)
  const outputLookup = buildDecisionColumnLookup(outputs)
  const rule: Record<string, any> = { _id: makeId('rule') }
  Object.entries(row?.conditions || {}).forEach(([key, value]) => {
    assignDecisionRuleValue(rule, key, toDecisionRuleCellValue(value), inputLookup)
  })
  Object.entries(row?.fields || {}).forEach(([key, value]) => {
    assignDecisionRuleValue(rule, key, toDecisionRuleCellValue(value), outputLookup)
  })
  return rule
}

function buildDecisionRuleFromFlatRow(row: any, inputs: any[], outputs: any[]) {
  const columnLookup = buildDecisionColumnLookup([...inputs, ...outputs])
  const rule: Record<string, any> = { _id: makeId('rule') }
  Object.entries(row || {}).forEach(([key, value]) => {
    if (key === '_id') return
    assignDecisionRuleValue(rule, key, toDecisionRuleCellValue(value), columnLookup)
  })
  return rule
}

function buildDecisionColumnsFromItems(items: any[], prefix: 'input' | 'output', existingColumns: any[] = []) {
  const existingLookup = new Map<string, any>()
  existingColumns.forEach(item => addDecisionColumnAliases(existingLookup, item))
  return items.map(item => {
    const key = String(item?.key || item?.field || item?.name || '').trim()
    const label = String(item?.label || item?.name || key).trim()
    const existing = existingLookup.get(key) || existingLookup.get(label)
    return {
      id: existing?.id || makeId(prefix),
      field: key,
      name: label || key,
    }
  })
}

function remapDecisionRulesToColumns(rules: any[], previousColumns: any[], nextColumns: any[]) {
  const previousLookup = new Map<string, any>()
  previousColumns.forEach(item => addDecisionColumnAliases(previousLookup, item))
  const nextLookup = buildDecisionColumnLookup(nextColumns)
  return rules.map(row => {
    const nextRow: Record<string, any> = { _id: row?._id || makeId('rule') }
    Object.entries(row || {}).forEach(([key, value]) => {
      if (key === '_id') return
      const previousColumn = previousLookup.get(String(key).trim())
      const targetField = previousColumn?.field || previousColumn?.name || key
      const targetKey = nextLookup.get(String(targetField).trim()) || nextLookup.get(String(key).trim()) || key
      nextRow[targetKey] = value
    })
    return nextRow
  })
}

function ensureDecisionTableSchema(content: any) {
  const rules = Array.isArray(content?.rules) ? content.rules : []
  const currentInputs = Array.isArray(content?.inputs) ? content.inputs : []
  const currentOutputs = Array.isArray(content?.outputs) ? content.outputs : []
  const inputMap = new Map<string, any>()
  const outputMap = new Map<string, any>()
  currentInputs.forEach((item: any) => addDecisionColumnAliases(inputMap, item))
  currentOutputs.forEach((item: any) => addDecisionColumnAliases(outputMap, item))
  const ruleKeys = Array.from(
    new Set(
      rules.flatMap((row: any) =>
        Object.keys(row || {}).filter((key: string) => key && key !== '_id'),
      ),
    ),
  )

  ruleKeys.forEach(field => {
    if (inputMap.has(field) || outputMap.has(field)) return
    if (looksLikeDecisionInputField(field)) {
      inputMap.set(field, {
        id: makeId('input'),
        field,
        name: field,
      })
    } else {
      outputMap.set(field, {
        id: makeId('output'),
        field,
        name: field,
      })
    }
  })

  const uniqueById = (items: any[]) => {
    const seen = new Set<string>()
    return items.filter(item => {
      const id = String(item?.id || item?.field || item?.name || '').trim()
      if (!id || seen.has(id)) return false
      seen.add(id)
      return true
    })
  }

  return {
    ...content,
    inputs: uniqueById(Array.from(inputMap.values())),
    outputs: uniqueById(Array.from(outputMap.values())),
    rules,
  }
}

export async function askRuleAssistant(prompt: string, context: AiRuleDataContext, config: MinimaxConfig): Promise<AiRuleAssistantReply> {
  if (!config.apiKey || !config.baseUrl) {
    throw new Error('模型未配置：请先在“模型配置”中填写 Minimax 接口地址、模型名和 API Key')
  }

  const payload = buildMinimaxPayload(prompt, context, config)
  const rawContent = await requestMinimaxRaw(payload, config)
  const parsed = parseAssistantJson(rawContent)
  const initialReply = finalizeAssistantReply(
    parsed
      ? {
          ...parsed,
          debug: {
            requestInstruction: prompt,
            requestPayload: JSON.stringify(payload, null, 2),
            rawModelResponse: stringifyAny(rawContent),
            normalizedProposal: parsed.proposal ? JSON.stringify(parsed.proposal, null, 2) : undefined,
          },
        }
      : {
          source: 'minimax',
          content: sanitizePlainText(stringifyAny(rawContent) || '模型已返回结果，但未输出结构化内容。'),
          proposal: null,
          debug: {
            requestInstruction: prompt,
            requestPayload: JSON.stringify(payload, null, 2),
            rawModelResponse: stringifyAny(rawContent),
          },
        },
    prompt,
    context,
    payload,
    rawContent,
  )

  if (initialReply.proposal || !shouldRequireRuleProposal(prompt)) {
    return initialReply
  }

  const repairPayload = buildProposalRepairPayload(prompt, context, stringifyAny(rawContent), config)
  const repairRawContent = await requestMinimaxRaw(repairPayload, config)
  const repairParsed = parseAssistantJson(repairRawContent)
  const repairedReply = finalizeAssistantReply(
    repairParsed
      ? {
          ...repairParsed,
          content: repairParsed.content || initialReply.content,
        }
      : {
          source: 'minimax',
          content: sanitizePlainText(stringifyAny(repairRawContent) || initialReply.content),
          proposal: null,
        },
    prompt,
    context,
    repairPayload,
    repairRawContent,
  )

  return repairedReply.proposal
    ? {
        ...repairedReply,
        content: repairedReply.content || initialReply.content,
        debug: {
          ...repairedReply.debug,
          rawModelResponse: `${stringifyAny(rawContent)}\n\n--- proposal repair ---\n${stringifyAny(repairRawContent)}`,
        },
      }
    : initialReply
}

export async function testMinimaxConnection(config: MinimaxConfig) {
  if (!config.apiKey || !config.baseUrl) {
    throw new Error('请先填写 Minimax 接口地址和 API Key')
  }

  const response = await fetch(config.baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: 'You are a test assistant.' },
        { role: 'user', content: 'Reply with OK' },
      ],
      max_tokens: 16,
    }),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`妯″瀷杩炴帴澶辫触锛?{response.status} ${text}`)
  }

  const data = await response.json()
  const content = data?.choices?.[0]?.message?.content || data?.reply || data?.content || 'OK'
  return {
    success: true,
    message: `妯″瀷杩炴帴鎴愬姛锛岃繑鍥烇細${sanitizePlainText(String(content)).slice(0, 80)}`,
  }
}

export function applyRulePatchToGraph(graph: AiRuleDataContext['graph'], proposal: AiRulePatchProposal) {
  let changed = false
  const switchOperations = proposal.operations.filter(operation => operation.type === 'updateSwitchStatements')
  const addEdgeOperations = proposal.operations.filter(operation => operation.type === 'addEdge')
  const addExpressionNodeOperations = proposal.operations.filter(operation => operation.type === 'addExpressionNode')
  const addFunctionNodeOperations = proposal.operations.filter(operation => operation.type === 'addFunctionNode')
  const addDecisionTableNodeOperations = proposal.operations.filter(operation => operation.type === 'addDecisionTableNode')
  const addSwitchNodeOperations = proposal.operations.filter(operation => operation.type === 'addSwitchNode')
  const derivedFunctionSourceUpdates: any[] = []
  const existingNodes = graph.nodes || []
  const existingEdges = graph.edges || []
  const existingNodeById = new Map(existingNodes.map(node => [String(node.id), node]))
  const existingNodeByName = new Map(existingNodes.map(node => [String(node.name || '').trim(), String(node.id)]))
  const previousSwitchStatementsMap = new Map(
    existingNodes.filter(node => node.type === 'switchNode').map(node => [String(node.id), node.content?.statements || []]),
  )

  const createdNodeIdMap = new Map<string, string>()
  const addNodeOperations = [...addExpressionNodeOperations, ...addFunctionNodeOperations, ...addDecisionTableNodeOperations, ...addSwitchNodeOperations]
  const createNodeOperationId = (operation: any, prefix: string) => {
    const normalizedId = normalizeNodeId(operation.nodeId, operation.nodeName, prefix)
    if (operation.nodeName) {
      createdNodeIdMap.set(String(operation.nodeName).trim(), normalizedId)
    }
    createdNodeIdMap.set(String(normalizedId), normalizedId)
    return normalizedId
  }

  const buildDecisionTableContentFromOperation = (operation: any, existingContent?: any) => {
    const previousInputs = existingContent?.inputs || []
    const previousOutputs = existingContent?.outputs || []
    const decisionInputItems =
      Array.isArray(operation.decisionInputs) && operation.decisionInputs.length
        ? operation.decisionInputs
        : Array.from(
            new Set((operation.decisionRows || []).flatMap((row: any) => Object.keys(row.conditions || {}))),
          ).map((field: string) => ({
            key: field,
            label: field,
            kind: 'input',
          }))
    const decisionOutputItems =
      Array.isArray(operation.decisionOutputs) && operation.decisionOutputs.length
        ? operation.decisionOutputs
        : String(operation.outputField || '')
            .split(',')
            .map((item: string) => item.trim())
            .filter(Boolean)
            .map((field: string) => ({
              key: field,
              label: field,
              kind: 'output',
            }))
  const decisionInputs = buildDecisionColumnsFromItems(decisionInputItems, 'input', previousInputs)
  const decisionOutputs = buildDecisionColumnsFromItems(decisionOutputItems, 'output', previousOutputs)
  return ensureDecisionTableSchema({
      ...(existingContent || {}),
      hitPolicy: existingContent?.hitPolicy || 'first',
      executionMode: existingContent?.executionMode || 'single',
      inputField: existingContent?.inputField ?? null,
      outputPath:
        existingContent?.outputPath ||
        (decisionOutputs.length === 1 ? decisionOutputs[0].field : decisionOutputs[0]?.field || null),
      passThrough: existingContent?.passThrough ?? true,
      inputs: decisionInputs,
      outputs: decisionOutputs,
      rules: (operation.decisionRows || []).map((row: any) =>
        buildDecisionRuleFromParts(row, decisionInputs, decisionOutputs),
      ),
    })
  }

    const resolveGraphNodeId = (rawId?: string, fallbackName?: string) => {
      const candidate = String(rawId || '').trim()
      if (candidate && createdNodeIdMap.has(candidate)) return createdNodeIdMap.get(candidate)!
      if (candidate && existingNodeById.has(candidate)) return candidate
      if (candidate && existingNodeByName.has(candidate)) return existingNodeByName.get(candidate)!
      if (fallbackName && createdNodeIdMap.has(String(fallbackName).trim())) return createdNodeIdMap.get(String(fallbackName).trim())!
      if (fallbackName && existingNodeByName.has(String(fallbackName).trim())) return existingNodeByName.get(String(fallbackName).trim())!
      return undefined
    }

  let nextNodes = [...existingNodes]
  const nextNodeIds = new Set(nextNodes.map(node => String(node.id)))
  const sourceNodeMap = new Map(existingNodes.map(node => [String(node.id), node]))
  const layoutIndexByAnchor = new Map<string, number>()
  const layoutCountByAnchor = new Map<string, number>()

  addNodeOperations.forEach(operation => {
    const nodeRef = String(operation.nodeId || operation.nodeName || '').trim()
    const inboundEdge = addEdgeOperations.find(edge => String(edge.targetId || '').trim() === nodeRef)
    const anchorKey = String(inboundEdge?.sourceId || 'root').trim()
    layoutCountByAnchor.set(anchorKey, (layoutCountByAnchor.get(anchorKey) || 0) + 1)
  })

  const createFallbackPosition = (operation: any, targetNodeId: string) => {
    const inboundEdge = addEdgeOperations.find(edge => {
      const edgeTargetId = resolveGraphNodeId(edge.targetId, edge.nodeName)
      return edgeTargetId === targetNodeId
    })
    const sourceNode = inboundEdge?.sourceId ? sourceNodeMap.get(String(resolveGraphNodeId(inboundEdge.sourceId, inboundEdge.nodeName) || '')) : null
    const anchorKey = String(inboundEdge?.sourceId || 'root').trim()
    const layoutIndex = layoutIndexByAnchor.get(anchorKey) || 0
    const layoutCount = layoutCountByAnchor.get(anchorKey) || 1
    layoutIndexByAnchor.set(anchorKey, layoutIndex + 1)
    const baseX = Number(
      operation.position?.x ??
        (sourceNode as any)?.position?.x ??
        (sourceNode as any)?.position?.positionAbsolute?.x ??
        0,
    )
    const baseY = Number(
      operation.position?.y ??
        (sourceNode as any)?.position?.y ??
        (sourceNode as any)?.position?.positionAbsolute?.y ??
        0,
    )
    const yOffset = looksLikeSummaryNode(operation.nodeName)
      ? 0
      : (layoutIndex - (layoutCount - 1) / 2) * 180
    const xOffset = looksLikeSummaryNode(operation.nodeName) ? 640 : 320
    return {
      x: baseX + (operation.position ? 0 : xOffset),
      y: baseY + (operation.position ? 0 : yOffset),
    }
  }

    addNodeOperations.forEach(operation => {
      const prefix =
        operation.type === 'addFunctionNode'
          ? 'fn'
          : operation.type === 'addDecisionTableNode'
            ? 'dt'
            : operation.type === 'addSwitchNode'
              ? 'sw'
              : 'expr'
      const nodeId = createNodeOperationId(operation, prefix)
      if (!nodeId) return
      if (nextNodeIds.has(nodeId)) {
        if (operation.type === 'addFunctionNode') {
          const existingNode = nextNodes.find(node => String(node.id) === nodeId)
          if (existingNode?.type === 'functionNode' && String(operation.source || '').trim()) {
            derivedFunctionSourceUpdates.push({
              type: 'updateFunctionSource',
              nodeId,
              nodeName: operation.nodeName || existingNode.name,
              oldValue: String(existingNode.content?.source || existingNode.content?.code || ''),
              newValue: String(operation.source || ''),
            })
          }
        }
        if (operation.type === 'addDecisionTableNode') {
          nextNodes = nextNodes.map(node => {
            if (String(node.id) !== nodeId || node.type !== 'decisionTableNode') return node
            changed = true
            return {
              ...node,
              name: operation.nodeName || node.name,
              content: buildDecisionTableContentFromOperation(operation, node.content),
            }
          })
        }
        if (operation.type === 'addSwitchNode') {
          nextNodes = nextNodes.map(node => {
            if (String(node.id) !== nodeId || node.type !== 'switchNode') return node
            const nextStatements = Array.isArray(operation.newStatements) ? operation.newStatements : node.content?.statements || []
            changed = true
            return {
              ...node,
              name: operation.nodeName || node.name,
              content: {
                ...node.content,
                hitPolicy: node.content?.hitPolicy || 'first',
                statements: nextStatements.map((item: any) => ({
                  id: item.id,
                  condition: item.condition,
                  isDefault: !!item.isDefault,
                })),
              },
            }
          })
        }
        return
      }
      const position = createFallbackPosition(operation, nodeId)
      const nextNode =
        operation.type === 'addFunctionNode'
          ? ({
            id: nodeId,
            name: operation.nodeName || nodeId,
            type: 'functionNode',
            position,
            content: {
              description: operation.description,
              code: operation.source || '',
              source: operation.source || '',
              },
            } as any)
          : operation.type === 'addDecisionTableNode'
            ? ({
                id: nodeId,
                name: operation.nodeName || nodeId,
                type: 'decisionTableNode',
                position,
                content: buildDecisionTableContentFromOperation(operation),
              } as any)
          : operation.type === 'addSwitchNode'
            ? ({
                id: nodeId,
                name: operation.nodeName || nodeId,
                type: 'switchNode',
                position,
                content: {
                  hitPolicy: 'first',
                  statements: (operation.newStatements || []).map((item: any) => ({
                    id: item.id,
                    condition: item.condition,
                    isDefault: !!item.isDefault,
                  })),
                },
              } as any)
          : ({
              id: nodeId,
              name: operation.nodeName || nodeId,
            type: 'expressionNode',
            position,
            content: {
              description: operation.description,
                expressions: (operation.expressions || []).map((item: any) => ({
                  key: item.key,
                  label: item.label,
                  value: item.value,
                })),
              },
            } as any)
    nextNodes = [...nextNodes, nextNode]
    nextNodeIds.add(nodeId)
    if (operation.type === 'addSwitchNode' && operation.sourceId) {
      const sourceId = resolveGraphNodeId(operation.sourceId, operation.nodeName)
      if (sourceId && nextNodeIds.has(String(sourceId))) {
        addEdgeOperations.push({
          type: 'addEdge',
          nodeId: sourceId,
          nodeName: operation.nodeName,
          sourceId,
          targetId: nodeId,
          sourceHandle: operation.sourceHandle,
          condition: operation.condition,
        } as any)
      }
    }
    changed = true
  })

  nextNodes = nextNodes.map(node => {
      const relatedOperations = [...proposal.operations, ...derivedFunctionSourceUpdates].filter(operation => {
        const operationNodeId = resolveGraphNodeId(operation.nodeId, operation.nodeName)
        if (operationNodeId === String(node.id)) return true
        if (operation.nodeName && String(operation.nodeName).trim() === String(node.name || '').trim()) return true
        return false
      })
    if (!relatedOperations.length) return node

    let nextNode = { ...node }
    const genericDecisionCellCursor = new Map<string, number>()

    relatedOperations.forEach(operation => {
      if (operation.type === 'renameNode') {
        nextNode = { ...nextNode, name: operation.newName }
        changed = true
        return
      }

      if (operation.type === 'updateSwitchStatements' && nextNode.type === 'switchNode') {
        const previousStatements = nextNode.content?.statements || []
        const nextStatements = Array.isArray(operation.newStatements) ? operation.newStatements : previousStatements
        if (JSON.stringify(previousStatements) !== JSON.stringify(nextStatements)) {
          changed = true
        }
        nextNode = {
          ...nextNode,
          content: {
            ...nextNode.content,
            statements: nextStatements,
          },
        }
        return
      }

      if (operation.type === 'updateDecisionTableSchema' && nextNode.type === 'decisionTableNode') {
        const previousInputs = nextNode.content?.inputs || []
        const previousOutputs = nextNode.content?.outputs || []
        const previousRules = nextNode.content?.rules || []
        const nextInputs =
          Array.isArray(operation.decisionInputs) && operation.decisionInputs.length
            ? buildDecisionColumnsFromItems(operation.decisionInputs, 'input', previousInputs)
            : previousInputs
        const nextOutputs =
          Array.isArray(operation.decisionOutputs) && operation.decisionOutputs.length
            ? buildDecisionColumnsFromItems(operation.decisionOutputs, 'output', previousOutputs)
            : String(operation.outputField || '')
                .split(',')
                .map((item: string) => item.trim())
                .filter(Boolean)
                .map((field: string) => ({ key: field, label: field }))
                .reduce((columns: any[], item: any) => {
                  return [...columns, ...buildDecisionColumnsFromItems([item], 'output', [...previousOutputs, ...columns])]
                }, [])
        const nextRules = remapDecisionRulesToColumns(previousRules, [...previousInputs, ...previousOutputs], [...nextInputs, ...nextOutputs])
        nextNode = {
          ...nextNode,
          content: ensureDecisionTableSchema({
            ...nextNode.content,
            inputs: nextInputs,
            outputs: nextOutputs.length ? nextOutputs : nextNode.content?.outputs || [],
            rules: nextRules,
          }),
        }
        changed = true
        return
      }

      if (operation.type === 'updateDecisionTableCell' && nextNode.type === 'decisionTableNode') {
        const rules = [...(nextNode.content?.rules || [])]
        const inputs = nextNode.content?.inputs || []
        const outputs = nextNode.content?.outputs || []
        const resolvedRowIndex = resolveDecisionRowIndex(nextNode, operation)
        const rowIndexCandidates = resolvedRowIndex >= 0 ? [resolvedRowIndex] : operation.rowIndex !== undefined ? [operation.rowIndex] : []
        let matchedRowIndex =
          rowIndexCandidates.find(index => index !== undefined && !!rules[index]) ??
          rules.findIndex((row: any) => {
            if (operation.rowMatch && Object.keys(operation.rowMatch).length > 0) {
              return Object.entries(operation.rowMatch).every(([key, value]) => String(row?.[key] ?? '').trim() === String(value ?? '').trim())
            }
            return true
          })
        if (matchedRowIndex < 0 || !rules[matchedRowIndex]) {
          const fallbackRowIndex =
            rowIndexCandidates.find(index => index !== undefined && index >= 0) ??
            (rules.length >= 0 ? rules.length : 0)
          while (rules.length <= fallbackRowIndex) {
            rules.push({ _id: makeId('rule') })
          }
          const seedRow = {
            ...(rules[fallbackRowIndex] || {}),
            ...(operation.rowMatch || {}),
          }
          rules[fallbackRowIndex] = seedRow
          matchedRowIndex = fallbackRowIndex
          changed = true
        }

        const schemaItems =
          operation.field === 'input'
            ? inputs
            : operation.field === 'output'
              ? outputs
              : [...outputs, ...inputs]

        const directSchemaMatch = schemaItems.find((item: any) => {
          return item.field === operation.field || item.name === operation.field || item.id === operation.field
        }) || null

        let schemaField = directSchemaMatch
        if (!schemaField && operation.field === 'input') {
          const rowMatchKeys = Object.keys(operation.rowMatch || {}).filter(Boolean)
          if (rowMatchKeys.length === 1) {
            const matchKey = rowMatchKeys[0]
            schemaField = inputs.find((item: any) => item.field === matchKey || item.name === matchKey || item.id === matchKey) || null
          }
          if (!schemaField && inputs.length === 1) schemaField = inputs[0]
        }
        if (!schemaField && operation.field === 'output') {
          if (outputs.length === 1) {
            schemaField = outputs[0]
          } else if (outputs.length > 1) {
            const cursorKey = `${String(nextNode.id)}|${matchedRowIndex}|output`
            const cursor = genericDecisionCellCursor.get(cursorKey) || 0
            schemaField = outputs[Math.min(cursor, outputs.length - 1)] || null
            genericDecisionCellCursor.set(cursorKey, cursor + 1)
          }
        }
        if (!schemaField && !operation.field && outputs.length === 1) {
          schemaField = outputs[0]
        }

        const candidateFields = schemaField
          ? [schemaField.id, schemaField.field, schemaField.name, operation.field].filter(Boolean) as string[]
          : [operation.field].filter(Boolean) as string[]
        const targetRow = { ...rules[matchedRowIndex] }
        const targetField =
          candidateFields.find(field => Object.prototype.hasOwnProperty.call(targetRow, field)) ||
          schemaField?.id ||
          schemaField?.field ||
          schemaField?.name ||
          operation.field
        if (!targetField) return

        const previousValue = targetRow[targetField] ?? targetRow[operation.field || '']
        targetRow[targetField] = operation.newValue
        rules[matchedRowIndex] = targetRow
        changed = changed || String(previousValue ?? '') !== String(operation.newValue ?? '')

        nextNode = {
          ...nextNode,
          content: ensureDecisionTableSchema({
            ...nextNode.content,
            rules,
          }),
        }
        return
      }

      if (operation.type === 'addDecisionTableRow' && nextNode.type === 'decisionTableNode') {
        const rules = [...(nextNode.content?.rules || [])]
        const inputs = nextNode.content?.inputs || []
        const outputs = nextNode.content?.outputs || []
        rules.push(buildDecisionRuleFromFlatRow(operation.row || {}, inputs, outputs))
        changed = true
        nextNode = {
          ...nextNode,
          content: ensureDecisionTableSchema({
            ...nextNode.content,
            rules,
          }),
        }
        return
      }

      if (operation.type === 'updateExpressionValue' && nextNode.type === 'expressionNode') {
        const expressions = [...(nextNode.content?.expressions || [])]
        let expressionIndex = expressions.findIndex((item: any) => {
          if (operation.expressionKey) return item?.key === operation.expressionKey
          if (operation.field) return item?.key === operation.field
          return false
        })
        if (expressionIndex < 0 && expressions.length === 1) expressionIndex = 0
        if (expressionIndex < 0 && operation.oldValue) {
          expressionIndex = expressions.findIndex((item: any) => String(item?.value || '').trim() === String(operation.oldValue || '').trim())
        }
        if (expressionIndex < 0) return

        const targetExpression = { ...expressions[expressionIndex] }
        const previousValue = targetExpression.value
        targetExpression.value = operation.newValue ?? targetExpression.value
        expressions[expressionIndex] = targetExpression
        changed = changed || String(previousValue ?? '') !== String(operation.newValue ?? '')

        nextNode = {
          ...nextNode,
          content: {
            ...nextNode.content,
            expressions,
          },
        }
        return
      }

        if (operation.type === 'updateFunctionSource' && nextNode.type === 'functionNode') {
          const previousValue = String(nextNode.content?.source || nextNode.content?.code || '')
          const nextValue = String(operation.newValue || '')
          if (previousValue !== nextValue) changed = true
          nextNode = {
          ...nextNode,
          content: {
            ...nextNode.content,
            source: nextValue,
            code: nextValue,
            },
          }
          return
        }

        if (operation.type === 'updateInputSchema' && nextNode.type === 'inputNode') {
          const previousValue = String(nextNode.content?.schema || '')
          const nextValue = String(operation.newValue || '')
          if (previousValue !== nextValue) changed = true
          nextNode = {
            ...nextNode,
            content: {
              ...nextNode.content,
              schema: nextValue,
            },
          }
        }
      })

    return nextNode
  })

  let nextEdges = [...existingEdges]
  if (switchOperations.length) {
    const switchNodeMap = new Map(nextNodes.map(node => [String(node.id), node]))
    nextEdges = nextEdges.map(edge => {
      let nextEdge = edge

      switchOperations.forEach(operation => {
        const switchNode = switchNodeMap.get(String(resolveGraphNodeId(operation.nodeId, operation.nodeName) || ''))
        if (!switchNode || switchNode.type !== 'switchNode') return

        const targetStatements = operation.targetEdgeStatements || []
        const matchedTarget = targetStatements.find(statement => {
          return statement.sourceId === edge.sourceId && statement.targetId === edge.targetId
        })
        if (!matchedTarget) return

        const matchedStatement = (operation.newStatements || []).find(statement => statement.condition === matchedTarget.condition)
        if (!matchedStatement) return

        const previousHandle = (edge as any).sourceHandle
        if (previousHandle !== matchedStatement.id) {
          changed = true
          nextEdge = {
            ...nextEdge,
            sourceHandle: matchedStatement.id,
          }
        }
      })

      return nextEdge
    })
  }

  if (addEdgeOperations.length) {
    const existingEdgeKeys = new Set(
      nextEdges.map(edge => `${edge.sourceId}|${edge.targetId}|${(edge as any).sourceHandle || ''}`),
    )

    addEdgeOperations.forEach(operation => {
      const sourceId = resolveGraphNodeId(operation.sourceId, operation.nodeName)
      const targetId = resolveGraphNodeId(operation.targetId, operation.nodeName)
      if (!sourceId || !targetId) return
      if (!nextNodeIds.has(String(sourceId)) || !nextNodeIds.has(String(targetId))) return

      const switchOperation = switchOperations.find(item => resolveGraphNodeId(item.nodeId, item.nodeName) === sourceId)
      const previousStatements = previousSwitchStatementsMap.get(String(sourceId)) || []
      const newStatements = switchOperation?.newStatements || []
      const newlyAddedStatements = newStatements.filter(statement => !previousStatements.some((previous: any) => previous.id === statement.id))
      const matchedStatement =
        operation.sourceHandle
          ? { id: operation.sourceHandle }
          : (operation.condition ? newStatements.find(statement => statement.condition === operation.condition) : null) ||
            (newlyAddedStatements.length === 1 ? newlyAddedStatements[0] : null) ||
            null
      const sourceHandle = matchedStatement?.id || undefined
      const edgeKey = `${sourceId}|${targetId}|${sourceHandle || ''}`
      if (existingEdgeKeys.has(edgeKey)) return

      nextEdges = [
        ...nextEdges,
        {
          id: makeId('edge'),
          sourceId,
          targetId,
          type: 'edge',
          ...(sourceHandle ? { sourceHandle } : {}),
        } as any,
      ]
      existingEdgeKeys.add(edgeKey)
      changed = true
    })
  }

  return changed ? { ...graph, nodes: nextNodes, edges: nextEdges } : graph
}

export async function readUploadedFile(file: File): Promise<AiRuleUploadedFile> {
  const lowerName = file.name.toLowerCase()
  let content = ''
  let parsedJson: any

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array' })
    parsedJson = summarizeWorkbookForAi(workbook)
    content = JSON.stringify(parsedJson, null, 2)
  } else if (lowerName.endsWith('.csv')) {
    const text = await file.text()
    const workbook = XLSX.read(text, { type: 'string' })
    parsedJson = summarizeWorkbookForAi(workbook)
    content = JSON.stringify(parsedJson, null, 2)
  } else {
    content = await file.text()
    try {
      parsedJson = JSON.parse(content)
    } catch {
      parsedJson = undefined
    }
  }
  return {
    id: makeId('upload'),
    name: file.name,
    content,
    uploadedAt: new Date().toISOString(),
    parsedJson,
  }
}






