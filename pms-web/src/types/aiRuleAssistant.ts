import type { DecisionGraphType } from '@gorules/jdm-editor'

export type AiRuleDataSourceType =
  | 'graph'
  | 'departments'
  | 'staff'
  | 'metrics'
  | 'targets'
  | 'upload'

export interface MinimaxConfig {
  apiKey: string
  baseUrl: string
  model: string
  backendBaseUrl: string
  undoSnapshotLimit: number
  embeddedKnowledge: string
}

export interface AiRuleUploadedFile {
  id: string
  name: string
  content: string
  uploadedAt: string
  parsedJson?: any
}

export interface AiRuleMessageAttachment {
  id: string
  name: string
  source: AiRuleDataSourceType
  summary: string
}

export interface AiRulePatchCandidate {
  nodeId: string
  nodeName: string
  outputField?: string
  rowIndex?: number
  matchReason: string
}

export interface AiRuleExpressionItem {
  key: string
  label?: string
  value: string
}

export interface AiRuleDecisionTableField {
  key: string
  label?: string
  kind?: 'input' | 'output'
}

export interface AiRuleConfirmationField {
  key: string
  label: string
  inputType: 'text' | 'number'
  required?: boolean
  placeholder?: string
  value?: string
}

export interface AiRuleConfirmationCard {
  title: string
  description?: string
  submitLabel?: string
  fields: AiRuleConfirmationField[]
}

export interface AiRulePendingTask {
  taskId: string
  originalInstruction: string
  confirmation?: AiRuleConfirmationCard | null
  confirmationValues?: Record<string, string | number>
}

export interface AiRuleConversationState {
  graphId?: string | null
  messages: AiRuleMessage[]
  uploads: AiRuleUploadedFile[]
  confirmationDrafts: Record<string, Record<string, string>>
  pendingTask: AiRulePendingTask | null
  debugRecords?: AiRuleDebugRecord[]
}

export interface AiRuleDebugRecord {
  id: string
  createdAt: string
  graphId?: string | null
  graphName?: string
  department?: string | null
  activeNode?: {
    id: string
    name: string
    type: string
    summary: string
  } | null
  pendingTask?: AiRulePendingTask | null
  requestInstruction?: string
  requestPayload?: string
  rawModelResponse?: string
  normalizedProposal?: string
}

export interface AiRulePatchOperation {
  type:
    | 'updateDecisionTableCell'
    | 'updateDecisionTableSchema'
    | 'addDecisionTableRow'
    | 'generateMockInput'
    | 'addExpressionNode'
    | 'addFunctionNode'
    | 'addDecisionTableNode'
    | 'addSwitchNode'
    | 'addNode'
    | 'renameNode'
    | 'updateExpressionValue'
    | 'updateFunctionSource'
    | 'updateInputSchema'
    | 'updateSwitchStatements'
    | 'updateSwitchNode'
    | 'addEdge'
  nodeId: string
  nodeName?: string
  rowIndex?: number
  rowMatch?: Record<string, string>
  field?: string
  oldValue?: string
  newValue?: string
  row?: Record<string, string>
  expressions?: AiRuleExpressionItem[]
  decisionRows?: Array<{
    conditions?: Record<string, string>
    fields?: Record<string, string>
  }>
  decisionInputs?: AiRuleDecisionTableField[]
  decisionOutputs?: AiRuleDecisionTableField[]
  nodeType?: string
  outputField?: string
  expression?: string
  source?: string
  schema?: string
  position?: {
    x: number
    y: number
  }
    dependencies?: string[]
    description?: string
    functionReason?: string
    oldName?: string
  newName?: string
  expressionKey?: string
  newStatements?: Array<{
    id: string
    condition: string
    isDefault?: boolean
    label?: string
    value?: string
  }>
  targetEdgeStatements?: Array<{
    sourceId: string
    targetId: string
    condition: string
  }>
  sourceId?: string
  targetId?: string
  sourceHandle?: string
  condition?: string
  mockInput?: Record<string, any>
  scenario?: string
}

export interface AiRulePatchProposal {
  summary: string
  operations: AiRulePatchOperation[]
}

export interface AiRuleMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  createdAt: string
  source?: 'mock' | 'minimax'
  debug?: {
    requestInstruction?: string
    requestPayload?: string
    rawModelResponse?: string
    normalizedProposal?: string
  }
  attachments?: AiRuleMessageAttachment[]
  proposal?: AiRulePatchProposal | null
  candidates?: AiRulePatchCandidate[]
  confirmation?: AiRuleConfirmationCard | null
  pendingTask?: AiRulePendingTask | null
}

export interface AiRuleDataContext {
  graph: DecisionGraphType
  graphName: string
  graphId?: string | null
  department?: string | null
  graphContextReady?: boolean
  currentUserName?: string
  activeNode?: {
    id: string
    name: string
    type: string
    summary: string
  } | null
  departments?: string[]
  staff?: Array<Record<string, any>>
  metrics?: Array<Record<string, any>>
  targets?: Array<Record<string, any>>
  uploads?: AiRuleUploadedFile[]
  chatHistory?: Array<{
    role: 'user' | 'assistant' | 'system'
    content: string
  }>
  mentionedNodes?: Array<{
    id: string
    name: string
    type: string
    summary: string
    detail?: any
  }>
  pendingTask?: AiRulePendingTask | null
}

export interface AiRuleAssistantReply {
  content: string
  proposal?: AiRulePatchProposal | null
  candidates?: AiRulePatchCandidate[]
  confirmation?: AiRuleConfirmationCard | null
  pendingTask?: AiRulePendingTask | null
  source: 'mock' | 'minimax'
  debug?: {
    requestInstruction?: string
    requestPayload?: string
    rawModelResponse?: string
    normalizedProposal?: string
  }
}
