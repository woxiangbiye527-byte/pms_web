import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button, Empty, Input, Modal, Space, Tag, Upload, message } from 'antd'
import {
  DatabaseOutlined,
  FileTextOutlined,
  PlusOutlined,
  RobotOutlined,
  SendOutlined,
  SettingOutlined,
  UploadOutlined,
  PlayCircleOutlined,
  CopyOutlined,
} from '@ant-design/icons'
import type { DecisionGraphType } from '@gorules/jdm-editor'
import type {
  AiRuleDebugRecord,
  AiRuleMessage,
  AiRulePendingTask,
  AiRulePatchCandidate,
  AiRulePatchProposal,
  AiRuleUploadedFile,
  MinimaxConfig,
} from '@/types/aiRuleAssistant'
import {
  applyRulePatchToGraph,
  askRuleAssistant,
  loadAiConversationState,
  loadMinimaxConfig,
  readAssistantBackendData,
  readUploadedFile,
  saveAiConversationState,
} from '@/services/aiRuleAssistant'

const WIDTH_STORAGE_KEY = 'pms_rule_ai_panel_width'
const PROMPT_TEMPLATES_STORAGE_KEY = 'pms_rule_ai_prompt_templates'
const PROMPT_TEMPLATE_OVERRIDES_STORAGE_KEY = 'pms_rule_ai_prompt_template_overrides'
const DEFAULT_WIDTH = 420
const MIN_WIDTH = 320
const MAX_WIDTH = 720

const isSimulateMessage = (item: AiRuleMessage, messages: AiRuleMessage[]) => {
  if (item.role !== 'assistant') return false
  const currentIndex = messages.findIndex(m => m.id === item.id)
  if (currentIndex <= 0) return false
  for (let i = currentIndex - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      return messages[i].content.includes('[RULE_SIMULATION_TRIGGER]')
    }
  }
  return false
}

function parseSimulatePayload(text: string) {
  const source = String(text || '').trim()
  if (!source) return null

  const candidates = [source, ...extractPanelBalancedJsonCandidates(source)]
  for (const candidate of candidates) {
    const firstBrace = candidate.indexOf('{')
    const lastBrace = candidate.lastIndexOf('}')
    const jsonCandidate =
      firstBrace >= 0 && lastBrace > firstBrace ? candidate.slice(firstBrace, lastBrace + 1) : candidate
    const parsed = parseJsonCandidate(jsonCandidate)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    try {
      const operationMockInput =
        parsed?.proposal?.operations?.find?.((operation: any) => operation?.type === 'generateMockInput')?.mockInput ||
        parsed?.proposal?.operations?.find?.((operation: any) => operation?.type === 'generateMockInput')?.mockData ||
        parsed?.proposal?.operations?.find?.((operation: any) => operation?.type === 'generateMockInput')?.inputData ||
        parsed?.proposal?.operations?.find?.((operation: any) => operation?.type === 'generateMockInput')?.testData ||
        parsed?.proposal?.operations?.find?.((operation: any) => operation?.type === 'generateMockInput')?.inputJson ||
        parsed?.proposal?.operations?.find?.((operation: any) => operation?.type === 'generateMockInput')?.jsonData ||
        null
      const jsonPayload =
        operationMockInput && typeof operationMockInput === 'object'
          ? operationMockInput
          : parsed?.mockInput && typeof parsed.mockInput === 'object'
            ? parsed.mockInput
            : parsed
      const jsonStr = JSON.stringify(jsonPayload, null, 2)
      const jsonIndex = source.indexOf(jsonCandidate)
      const beforeText = jsonIndex >= 0 ? source.slice(0, jsonIndex).trim() : ''
      const afterText = jsonIndex >= 0 ? source.slice(jsonIndex + jsonCandidate.length).trim() : source
      const contentText =
        parsed?.content !== undefined
          ? unwrapPanelEscapedJsonText(String(parsed.content || '').trim())
          : [beforeText, afterText].filter(Boolean).join('\n\n')
      return { parsed, jsonStr, remainText: contentText }
    } catch {
      continue
    }
  }

  return null
}

function normalizeSimulationText(text: string) {
  return unwrapPanelEscapedJsonText(String(text || ''))
    .replace(/\r\n/g, '\n')
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .trim()
}

function extractSimulationSection(text: string, title: string, nextTitles: string[]) {
  const source = normalizeSimulationText(text)
  const marker = `【${title}】`
  const start = source.indexOf(marker)
  if (start < 0) return ''
  const contentStart = start + marker.length
  let end = source.length
  for (const nextTitle of nextTitles) {
    const nextMarker = `【${nextTitle}】`
    const index = source.indexOf(nextMarker, contentStart)
    if (index >= 0 && index < end) end = index
  }
  return source.slice(contentStart, end).trim()
}

function parseSimulationSections(text: string) {
  const normalized = normalizeSimulationText(text)
  const introText = extractSimulationSection(normalized, '测试数据中文解释', ['规则演算步骤', '期望最终结果', '注意']) || normalized
  const stepsText = extractSimulationSection(normalized, '规则演算步骤', ['期望最终结果', '注意'])
  const rawExpectedText = extractSimulationSection(normalized, '期望最终结果', ['注意'])
  const expectedLines = rawExpectedText
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)

  const stopPatterns = [
    /^\{/,
    /^"proposal"/i,
    /^"summary"/i,
    /^"operations"/i,
    /^"type"/i,
    /^"nodeId"/i,
    /^"scenario"/i,
    /^"mockInput"/i,
    /^"mockData"/i,
    /^proposal\s*[:：]/i,
    /^operations\s*[:：]/i,
    /^mockInput\s*[:：]/i,
    /^mockData\s*[:：]/i,
    /^【.*差异.*说明】/,
  ]

  const expectedCandidateLines = expectedLines.slice(
    0,
    (() => {
      const idx = expectedLines.findIndex(line => stopPatterns.some(pattern => pattern.test(line)))
      return idx >= 0 ? idx : expectedLines.length
    })(),
  )

  const resultLikePatterns = [
    /^[A-Za-z_][A-Za-z0-9_]*\s*=/,
    /总分\s*[=:：]/,
    /总收入\s*[=:：]/,
    /绩效工资\s*[=:：]/,
    /提成\s*[=:：]/,
    /奖金\s*[=:：]/,
    /收入\s*[=:：]/,
    /结果\s*[=:：]/,
    /\d+(?:\.\d+)?\s*(元|分|万|%)/,
  ]
  const rejectPatterns = [
    /差异说明/,
    /图谱使用/,
    /Excel规则为/,
    /两者结果不同/,
    /存在差异/,
    /^注意[:：]?/,
  ]

  const filteredExpectedLines = expectedCandidateLines.filter(line => {
    if (rejectPatterns.some(pattern => pattern.test(line))) return false
    return resultLikePatterns.some(pattern => pattern.test(line))
  })

  const expectedResult = (filteredExpectedLines.length ? filteredExpectedLines : expectedCandidateLines).join('\n').trim()

  const steps = stepsText
    ? stepsText
        .split(/(?=第[一二三四五六七八九十0-9]+步[:：])|(?=步骤\s*\d+\s*[:：])|(?=Step\s*\d+\s*[:：])/i)
        .map(part => part.trim())
        .filter(Boolean)
        .map(part => {
          const lines = part.split('\n').map(line => line.trim()).filter(Boolean)
          const title = lines[0] || ''
          const content = lines.slice(1).join('\n') || part.replace(title, '').trim()
          return { title, content }
        })
    : []

  return {
    introText,
    expectedResult,
    steps,
  }
}

type PromptTemplateItem = {
  key: string
  title: string
  description: string
  content: string
  builtIn?: boolean
}

interface AiRuleAssistantPanelProps {
  graph: DecisionGraphType
  graphId?: string | null
  graphName: string
  department?: string | null
  departments?: string[]
  currentUserName?: string
  activeNode?: {
    id: string
    name: string
    type: string
    summary: string
  } | null
  onApplyGraph: (
    graph: DecisionGraphType,
    summary: string,
    details?: {
      nodeNames: string[]
      operationTypes: string[]
    },
  ) => void
}

const createMessage = (
  role: AiRuleMessage['role'],
  content: string,
  proposal?: AiRulePatchProposal | null,
  candidates?: AiRulePatchCandidate[],
  source?: AiRuleMessage['source'],
  debug?: AiRuleMessage['debug'],
  confirmation?: AiRuleMessage['confirmation'],
  pendingTask?: AiRuleMessage['pendingTask'],
): AiRuleMessage => ({
  id: role + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
  role,
  content,
  createdAt: new Date().toISOString(),
  proposal: proposal || null,
  candidates,
  source,
  debug,
  confirmation: confirmation || null,
  pendingTask: pendingTask || null,
})

const extractProposalNodeNames = (proposal: AiRulePatchProposal | null | undefined) => {
  if (!proposal?.operations?.length) return []
  const names = proposal.operations
    .flatMap(operation => {
      const nodeNames: string[] = []
      if (operation.nodeName) nodeNames.push(String(operation.nodeName))
      if (!operation.nodeName && operation.nodeId) nodeNames.push(String(operation.nodeId))
      if (operation.sourceId && !operation.nodeId) nodeNames.push(String(operation.sourceId))
      if (operation.targetId && operation.targetId !== operation.sourceId) nodeNames.push(String(operation.targetId))
      return nodeNames
    })
    .map(item => item.trim())
    .filter(Boolean)
  return Array.from(new Set(names))
}

function parseDebugProposal(raw?: string): AiRulePatchProposal | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (parsed?.proposal && typeof parsed.proposal === 'object' && Array.isArray(parsed.proposal.operations) && parsed.proposal.operations.length) {
      return normalizePanelProposal(parsed.proposal as AiRulePatchProposal)
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.operations) && parsed.operations.length) {
      return normalizePanelProposal(parsed as AiRulePatchProposal)
    }
  } catch {}
  return null
}

function parseJsonCandidate(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function unwrapPanelEscapedJsonText(raw?: string) {
  const text = String(raw || '').trim()
  if (!text) return ''

  const candidates = [
    text,
    text.replace(/^\uFEFF/, ''),
    text.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\t/g, '\t'),
    text.replace(/\\"/g, '"').replace(/\\\\/g, '\\'),
  ]

  for (const candidate of candidates) {
    if (!candidate) continue
    const parsed = parseJsonCandidate(candidate)
    if (typeof parsed === 'string' && parsed.trim()) {
      return parsed.trim()
    }
  }

  const quoted = text.match(/^"(.*)"$/s)
  if (quoted?.[1]) {
    return quoted[1]
      .replace(/\\"/g, '"')
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .trim()
  }

  return text
}

function extractPanelBalancedJsonCandidates(text: string) {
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

function normalizePanelDecisionFields(items: any[] | undefined, kind: 'input' | 'output') {
  return Array.isArray(items)
    ? items
        .map(item => {
          const key = String(item?.key || item?.field || item?.name || item?.input || item?.output || '').trim()
          const label = String(item?.label || item?.name || key).trim()
          if (!key) return null
          return { key, label, kind }
        })
        .filter(Boolean) as any[]
    : []
}

function normalizePanelDecisionRows(operation: any, decisionInputs: any[], decisionOutputs: any[]) {
  if (Array.isArray(operation.decisionRows) && operation.decisionRows.length) {
    return operation.decisionRows.map((row: any) => ({
      conditions: row?.conditions && typeof row.conditions === 'object' ? row.conditions : {},
      fields: row?.fields && typeof row.fields === 'object' ? row.fields : {},
    }))
  }

  if (Array.isArray(operation.rules) && operation.rules.length) {
    return operation.rules.map((rule: any) => {
      const conditions: Record<string, any> = {}
      const fields: Record<string, any> = {}
      if (Array.isArray(rule?.conditions)) {
        rule.conditions.forEach((condition: any) => {
          const input = decisionInputs[Number(condition?.inputIndex)]
          const key = String(condition?.key || condition?.field || input?.key || '').trim()
          if (key) conditions[key] = condition?.value ?? ''
        })
      } else if (rule?.conditions && typeof rule.conditions === 'object') {
        Object.assign(conditions, rule.conditions)
      }
      if (Array.isArray(rule?.outputs)) {
        rule.outputs.forEach((value: any, index: number) => {
          const output = decisionOutputs[index]
          const key = String(output?.key || '').trim()
          if (key) fields[key] = value ?? ''
        })
      } else if (rule?.fields && typeof rule.fields === 'object') {
        Object.assign(fields, rule.fields)
      } else if (rule?.formulas && typeof rule.formulas === 'object') {
        Object.assign(fields, rule.formulas)
      }
      return { conditions, fields }
    })
  }

  if (Array.isArray(operation.rows) && operation.rows.length) {
    return operation.rows.map((row: any) => ({
      conditions: row?.conditions && typeof row.conditions === 'object' ? row.conditions : {},
      fields: row?.fields && typeof row.fields === 'object' ? row.fields : {},
    }))
  }

  return []
}

function normalizePanelProposal(proposal: AiRulePatchProposal): AiRulePatchProposal {
  return {
    ...proposal,
    operations: (proposal.operations || []).map((operation: any) => {
      if (operation?.type === 'generateMockInput') {
        const mockInput =
          (operation?.mockInput && typeof operation.mockInput === 'object' ? operation.mockInput : null) ||
          (operation?.mockData && typeof operation.mockData === 'object' ? operation.mockData : null) ||
          (operation?.inputData && typeof operation.inputData === 'object' ? operation.inputData : null) ||
          (operation?.testData && typeof operation.testData === 'object' ? operation.testData : null) ||
          (operation?.inputJson && typeof operation.inputJson === 'object' ? operation.inputJson : null) ||
          (operation?.jsonData && typeof operation.jsonData === 'object' ? operation.jsonData : null) ||
          {}
        return {
          ...operation,
          mockInput,
          scenario: String(operation?.scenario || '').trim(),
        }
      }
      if (operation?.type === 'addDecisionTableNode') {
        const decisionInputs = normalizePanelDecisionFields(operation.decisionInputs || operation.inputs, 'input')
        const decisionOutputs = normalizePanelDecisionFields(operation.decisionOutputs || operation.outputs, 'output')
        const decisionRows = normalizePanelDecisionRows(operation, decisionInputs, decisionOutputs)
        return {
          ...operation,
          nodeId: String(operation.nodeId || operation.id || operation.nodeName || '').trim(),
          nodeName: String(operation.nodeName || operation.name || operation.nodeId || '').trim(),
          outputField: String(operation.outputField || decisionOutputs.map((item: any) => item.key).join(',')).trim(),
          decisionInputs,
          decisionOutputs,
          decisionRows,
        }
      }
      if (operation?.type === 'addDecisionTableRow') {
        const row = operation.row && typeof operation.row === 'object' ? operation.row : {}
        return {
          ...operation,
          nodeId: String(operation.nodeId || '').trim(),
          nodeName: String(operation.nodeName || '').trim(),
          row,
        }
      }
      if (operation?.type !== 'addSwitchNode') return operation
      const statements = Array.isArray(operation.newStatements)
        ? operation.newStatements
        : Array.isArray(operation.statements)
          ? operation.statements
          : []
      return {
        ...operation,
        newStatements: statements
          .map((statement: any, index: number) => {
            const label = String(statement?.label || '').trim()
            const value = String(statement?.value || '').trim()
            const condition = String(statement?.condition || '').trim() || value || (label ? `== "${label}"` : '')
            if (!condition && !statement?.isDefault) return null
            return {
              ...statement,
              id: String(statement?.id || `stmt_${index + 1}`),
              condition,
              isDefault: !!statement?.isDefault,
            }
          })
          .filter(Boolean),
      }
    }),
  }
}

function parseProposalFromRawResponse(raw?: string): AiRulePatchProposal | null {
  if (!raw) return null
  const text = String(raw).trim()
  const strippedSourceText = text.replace(/^来源\s*[:：].*$/m, '').trim()
  const attemptTexts = Array.from(
    new Set(
      [
        text,
        unwrapPanelEscapedJsonText(text),
        strippedSourceText,
        unwrapPanelEscapedJsonText(strippedSourceText),
      ].filter(Boolean),
    ),
  )

  for (const attemptText of attemptTexts) {
    const candidates = [attemptText, ...extractPanelBalancedJsonCandidates(attemptText)]

    for (const candidate of candidates) {
      const parsed = parseJsonCandidate(candidate)
      if (parsed?.proposal && typeof parsed.proposal === 'object' && Array.isArray(parsed.proposal.operations) && parsed.proposal.operations.length) {
        return normalizePanelProposal(parsed.proposal as AiRulePatchProposal)
      }
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.operations) && parsed.operations.length) {
        return normalizePanelProposal(parsed as AiRulePatchProposal)
      }
      if (typeof parsed === 'string') {
        const nested = parseProposalFromRawResponse(parsed)
        if (nested) return nested
      }
    }
  }
  return null
}

function extractDisplayContent(raw?: string) {
  const text = String(raw || '').trim()
  if (!text) return ''
  const strippedSourceText = text.replace(/^来源\s*[:：].*$/m, '').trim()

  const attemptTexts = Array.from(
    new Set(
      [
        text,
        unwrapPanelEscapedJsonText(text),
        strippedSourceText,
        unwrapPanelEscapedJsonText(strippedSourceText),
      ].filter(Boolean),
    ),
  )

  for (const attemptText of attemptTexts) {
    const candidates = [attemptText, ...extractPanelBalancedJsonCandidates(attemptText)]

    for (const candidate of candidates) {
      const parsed = parseJsonCandidate(candidate)
      if (parsed?.content !== undefined) {
        return unwrapPanelEscapedJsonText(String(parsed.content))
      }
      if (typeof parsed === 'string' && parsed !== candidate) {
        const nested = extractDisplayContent(parsed)
        if (nested) return nested
      }
    }
  }

  return unwrapPanelEscapedJsonText(text)
}

function normalizeProposalDebugText(proposal?: AiRulePatchProposal | null, fallback?: string) {
  return proposal ? JSON.stringify(proposal, null, 2) : fallback
}

function recoverStoredMessageProposal(message: AiRuleMessage): AiRuleMessage {
  if (message.role !== 'assistant') return message
  const recoveredProposal =
    (message.proposal ? normalizePanelProposal(message.proposal) : null) ||
    parseDebugProposal(message.debug?.normalizedProposal) ||
    parseProposalFromRawResponse(message.debug?.rawModelResponse) ||
    parseProposalFromRawResponse(message.content)
  const displayContent = extractDisplayContent(message.content)

  if (!recoveredProposal) {
    return displayContent && displayContent !== message.content ? { ...message, content: displayContent } : message
  }

  const normalizedProposal = normalizeProposalDebugText(recoveredProposal, message.debug?.normalizedProposal)
  return {
    ...message,
    content: displayContent || message.content,
    proposal: recoveredProposal,
    debug: {
      ...(message.debug || {}),
      normalizedProposal,
    },
  }
}

function recoverStoredDebugRecord(record: AiRuleDebugRecord): AiRuleDebugRecord {
  const recoveredProposal =
    parseDebugProposal(record.normalizedProposal) ||
    parseProposalFromRawResponse(record.rawModelResponse)

  if (!recoveredProposal) return record

  return {
    ...record,
    normalizedProposal: normalizeProposalDebugText(recoveredProposal, record.normalizedProposal),
  }
}

function loadPanelWidth() {
  try {
    const raw = localStorage.getItem(WIDTH_STORAGE_KEY)
    const width = raw ? Number(raw) : DEFAULT_WIDTH
    if (Number.isFinite(width)) return Math.min(Math.max(width, MIN_WIDTH), MAX_WIDTH)
  } catch {}
  return DEFAULT_WIDTH
}

function summarizeUpload(file: AiRuleUploadedFile) {
  if (file.parsedJson?.nodes && file.parsedJson?.edges) {
    const nodeCount = Array.isArray(file.parsedJson.nodes) ? file.parsedJson.nodes.length : 0
    return `${file.name} / 鍥捐氨 ${nodeCount} 鑺傜偣`
  }
  if (file.parsedJson) return `${file.name} / 宸茶В鏋?JSON`
  return `${file.name} / 鏂囨湰`
}

const TEMPLATE_USAGE_ORDER =
  '建议使用顺序：先做审核类模板，再按需使用节点类模板。审核类用于查错，节点类用于补全具体节点。'

const BUILT_IN_PROMPT_TEMPLATES: PromptTemplateItem[] = [
  {
    key: 'global-reference-audit',
    title: '全局变量引用审核',
    description: '检查全图变量引用是否一致，重点核对 referenceBase、outputPath 与 $.field 的使用边界。',
    builtIn: true,
    content: `请审阅当前整张规则图谱的变量引用关系，只返回可执行 JSON proposal，不要输出 Markdown，不要只给解释。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

审核规则：
1. 同一表达式节点内，引用前面已经定义过的 key，必须使用 $.field
2. 跨节点引用，必须使用 referenceBase.field
3. referenceBase = outputPath || nodeId
4. 不允许臆造别名，例如 perf_output、score_cap
5. 不允许出现 $.outputPath.field
6. 如果当前写法还是 $nodeId.field，需要结合节点的 outputPath 或 referenceBase 判断应改成什么

输出要求：
- 逐条指出错误节点
- 指出错误表达式键
- 给出旧公式与新公式
- 只返回 updateExpressionValue operations`,
  },
  {
    key: 'upstream-downstream-name-audit',
    title: '上下游变量名一致性审核',
    description: '检查上下游节点字段是否同名同义，重点发现 position/post、group/team、sales_amount/sales_actual 这类混用。',
    builtIn: true,
    content: `请审核当前图谱上下游节点的变量命名一致性，只返回可执行 JSON proposal，不要输出 Markdown，不要只给解释。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

审核规则：
1. 检查同一业务含义是否出现多个英文变量名
2. 重点关注以下高频混用：
- position / post
- department / dept
- group / team
- sales_amount / sales_actual
- gross_profit / gross_profit_actual
3. 如果只是说明文字不一致，不要修改公式
4. 如果已经导致表达式引用错误，返回具体 updateExpressionValue

输出要求：
- 说明哪一组字段命名不一致
- 指出受影响节点
- 给出需要修改的表达式 proposal`,
  },
  {
    key: 'gorules-syntax-audit',
    title: 'GoRules 语法校验',
    description: '检查表达式是否符合 GoRules 语法，重点关注 if/and/min/$.field/referenceBase.field 的使用。',
    builtIn: true,
    content: `请审核当前图谱中的表达式语法是否符合 GoRules，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

语法规则：
1. 不支持 if(条件, 值1, 值2)，必须改成 条件 ? 值1 : 值2
2. 不支持 &&，必须改成 and
3. min() 必须写成 min([a, b])
4. 同节点前置变量引用必须写成 $.field
5. 跨节点引用必须写成 referenceBase.field
6. 不要在公式里混入 Markdown、中文说明或调试文字
7. 不要返回 JSON 之外的说明段落拼进 newValue

输出要求：
- 只返回 updateExpressionValue proposal
- 每条 operation 必须给出 oldValue 和 newValue`,
  },
  {
    key: 'redundant-path-audit',
    title: '多余路径引用错误审核',
    description: '检查路径引用是否冗余或嵌套错误，例如 $.sales_weight.sales_weight、sales_weight.field.field、错误的 outputPath 组合。',
    builtIn: true,
    content: `请审核当前图谱中的路径引用错误，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

重点检查：
1. 把 outputPath.field 错写成 $.outputPath.field
2. 把 $.field 错写成 outputPath.field
3. 路径重复或冗余，例如：
- $.sales_weight.sales_weight
- sales_weight.org_management_weight.org_management_weight
- sales_weight.field
4. referenceBase 选错导致跨节点引用指向错误
5. 当前节点自引用误写成 nodeId.field，而不是 $.field

输出要求：
- 指出节点 nodeId / nodeName
- 指出 expressionKey
- 给出旧公式
- 给出新公式
- 只返回 updateExpressionValue operations`,
  },
  {
    key: 'calculation-audit',
    title: '数据测算表达式审核',
    description: '检查测算类公式是否完整、可执行、可验算，避免半截公式、说明文字混入公式、路径引用不完整。',
    builtIn: true,
    content: `请审核当前图谱中的数据测算表达式，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

审核规则：
1. 检查公式是否完整，不能出现半截表达式
2. newValue 里不能混入“节点：”“旧公式：”“新公式：”之类说明文字
3. 检查引用路径是否正确：
- 同节点前置变量使用 $.field
- 跨节点字段使用 referenceBase.field
4. 检查 if / and / min([a, b]) 是否符合 GoRules 语法
5. 检查公式是否适合直接用于测算，不要只给解释结论

输出要求：
- 只返回 updateExpressionValue proposal`,
  },
  {
    key: 'weight-config-node',
    title: '绩效权重配置节点',
    description: '用于生成或补全绩效权重配置类决策表，按岗位、组别输出各考核项权重。',
    builtIn: true,
    content: `请为当前部门生成“绩效权重配置”类决策表节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 节点类型优先使用 addDecisionTableNode
2. 输入列优先使用 post、group
3. 输出列使用英文变量名，例如：
- sales_weight
- gross_profit_weight
- ab_product_weight
- x_product_weight
- org_management_weight
- supervisor_weight
4. 如果某岗位不参与某项考核，对应权重填 0，不要留空
5. 必须带上 decisionInputs、decisionOutputs、decisionRows

输出要求：
- 给出 nodeId、nodeName
- 每行规则都要完整
- 不要只输出说明文字`,
  },
  {
    key: 'sales-achievement-node',
    title: '销售额达成节点',
    description: '用于生成销售额达成率、封顶和加权得分相关表达式节点或决策表节点。',
    builtIn: true,
    content: `请生成“销售额达成”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 明确区分达成率、封顶值、最终评分
2. 公式必须符合 GoRules 语法
3. 当前节点前置变量使用 $.field
4. 跨节点字段使用 referenceBase.field
5. 如果需要权重，优先从绩效权重配置节点读取 sales_weight

输出要求：
- 直接返回 addExpressionNode 或 updateExpressionValue
- 给出完整 newValue，不要夹带解释文字`,
  },
  {
    key: 'gross-profit-node',
    title: '毛利综合达成节点',
    description: '用于生成毛利额达成、毛利率达成、综合毛利达成及对应评分节点。',
    builtIn: true,
    content: `请生成“毛利综合达成”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 如果规则里同时有毛利额达成率和毛利率达成率，要拆成清晰表达式
2. 如果没有毛利率目标，只保留毛利额达成逻辑
3. 公式必须符合 GoRules 语法
4. 同节点引用使用 $.field，跨节点引用使用 referenceBase.field

输出要求：
- 返回 addExpressionNode 或 updateExpressionValue
- 每个表达式键语义清晰`,
  },
  {
    key: 'ab-product-node',
    title: 'AB 品达成节点',
    description: '用于生成 AB 品、B 品、XB 品等相关达成率与评分节点。',
    builtIn: true,
    content: `请生成“AB 品达成”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 明确输入字段、目标字段和输出字段
2. 如果规则包含 XB 并入 B 品，要在公式或说明中体现
3. 输出键使用英文 snake_case
4. 公式必须符合 GoRules 语法

输出要求：
- 返回 addExpressionNode 或 updateExpressionValue
- 不要输出 Markdown 表格`,
  },
  {
    key: 'x-product-node',
    title: '新工业 X 品节点',
    description: '用于生成新工业 X 品达成率、完成率、提成分段相关节点。',
    builtIn: true,
    content: `请生成“新工业 X 品”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 区分销售达成、完成率、提成分段
2. 如果有分段提成，优先拆成清晰表达式或决策表
3. 公式必须符合 GoRules 语法
4. 同节点前置变量使用 $.field

输出要求：
- 返回 addExpressionNode、addDecisionTableNode 或 updateExpressionValue
- newValue 必须可直接执行`,
  },
  {
    key: 'org-management-node',
    title: '组织管理评分节点',
    description: '用于生成组织管理评分封顶、权重换算和最终得分节点。',
    builtIn: true,
    content: `请生成“组织管理评分”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 区分原始评分、封顶评分、最终加权分
2. 如果权重来自绩效权重配置节点，使用 referenceBase.org_management_weight
3. 封顶逻辑和加权逻辑分开表达，避免混成一条难维护公式
4. 公式必须符合 GoRules 语法

输出要求：
- 返回 addExpressionNode 或 updateExpressionValue
- 每个表达式键都要明确`,
  },
  {
    key: 'supervisor-score-node',
    title: '上级主管评分节点',
    description: '用于生成上级主管评分封顶、权重换算和最终得分节点。',
    builtIn: true,
    content: `请生成“上级主管评分”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 区分原始评分、封顶评分、最终加权分
2. 如果权重来自绩效权重配置节点，使用 referenceBase.supervisor_weight
3. 公式必须符合 GoRules 语法
4. 不要把中文说明拼进公式

输出要求：
- 返回 addExpressionNode 或 updateExpressionValue
- newValue 必须是可直接执行的公式`,
  },
  {
    key: 'performance-summary-node',
    title: '绩效汇总输出节点',
    description: '用于汇总各考核项得分、提成项和最终绩效输出。',
    builtIn: true,
    content: `请生成“绩效汇总输出”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 汇总前确认各上游节点输出键一致
2. 明确哪些字段是评分汇总，哪些字段是提成汇总
3. 如果涉及跨节点引用，必须使用 referenceBase.field
4. 同节点内部复用前置变量时使用 $.field

输出要求：
- 返回 addExpressionNode 或 updateExpressionValue
- 给出完整汇总公式`,
  },
  {
    key: 'special-commission-node',
    title: '特殊提成项节点',
    description: '用于生成活动 A 品、AB 品、B 品、OEM 等特殊提成项节点。',
    builtIn: true,
    content: `请生成“特殊提成项”相关节点，只返回可执行 JSON proposal。
返回格式必须是：
{"content":"...","proposal":{"summary":"...","operations":[...]}}

要求：
1. 区分不同品类提成项，不要把所有逻辑塞进一条超长公式
2. 固定比例优先用表达式，档位映射优先用决策表
3. 如果引用其他节点输出，使用 referenceBase.field
4. 公式必须符合 GoRules 语法

输出要求：
- 返回 addExpressionNode、addDecisionTableNode 或 updateExpressionValue
- 每个提成项单独命名清晰`,
  },
]

function loadCustomPromptTemplates(): PromptTemplateItem[] {
  try {
    const raw = localStorage.getItem(PROMPT_TEMPLATES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(item => item && typeof item === 'object')
      .map((item, index) => ({
        key: String(item.key || ('custom_' + index + '_' + Date.now())),
        title: String(item.title || '未命名模板'),
        description: String(item.description || ''),
        content: String(item.content || ''),
        builtIn: false,
      }))
  } catch {
    return []
  }
}

function loadPromptTemplateOverrides(): Record<string, Pick<PromptTemplateItem, 'title' | 'description' | 'content'>> {
  try {
    const raw = localStorage.getItem(PROMPT_TEMPLATE_OVERRIDES_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed
  } catch {
    return {}
  }
}

export const AiRuleAssistantPanel: React.FC<AiRuleAssistantPanelProps> = ({
  graph,
  graphId,
  graphName,
  department,
  departments = [],
  currentUserName,
  activeNode,
  onApplyGraph,
}) => {
  const [messages, setMessages] = useState<AiRuleMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [simulating, setSimulating] = useState(false)
  const loading = sending || simulating
  const [config, setConfig] = useState<MinimaxConfig>(loadMinimaxConfig())
  const [uploads, setUploads] = useState<AiRuleUploadedFile[]>([])
  const [backendData, setBackendData] = useState<{
    source?: 'backend' | 'mock'
    departments: string[]
    staff: Array<Record<string, any>>
    metrics: Array<Record<string, any>>
    targets: Array<Record<string, any>>
  } | null>(null)
  const [backendLoading, setBackendLoading] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [panelWidth, setPanelWidth] = useState(loadPanelWidth())
  const [isResizing, setIsResizing] = useState(false)
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionStart, setMentionStart] = useState<number | null>(null)
  const [selectedMentions, setSelectedMentions] = useState<Array<{ id: string; name: string; type: string; summary: string; detail?: any }>>([])
  const [confirmationDrafts, setConfirmationDrafts] = useState<Record<string, Record<string, string>>>({})
  const [pendingTask, setPendingTask] = useState<AiRulePendingTask | null>(null)
  const [debugRecords, setDebugRecords] = useState<AiRuleDebugRecord[]>([])
  const [templatePanelOpen, setTemplatePanelOpen] = useState(false)
  const [customTemplates, setCustomTemplates] = useState<PromptTemplateItem[]>(loadCustomPromptTemplates())
  const [templateOverrides, setTemplateOverrides] = useState<Record<string, Pick<PromptTemplateItem, 'title' | 'description' | 'content'>>>(loadPromptTemplateOverrides())
  const [expandedTemplateKeys, setExpandedTemplateKeys] = useState<string[]>([])
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false)
  const [editingTemplateKey, setEditingTemplateKey] = useState<string | null>(null)
  const [templateForm, setTemplateForm] = useState({
    title: '',
    description: '',
    content: '',
  })
  const inputRef = useRef<any>(null)

  useEffect(() => {
    const state = loadAiConversationState(graphId)
    setMessages((state.messages || []).map(recoverStoredMessageProposal))
    setUploads(state.uploads || [])
    setConfirmationDrafts(state.confirmationDrafts || {})
    setPendingTask(state.pendingTask || null)
    setDebugRecords((state.debugRecords || []).map(recoverStoredDebugRecord))
  }, [graphId])

  useEffect(() => {
    try {
      saveAiConversationState(graphId, {
        graphId,
        messages,
        uploads,
        confirmationDrafts,
        pendingTask,
        debugRecords,
      })
    } catch (error) {
      console.error('saveAiConversationState failed', error)
    }
  }, [graphId, messages, uploads, confirmationDrafts, pendingTask, debugRecords])

  useEffect(() => {
    void handleReadBackendData()
  }, [department])

  useEffect(() => {
    localStorage.setItem(WIDTH_STORAGE_KEY, String(panelWidth))
  }, [panelWidth])

  useEffect(() => {
    localStorage.setItem(PROMPT_TEMPLATES_STORAGE_KEY, JSON.stringify(customTemplates))
  }, [customTemplates])

  useEffect(() => {
    localStorage.setItem(PROMPT_TEMPLATE_OVERRIDES_STORAGE_KEY, JSON.stringify(templateOverrides))
  }, [templateOverrides])

  const contextSummary = useMemo(
    () => [
      '当前规则：' + (graphName || '未命名规则'),
      '节点数：' + (graph.nodes?.length || 0),
      activeNode ? '当前节点：' + activeNode.name : '',
      department ? '部门：' + department : '部门：未指定',
      '已上传文件：' + uploads.length,
    ],
    [activeNode, department, graph.nodes?.length, graphName, uploads.length],
  )

    const nodeOptions = useMemo(
    () =>
      (graph.nodes || [])
        .map(node => ({
          id: node.id,
          name: node.name || node.id,
          type: node.type,
          summary:
            node.type === 'decisionTableNode'
              ? `决策表 ${((node.content?.rules || []).length)} 行`
              : node.type === 'expressionNode'
                ? `表达式 ${((node.content?.expressions || []).length)} 条`
                : node.type,
          detail:
            node.type === 'decisionTableNode'
              ? {
                  inputs: (node.content?.inputs || []).map((item: any) => item.field || item.name),
                  outputs: (node.content?.outputs || []).map((item: any) => item.field || item.name),
                  rules: (node.content?.rules || []).slice(0, 20),
                }
              : node.type === 'expressionNode'
                ? {
                    expressions: (node.content?.expressions || []).slice(0, 20),
                  }
                : node.content,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')),
    [graph.nodes],
  )

  const promptTemplates = useMemo(
    () => [
      ...BUILT_IN_PROMPT_TEMPLATES.map(template => ({
        ...template,
        ...(templateOverrides[template.key] || {}),
      })),
      ...customTemplates,
    ],
    [customTemplates, templateOverrides],
  )

  const filteredNodeOptions = useMemo(() => {
    if (mentionQuery === null) return []
    const query = mentionQuery.trim().toLowerCase()
    return nodeOptions
      .filter(option => !query || option.name.toLowerCase().includes(query))
      .slice(0, 8)
  }, [mentionQuery, nodeOptions])

  const handleReadBackendData = async () => {
    setBackendLoading(true)
    try {
      const data = await readAssistantBackendData(department, config.backendBaseUrl)
      setBackendData(data)
      const summary =
        (data.source === 'mock' ? '已回退到 mock 数据' : '后台读取成功') +
        '：部门 ' +
        data.departments.length +
        ' / 人员 ' +
        data.staff.length +
        ' / 指标 ' +
        data.metrics.length +
        ' / 目标 ' +
        data.targets.length +
        '；完整图谱上下文已注入'
      setConnectionStatus({ type: 'success', message: summary })
      message.success('已读取数据')
    } catch (error: any) {
      const errorMessage = error?.message || '读取后台数据失败'
      setConnectionStatus({ type: 'error', message: errorMessage })
      message.error(errorMessage)
    } finally {
      setBackendLoading(false)
    }
  }

  const requestAssistant = async (
    prompt: string,
    appendUser = true,
    overrideMentions?: Array<{ id: string; name: string; type: string; summary: string; detail?: any }>,
    pendingTask?: AiRulePendingTask | null,
  ) => {
    if (!prompt || loading) return
    const historyBase = messages.slice(-12).map(item => ({ role: item.role, content: item.content }))
    const nextHistory = appendUser ? [...historyBase, { role: 'user' as const, content: prompt }] : historyBase
    if (appendUser) {
      const userMessage = createMessage('user', prompt)
      setMessages(prev => [...prev, userMessage])
    }
    const isSimulatePrompt = prompt.includes('[RULE_SIMULATION_TRIGGER]')
    if (isSimulatePrompt) {
      setSimulating(true)
    } else {
      setSending(true)
    }

      try {
        const reply = await askRuleAssistant(
          prompt,
          {
          graph,
          graphName,
          graphId,
          department,
          graphContextReady: Array.isArray(graph?.nodes) && graph.nodes.length > 0,
          currentUserName,
          activeNode,
          departments: backendData?.departments || departments,
          staff: backendData?.staff || [],
          metrics: backendData?.metrics || [],
          targets: backendData?.targets || [],
            uploads,
            chatHistory: nextHistory,
            mentionedNodes: overrideMentions || selectedMentions,
            pendingTask: pendingTask || null,
          },
          config,
        )

        const nextPendingTask =
          reply.pendingTask ||
          (reply.confirmation
            ? {
                taskId: 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
                originalInstruction: pendingTask?.originalInstruction || prompt,
                confirmation: reply.confirmation,
                confirmationValues: pendingTask?.confirmationValues || {},
              }
            : null)
        const rawResolvedProposal =
          reply.proposal ||
          parseDebugProposal(reply.debug?.normalizedProposal) ||
          parseProposalFromRawResponse(reply.debug?.rawModelResponse)
        const resolvedProposal = rawResolvedProposal ? normalizePanelProposal(rawResolvedProposal) : null
        const normalizedProposalText =
          resolvedProposal ? JSON.stringify(resolvedProposal, null, 2) : reply.debug?.normalizedProposal
        const nextDebug = resolvedProposal
          ? {
              ...(reply.debug || {}),
              normalizedProposal: normalizedProposalText,
            }
          : reply.debug
        const nextDebugRecord: AiRuleDebugRecord = {
          id: 'debug_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
          createdAt: new Date().toISOString(),
          graphId: graphId || null,
          graphName,
          department: department || null,
          activeNode: activeNode || null,
          pendingTask: nextPendingTask,
          instruction: prompt,
          source: reply.source || 'minimax',
          requestInstruction: reply.debug?.requestInstruction,
          requestPayload: reply.debug?.requestPayload,
          rawModelResponse: reply.debug?.rawModelResponse,
          normalizedProposal: normalizedProposalText,
        }
        setPendingTask(nextPendingTask)
        setDebugRecords(prev => [...prev.slice(-49), nextDebugRecord])
        const assistantContent = isSimulatePrompt
          ? String(reply.content || '')
          : extractDisplayContent(reply.content) || reply.content
        setMessages(prev => [
          ...prev,
          createMessage(
            'assistant',
            assistantContent,
            resolvedProposal,
            reply.candidates,
            reply.source,
            nextDebug,
            reply.confirmation,
            nextPendingTask,
          ),
        ])
      } catch (error: any) {
        setMessages(prev => [...prev, createMessage('assistant', error?.message || 'AI 助手调用失败', null, undefined, 'mock')])
      } finally {
        setSending(false)
        setSimulating(false)
      }
  }

  const handleSend = async (overridePrompt?: string) => {
      const prompt = (overridePrompt ?? draft).trim()
      if (!prompt || loading) return
      setDraft('')
      setPendingTask(null)
      await requestAssistant(prompt, true)
    }

  const handleAutoSimulate = async () => {
    if (loading) return
    const hasExcelRule = uploads.some(file => file.parsedJson?.kind === 'excel')
    if (!hasExcelRule) {
      message.error('未上传 Excel 规则文件，不能执行智能测算。智能测算必须依据 Excel 自然语言规则生成和验算。')
      return
    }

    const SIMULATE_PROMPT = `[RULE_SIMULATION_TRIGGER]
【规则智能测算指令】
请基于当前图谱结构以及用户上传的 Excel 业务规则，生成一套用于测试当前规则图谱的输入数据，并按 Excel 中的自然语言规则给出中文解释、演算步骤和期望结果。

注意：
1. 测算的依据是 Excel 中的自然语言业务规则，不是去复述图谱公式。
2. 你需要用 Excel 规则去验证图谱是否算对，而不是反过来照着图谱公式抄结果。
3. 如果 Excel 规则不足以支撑测算，请直接说明缺少哪些规则，不要编造。

返回格式必须是标准 JSON：
{
  "content": "中文说明",
  "proposal": {
    "summary": "一句话总结",
    "operations": [
      {
        "type": "generateMockInput",
        "nodeId": "输入节点id",
        "scenario": "场景名称",
        "mockInput": {
          "field_a": 1
        }
      }
    ]
  }
}

强制要求：
1. 输入 JSON 只能放在 proposal.operations[0].mockInput 中，不要放在 mockData、inputData、testData、inputJson、jsonData 或 content 里。
2. content 中必须包含：
- 【测试数据中文解释】
- 【规则演算步骤】
- 【期望最终结果】
3. mockInput 必须是可直接复制、可被 JSON.parse 解析的标准 JSON 对象。
4. mockInput 的字段名必须使用当前图谱输入节点或表达式依赖的英文变量名。
5. 不要返回 Markdown 代码块。`

    setPendingTask(null)
    await requestAssistant(SIMULATE_PROMPT, true)
  }

  const updateMentionState = (value: string, caretPosition: number | null) => {
    if (caretPosition === null || caretPosition === undefined) {
      setMentionQuery(null)
      setMentionStart(null)
      return
    }

    const textBeforeCaret = value.slice(0, caretPosition)
    const atIndex = textBeforeCaret.lastIndexOf('@')
    if (atIndex < 0) {
      setMentionQuery(null)
      setMentionStart(null)
      return
    }

    const textAfterAt = textBeforeCaret.slice(atIndex + 1)
    if (/\s/.test(textAfterAt)) {
      setMentionQuery(null)
      setMentionStart(null)
      return
    }

    setMentionQuery(textAfterAt)
    setMentionStart(atIndex)
  }

  const handleDraftChange = (value: string, caretPosition: number | null) => {
    setDraft(value)
    updateMentionState(value, caretPosition)
      setSelectedMentions(prev => prev.filter(item => value.includes('@' + item.name)))
  }

  const insertNodeMention = (node: { id: string; name: string; type: string; summary: string; detail?: any }) => {
    if (mentionStart === null) return
    const textarea = inputRef.current?.resizableTextArea?.textArea as HTMLTextAreaElement | undefined
    const caret = textarea?.selectionStart ?? draft.length
      const nextValue = draft.slice(0, mentionStart) + '@' + node.name + ' ' + draft.slice(caret)
    setDraft(nextValue)
    setMentionQuery(null)
    setMentionStart(null)
    setSelectedMentions(prev => (prev.some(item => item.id === node.id) ? prev : [...prev, node]))

    requestAnimationFrame(() => {
      const nextCaret = mentionStart + node.name.length + 2
      textarea?.focus()
      textarea?.setSelectionRange(nextCaret, nextCaret)
    })
  }

  const buildPromptFromCandidate = (candidate: AiRulePatchCandidate, sourcePrompt: string) => {
    const valueMatch = sourcePrompt.match(/([0-9]+(?:\.[0-9]+)?)/g)
    const nextValue = valueMatch?.[valueMatch.length - 1] || ''
    if (candidate.rowIndex !== undefined && candidate.outputField) {
      return '把“' + candidate.nodeName + '”第 ' + (candidate.rowIndex + 1) + ' 行的“' + candidate.outputField + '”' + (nextValue ? '改成' + nextValue : '修改')
    }
    return '把“' + candidate.nodeName + '”' + (nextValue ? '改成' + nextValue : '修改')
  }

  const handleApplyProposal = (proposal: AiRulePatchProposal | null | undefined) => {
    if (!proposal) return
    const nextGraph = applyRulePatchToGraph(graph, proposal)
    if (JSON.stringify(nextGraph) === JSON.stringify(graph)) {
      message.error('应用失败：没有匹配到可修改的节点内容')
      return
    }
    onApplyGraph(nextGraph, proposal.summary, {
      nodeNames: extractProposalNodeNames(proposal),
      operationTypes: proposal.operations.map(operation => operation.type),
    })
  }

  const handleConfirmCard = async (messageId: string, confirmation: NonNullable<AiRuleMessage['confirmation']>) => {
    const values = confirmationDrafts[messageId] || {}
    const missingField = confirmation.fields.find(field => field.required !== false && !String(values[field.key] || '').trim())
    if (missingField) {
      message.error('请填写：' + missingField.label)
      return
    }
    const targetMessage = messages.find(item => item.id === messageId)
    const targetIndex = messages.findIndex(item => item.id === messageId)
    const fallbackInstruction =
      targetIndex > 0
        ? [...messages.slice(0, targetIndex)].reverse().find(item => item.role === 'user')?.content?.trim() || ''
        : ''
    const pendingTask = targetMessage?.pendingTask
    const originalInstruction = pendingTask?.originalInstruction || fallbackInstruction
    if (!originalInstruction) {
      message.error('缺少原始任务上下文，无法继续确认')
      return
    }
    const confirmationValues = Object.fromEntries(
      confirmation.fields.map(field => [field.key, field.inputType === 'number' ? Number(values[field.key]) : String(values[field.key] || '')]),
    )
    const nextPendingTask: AiRulePendingTask = {
      ...(pendingTask || {
        taskId: 'task_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        originalInstruction,
      }),
      originalInstruction,
      confirmation,
      confirmationValues: {
        ...(pendingTask?.confirmationValues || {}),
        ...confirmationValues,
      },
    }
    setPendingTask(nextPendingTask)
    await requestAssistant(originalInstruction, false, undefined, nextPendingTask)
  }

  const handleUpload = async (file: File) => {
    try {
      const uploaded = await readUploadedFile(file)
      setUploads(prev => [...prev, uploaded])
      message.success('已上传 ' + file.name)
    } catch (error: any) {
      message.error(error?.message || '文件读取失败')
    }
    return false
  }

  const insertTemplateToDraft = (content: string) => {
    setDraft(prev => (prev ? prev + '\n\n' + content : content))
    setTemplatePanelOpen(false)
    requestAnimationFrame(() => {
      inputRef.current?.focus?.()
    })
  }

  const openCreateTemplateEditor = () => {
    setEditingTemplateKey(null)
    setTemplateForm({
      title: '',
      description: '',
      content: '',
    })
    setTemplateEditorOpen(true)
  }

  const openEditTemplateEditor = (template: PromptTemplateItem) => {
    setEditingTemplateKey(template.key)
    setTemplateForm({
      title: template.title,
      description: template.description,
      content: template.content,
    })
    setTemplateEditorOpen(true)
  }

  const saveTemplate = () => {
    const title = templateForm.title.trim()
    const description = templateForm.description.trim()
    const content = templateForm.content.trim()
    if (!title || !content) {
      message.error('模板名称和提示词内容不能为空')
      return
    }

    if (editingTemplateKey) {
      if (BUILT_IN_PROMPT_TEMPLATES.some(template => template.key === editingTemplateKey)) {
        setTemplateOverrides(prev => ({
          ...prev,
          [editingTemplateKey]: {
            title,
            description,
            content,
          },
        }))
      } else {
        setCustomTemplates(prev =>
          prev.map(template =>
            template.key === editingTemplateKey
              ? {
                  ...template,
                  title,
                  description,
                  content,
                }
              : template,
          ),
        )
      }
      setExpandedTemplateKeys(prev => (prev.includes(editingTemplateKey) ? prev : [...prev, editingTemplateKey]))
    } else {
      const nextTemplate: PromptTemplateItem = {
        key: 'custom_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
        title,
        description,
        content,
        builtIn: false,
      }
      setCustomTemplates(prev => [nextTemplate, ...prev])
      setExpandedTemplateKeys(prev => [nextTemplate.key, ...prev.filter(key => key !== nextTemplate.key)])
    }

    setTemplateEditorOpen(false)
    message.success('模板已保存')
  }

  const removeTemplate = (templateKey: string) => {
    setCustomTemplates(prev => prev.filter(template => template.key !== templateKey))
    setExpandedTemplateKeys(prev => prev.filter(key => key !== templateKey))
  }

  const toggleTemplateExpanded = (templateKey: string) => {
    setExpandedTemplateKeys(prev =>
      prev.includes(templateKey)
        ? prev.filter(key => key !== templateKey)
        : [...prev, templateKey],
    )
  }

  const startResize = (event: React.MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsResizing(true)
    const startX = event.clientX
    const startWidth = panelWidth

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const nextWidth = Math.min(Math.max(startWidth - (moveEvent.clientX - startX), MIN_WIDTH), MAX_WIDTH)
      setPanelWidth(nextWidth)
    }

    const handleMouseUp = () => {
      setIsResizing(false)
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  return (
    <div className="relative h-full" style={{ width: panelWidth }}>
      <button
        type="button"
        className="absolute right-full top-1/2 z-30 -translate-y-1/2 rounded-l-lg rounded-r-none border border-gray-200 border-r-0 bg-white px-2 py-3 text-[12px] text-gray-600 shadow-sm hover:bg-[#F6F6FD]"
        onClick={() => setTemplatePanelOpen(prev => !prev)}
      >
        <div className="flex flex-col items-center gap-1">
          <FileTextOutlined />
          <span className="text-[11px] leading-3 text-center">
            提<br />示<br />词<br />模<br />板
          </span>
        </div>
      </button>
      {templatePanelOpen && (
        <div className="absolute right-full top-0 bottom-0 z-20 flex w-[460px] flex-col border border-gray-200 bg-white shadow-xl">
          <div className="sticky top-0 z-10 border-b border-gray-200 bg-white px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm font-semibold text-gray-900">提示词模板</div>
              <Button size="small" type="primary" className="bg-[#4E47DD]" icon={<PlusOutlined />} onClick={openCreateTemplateEditor}>
                新增
              </Button>
            </div>
            <div className="mt-1 text-[11px] text-gray-400">{TEMPLATE_USAGE_ORDER}</div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 space-y-3">
            {promptTemplates.map(template => {
              const expanded = expandedTemplateKeys.includes(template.key)
              return (
                <div key={template.key} className="rounded-xl border border-gray-200 bg-[#FCFCFF]">
                  <button
                    type="button"
                    className="flex w-full items-start justify-between gap-3 px-3 py-3 text-left"
                    onClick={() => toggleTemplateExpanded(template.key)}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-gray-800">{template.title}</div>
                      <div className="mt-1 text-[11px] leading-5 text-gray-400">{template.description}</div>
                    </div>
                    <div className="shrink-0 text-xs text-gray-400">{expanded ? '收起' : '展开'}</div>
                  </button>
                  {expanded && (
                    <div className="border-t border-gray-200 px-3 py-3 space-y-2">
                      <div className="flex items-center justify-end gap-2">
                        <Button size="small" onClick={() => openEditTemplateEditor(template)}>
                          编辑
                        </Button>
                        {!template.builtIn && (
                          <Button size="small" danger onClick={() => removeTemplate(template.key)}>
                            删除
                          </Button>
                        )}
                        <Button size="small" type="primary" className="bg-[#4E47DD]" onClick={() => insertTemplateToDraft(template.content)}>
                          插入输入框
                        </Button>
                      </div>
                      <Input.TextArea value={template.content} autoSize={{ minRows: 6, maxRows: 16 }} readOnly />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
      <div
        onMouseDown={startResize}
        className="absolute left-0 top-0 bottom-0 w-2 -translate-x-1/2 cursor-col-resize z-20 flex items-center justify-center"
      >
          <div className={'h-16 w-1 rounded-full ' + (isResizing ? 'bg-[#4E47DD]' : 'bg-gray-300 hover:bg-gray-400')} />
      </div>

      <div className="h-full flex flex-col border-l border-gray-200 bg-[#FCFCFF]">
        <div className="h-14 px-4 flex items-center justify-between border-b border-gray-200 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#F0EEFA] text-[#4E47DD] flex items-center justify-center shrink-0">
              <RobotOutlined />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-gray-900">AI 规则助手</div>
              <div className="text-xs text-gray-500 truncate">
                {config.apiKey && config.baseUrl ? 'Minimax / ' + config.model : '模型未配置'}
              </div>
            </div>
          </div>
          <Space size={8}>
            <Button size="small" icon={<DatabaseOutlined />} loading={backendLoading} onClick={handleReadBackendData}>
              读取数据
            </Button>
            <Button
              size="small"
              icon={<SettingOutlined />}
              onClick={() => {
                window.location.hash = '#layer2_config_constant'
              }}
            >
                AI设置
              </Button>
          </Space>
        </div>

        <div className="px-4 py-3 border-b border-gray-200 bg-white space-y-2">
          {connectionStatus && <Alert type={connectionStatus.type} showIcon title={connectionStatus.message} />}
          <div className="flex flex-wrap gap-2">
            {contextSummary.map(item => (
              <Tag key={item} className="m-0 px-2 py-1 rounded-full bg-[#F6F6FD] border-[#E2E1F8] text-gray-700">
                {item}
              </Tag>
            ))}
          </div>
          {backendData ? (
            <div className="text-xs text-gray-500">
              已加载 {backendData.source === 'mock' ? 'mock' : '后台'} 上下文：部门 {backendData.departments.length} / 人员 {backendData.staff.length} / 指标 {backendData.metrics.length} / 目标 {backendData.targets.length}
            </div>
          ) : (
            <div className="text-xs text-gray-500">当前还没有读取数据，问答会优先使用当前图谱和上传文件。</div>
          )}
          {activeNode && <div className="text-xs text-[#4E47DD]">当前打开节点已注入 AI：{activeNode.summary}</div>}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {messages.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="可以直接提问规则逻辑，或描述要修改的节点、岗位、分组和目标值。" />
          ) : (
            messages.map((item, index) => (
              <div
                key={item.id}
                className={
                  'rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ' +
                  (item.role === 'user'
                    ? 'ml-8 bg-[#4E47DD] text-white'
                    : 'mr-4 bg-white border border-gray-200 text-gray-800')
                }
              >
                {(() => {
                  if (item.role !== 'assistant') {
                    if (item.content.includes('[RULE_SIMULATION_TRIGGER]')) {
                      return (
                        <div className="flex items-center gap-1.5 font-medium py-0.5 text-white/95">
                          <PlayCircleOutlined /> 开始规则智能测算分析
                        </div>
                      )
                    }
                    return <div>{item.content}</div>
                  }

                  const isSimulate = isSimulateMessage(item, messages)
                  const content = item.content.trim()
                  const simulateSource = String(item.debug?.rawModelResponse || item.content || '').trim()

                  if (isSimulate) {
                    const parsedPayload = parseSimulatePayload(simulateSource) || parseSimulatePayload(content)
                    if (parsedPayload) {
                      const { jsonStr, remainText } = parsedPayload

                      const handleCopy = () => {
                        void navigator.clipboard.writeText(jsonStr)
                        message.success('已复制测试数据，请粘贴到右侧 Simulator 中验算。')
                      }

                      const parsedSimulate = parseSimulationSections(remainText)

                      return (
                        <div className="space-y-4">
                          {/* 1. 输入 JSON */}
                          <div className="rounded-xl border border-[#E2E1F8] bg-[#F7F6FF] p-3 space-y-2">
                            <div className="flex items-center justify-between border-b border-[#E2E1F8]/60 pb-1.5">
                              <span className="text-[11px] font-semibold text-[#4E47DD] flex items-center gap-1.5">
                                <PlayCircleOutlined /> 输入 JSON
                              </span>
                              <Button
                                size="small"
                                type="text"
                                className="text-[#4E47DD] hover:text-[#3B34B3] flex items-center gap-1 text-[11px] p-0 h-auto font-medium"
                                icon={<CopyOutlined className="text-xs" />}
                                onClick={handleCopy}
                              >
                                复制数据
                              </Button>
                            </div>
                            <pre className="text-xs font-mono overflow-x-auto text-gray-800 break-all p-2 bg-white/70 rounded-lg max-h-48">
                              {jsonStr}
                            </pre>
                          </div>

                          {/* 2. 输入中文解释 */}
                          {parsedSimulate.introText && (
                            <div className="rounded-xl border border-gray-200 bg-[#F8F9FA] p-3 space-y-1.5">
                              <div className="text-[11px] font-semibold text-gray-700">输入中文解释</div>
                              <div className="text-xs text-gray-600 leading-relaxed whitespace-pre-wrap">
                                {parsedSimulate.introText}
                              </div>
                            </div>
                          )}

                          {/* 3. Excel 规则验算 */}
                          {(parsedSimulate.expectedResult || parsedSimulate.steps.length > 0) && (
                            <div className="rounded-xl border border-[#D6E4FF] bg-[#F8FBFF] p-3 space-y-3">
                              <div className="text-[11px] font-semibold text-[#1677FF]">Excel 规则验算</div>
                              {parsedSimulate.expectedResult && (
                                <div className="rounded-xl border border-[#D1F2D9] bg-[#F4FDF7] p-3 space-y-1.5">
                                  <div className="text-[11px] font-semibold text-[#22C55E] flex items-center gap-1.5">
                                    🎯 期望最终输出
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {parsedSimulate.expectedResult
                                      .split(/\n+/)
                                      .flatMap(line => line.split(/[，,]/))
                                      .map((item, idx) => {
                                      const trimmed = item.trim()
                                      if (!trimmed) return null
                                      return (
                                        <span key={idx} className="inline-block text-[11px] px-2 py-0.5 rounded border border-[#D1F2D9] bg-white text-gray-700 font-mono">
                                          {trimmed}
                                        </span>
                                      )
                                    })}
                                  </div>
                                </div>
                              )}

                              {parsedSimulate.steps.length > 0 && (
                                <div className="space-y-2">
                                  <div className="text-[11px] font-semibold text-gray-700">规则演算步骤</div>
                                  <div className="space-y-2">
                                {parsedSimulate.steps.map((step, idx) => (
                                  <div key={idx} className="rounded-xl border border-gray-100 bg-[#FCFCFD]/50 p-3 shadow-sm space-y-2 overflow-hidden">
                                    <div className="inline-flex max-w-full items-center rounded bg-[#F0EEFA] px-2 py-1 text-[10px] font-bold text-[#4E47DD] break-words whitespace-normal leading-4">
                                      {step.title.replace(/[:：]/g, '')}
                                    </div>
                                    <div className="min-w-0 space-y-1">
                                      {step.content.split('\n').map((line, lIdx) => {
                                        const trimmedLine = line.trim()
                                        if (!trimmedLine) return null
                                        const isFormula = trimmedLine.includes('=') && /[\d+\-*/]/.test(trimmedLine)
                                        if (isFormula) {
                                          return (
                                            <code key={lIdx} className="block w-full overflow-x-auto whitespace-pre-wrap break-words bg-gray-50 border border-gray-100 rounded px-2 py-1 text-xs font-mono text-[#D23F57] my-1 leading-6">
                                              {trimmedLine}
                                            </code>
                                          )
                                        }
                                        return (
                                          <div key={lIdx} className="text-xs text-gray-600 leading-6 whitespace-pre-wrap break-words">
                                            {trimmedLine}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    }
                  }

                  return <div>{item.content}</div>
                })()}
                {item.role === 'assistant' && item.source && (
                  <div className="mt-2 text-[11px] text-gray-400">来源: {item.source}</div>
                )}

                {item.candidates && item.candidates.length > 0 && !item.proposal && !isSimulateMessage(item, messages) && (
                  <div className="mt-3 space-y-2">
                    {item.candidates.map(candidate => (
                      <button
                        key={item.id + '_' + candidate.nodeId + '_' + (candidate.rowIndex ?? 'node')}
                        type="button"
                        className="w-full text-left rounded-lg border border-[#E4E1FF] bg-[#F8F8FF] px-2.5 py-2 hover:border-[#4E47DD]"
                        onClick={() => {
                          const sourcePrompt = messages.filter(message => message.role === 'user').at(-1)?.content || ''
                          const text =
                            candidate.rowIndex !== undefined
                              ? '把“' + candidate.nodeName + '”第 ' + (candidate.rowIndex + 1) + ' 行的“' + (candidate.outputField || '') + '”修改'
                              : '修改“' + candidate.nodeName + '”'
                          const selectedNode = nodeOptions.find(node => node.id === candidate.nodeId)
                          const nextMentions =
                            selectedNode && !selectedMentions.some(item => item.id === selectedNode.id)
                              ? [...selectedMentions, selectedNode]
                              : selectedMentions
                          if (selectedNode) setSelectedMentions(nextMentions)
                          void requestAssistant(buildPromptFromCandidate(candidate, sourcePrompt || text), false, nextMentions)
                        }}
                      >
                        <div className="text-[12px] font-medium text-gray-800 break-all">{candidate.nodeName}</div>
                        <div className="text-[11px] text-gray-500">{candidate.matchReason}</div>
                      </button>
                    ))}
                  </div>
                )}

                {item.proposal && !isSimulateMessage(item, messages) && (
                  <div className="mt-3 rounded-xl bg-[#F8F8FF] border border-[#E4E1FF] p-3">
                    <div className="text-xs font-medium text-gray-800">{item.proposal.summary}</div>
                    <div className="mt-2 space-y-1">
                      {item.proposal.operations.map((operation, index) => (
                        <div key={item.id + '_' + index} className="text-xs text-gray-500">
                          {operation.type === 'generateMockInput' && (
                            <div className="space-y-2 rounded border border-[#E4E1FF] bg-white/80 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="font-medium text-gray-800">测试输入 JSON</div>
                                <Button
                                  size="small"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(JSON.stringify(operation.mockInput || {}, null, 2))
                                    message.success('已复制 Mock Input')
                                  }}
                                >
                                  复制数据
                                </Button>
                              </div>
                              {operation.scenario && <div>场景: {operation.scenario}</div>}
                              <pre className="overflow-x-auto rounded bg-[#F7F6FF] p-2 text-[11px] text-gray-700 whitespace-pre-wrap break-all">
                                {JSON.stringify(operation.mockInput || {}, null, 2)}
                              </pre>
                            </div>
                          )}
                          {operation.type === 'updateDecisionTableCell' && (
                            <div className="space-y-1">
                              <div>节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              <div>字段: {operation.field} {'->'} {operation.newValue}</div>
                              {operation.rowIndex !== undefined && <div>目标行: 第 {(operation.rowIndex || 0) + 1} 行</div>}
                              {operation.rowMatch && Object.keys(operation.rowMatch).length > 0 && (
                                <div>匹配条件: {Object.entries(operation.rowMatch).map(([key, value]) => String(key) + '=' + String(value)).join('；')}</div>
                              )}
                            </div>
                          )}
                          {operation.type === 'updateExpressionValue' && (
                            <div className="space-y-1">
                              <div>节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              <div>表达式键: {operation.expressionKey || operation.field}</div>
                              <div className="break-all text-gray-400">旧公式: {operation.oldValue}</div>
                              <div className="break-all text-[#4E47DD]">新公式: {operation.newValue}</div>
                            </div>
                          )}
                          {operation.type === 'renameNode' && (
                            <span>{operation.oldName} {'->'} {operation.newName}</span>
                          )}
                          {operation.type === 'updateSwitchStatements' && (
                            <div className="space-y-1">
                              <div>节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              <div>分支数: {operation.newStatements?.length || 0}</div>
                              {(operation.newStatements || []).map((statement, statementIndex) => (
                                <div key={item.id + '_' + index + '_' + statementIndex} className="break-all">
                                  分支 {statementIndex + 1}: {statement.condition} {'->'} {statement.id}
                                </div>
                              ))}
                            </div>
                          )}
                          {operation.type === 'addExpressionNode' && (
                            <div className="space-y-1">
                              <div>新增表达式节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              {operation.position && <div>位置: ({operation.position.x}, {operation.position.y})</div>}
                              {operation.description && <div>说明: {operation.description}</div>}
                              {(operation.expressions || []).map((expression, expressionIndex) => (
                                <div key={item.id + '_' + index + '_' + expressionIndex} className="break-all">
                                  {(expression.label ? expression.label + ' / ' : '') + expression.key}: {expression.value}
                                </div>
                              ))}
                            </div>
                          )}
                          {operation.type === 'addFunctionNode' && (
                            <div className="space-y-1">
                              <div>新增函数节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              {operation.position && <div>位置: ({operation.position.x}, {operation.position.y})</div>}
                              {operation.description && <div>说明: {operation.description}</div>}
                              <div className="break-all text-[#4E47DD]">源码: {operation.source}</div>
                            </div>
                          )}
                          {operation.type === 'addDecisionTableNode' && (
                            <div className="space-y-1">
                              <div>新增决策表节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              {operation.position && <div>位置: ({operation.position.x}, {operation.position.y})</div>}
                              {operation.description && <div>说明: {operation.description}</div>}
                              <div>输出字段: {operation.outputField || '-'}</div>
                              {Array.isArray(operation.decisionInputs) && operation.decisionInputs.length > 0 && (
                                <div>输入字段: {operation.decisionInputs.map(entry => entry.label ? entry.label + ' / ' + entry.key : entry.key).join('；')}</div>
                              )}
                              {Array.isArray(operation.decisionOutputs) && operation.decisionOutputs.length > 0 && (
                                <div>输出定义: {operation.decisionOutputs.map(entry => entry.label ? entry.label + ' / ' + entry.key : entry.key).join('；')}</div>
                              )}
                              <div>规则行数: {(operation.decisionRows || []).length}</div>
                              {(operation.decisionRows || []).slice(0, 3).map((row, rowIndex) => (
                                <div key={item.id + '_' + index + '_dt_' + rowIndex} className="rounded border border-[#E4E1FF] bg-white/70 p-2">
                                  <div>第 {rowIndex + 1} 行条件: {Object.keys(row.conditions || {}).length ? Object.entries(row.conditions || {}).map(([key, value]) => String(key) + '=' + String(value)).join('；') : '无条件'}</div>
                                  <div>第 {rowIndex + 1} 行结果: {Object.keys(row.fields || {}).length ? Object.entries(row.fields || {}).map(([key, value]) => String(key) + '=' + String(value)).join('；') : '无输出'}</div>
                                </div>
                              ))}
                              {(operation.decisionRows || []).length > 3 && <div>其余 {(operation.decisionRows || []).length - 3} 行已省略</div>}
                            </div>
                          )}
                          {operation.type === 'addSwitchNode' && (
                            <div className="space-y-1">
                              <div>新增条件分支节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              {operation.position && <div>位置: ({operation.position.x}, {operation.position.y})</div>}
                              {operation.sourceId && <div>父节点: {operation.sourceId}</div>}
                              {operation.sourceHandle && <div>父分支: {operation.sourceHandle}</div>}
                              <div>分支数: {(operation.newStatements || []).length}</div>
                              {(operation.newStatements || []).map((statement, statementIndex) => (
                                <div key={item.id + '_' + index + '_switch_' + statementIndex} className="break-all">
                                  分支 {statementIndex + 1}: {((statement as any).label ? String((statement as any).label) + ' / ' : '') + (statement.condition || '(default)') + (statement.id ? ' -> ' + statement.id : '')}
                                </div>
                              ))}
                            </div>
                          )}
                          {operation.type === 'updateFunctionSource' && (
                            <div className="space-y-1">
                              <div>函数节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              <div className="break-all text-gray-400">旧源码: {operation.oldValue}</div>
                              <div className="break-all text-[#4E47DD]">新源码: {operation.newValue}</div>
                            </div>
                          )}
                          {operation.type === 'updateDecisionTableSchema' && (
                            <div className="space-y-1">
                              <div>决策表结构更新: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              {Array.isArray(operation.decisionInputs) && operation.decisionInputs.length > 0 && (
                                <div>输入列: {operation.decisionInputs.map(entry => entry.label ? entry.label + ' / ' + entry.key : entry.key).join('；')}</div>
                              )}
                              {Array.isArray(operation.decisionOutputs) && operation.decisionOutputs.length > 0 && (
                                <div>输出列: {operation.decisionOutputs.map(entry => entry.label ? entry.label + ' / ' + entry.key : entry.key).join('；')}</div>
                              )}
                              {operation.outputField && <div>输出字段定义: {operation.outputField}</div>}
                            </div>
                          )}
                          {operation.type === 'updateInputSchema' && (
                            <div className="space-y-1">
                              <div>输入节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              <div className="break-all text-gray-400">旧结构: {operation.oldValue}</div>
                              <div className="break-all text-[#4E47DD]">新结构: {operation.newValue}</div>
                            </div>
                          )}
                          {operation.type === 'addEdge' && (
                            <div className="space-y-1">
                              <div>新增连线</div>
                              <div>source: {operation.sourceId}</div>
                              <div>target: {operation.targetId}</div>
                              {operation.sourceHandle && <div>sourceHandle: {operation.sourceHandle}</div>}
                              {operation.condition && <div>条件: {operation.condition}</div>}
                            </div>
                          )}
                          {operation.type === 'addDecisionTableRow' && (
                            <div className="space-y-1">
                              <div>决策表节点: {operation.nodeName || '-'}{operation.nodeId ? ' (' + operation.nodeId + ')' : ''}</div>
                              <div>新增一行</div>
                              <div className="break-all">
                                行内容: {operation.row && Object.keys(operation.row).length
                                  ? Object.entries(operation.row)
                                      .map(([key, value]) => String(key) + '=' + (value === '' ? '(空)' : String(value)))
                                      .join('；')
                                  : '无'}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    {!item.proposal.operations.every(operation => operation.type === 'generateMockInput') && (
                      <Button size="small" type="primary" className="mt-3 bg-[#4E47DD]" onClick={() => handleApplyProposal(item.proposal)}>
                        应用修改
                      </Button>
                    )}
                  </div>
                )}
                {item.confirmation && (
                  <div className="mt-3 rounded-xl bg-[#F8F8FF] border border-[#E4E1FF] p-3 space-y-3">
                    <div className="text-xs font-medium text-gray-800">{item.confirmation.title}</div>
                    {item.confirmation.description && <div className="text-xs text-gray-500 whitespace-pre-wrap">{item.confirmation.description}</div>}
                    {item.confirmation.fields.map(field => (
                      <div key={item.id + '_' + field.key} className="space-y-1">
                        <div className="text-xs text-gray-600">{field.label}</div>
                        <Input
                          size="small"
                          type={field.inputType === 'number' ? 'number' : 'text'}
                          value={confirmationDrafts[item.id]?.[field.key] ?? field.value ?? ''}
                          placeholder={field.placeholder || ('请输入' + field.label)}
                          onChange={event => {
                            const value = event.target.value
                            setConfirmationDrafts(prev => ({
                              ...prev,
                              [item.id]: {
                                ...(prev[item.id] || {}),
                                [field.key]: value,
                              },
                            }))
                          }}
                        />
                      </div>
                    ))}
                    <Button
                      size="small"
                      type="primary"
                      className="bg-[#4E47DD]"
                      onClick={() => void handleConfirmCard(item.id, item.confirmation!)}
                    >
                      {item.confirmation.submitLabel || '确认并继续'}
                    </Button>
                  </div>
                )}
                {item.role === 'assistant' && item.debug?.rawModelResponse && (
                  <details className="mt-3 rounded-xl border border-gray-200 bg-[#FAFAFC]">
                    <summary className="sticky top-0 z-10 cursor-pointer text-xs text-gray-500 px-3 py-2 bg-[#FAFAFC] border-b border-gray-200">模型调试信息</summary>
                    <div className="max-h-80 overflow-y-auto p-3 space-y-2 text-[11px] text-gray-600">
                      {item.debug.requestInstruction && (
                        <div>
                          <div className="font-medium">请求指令</div>
                          <div className="break-all whitespace-pre-wrap">{item.debug.requestInstruction}</div>
                        </div>
                      )}
                      {item.debug.requestPayload && (
                        <div>
                          <div className="font-medium">请求载荷</div>
                          <div className="break-all whitespace-pre-wrap">{item.debug.requestPayload}</div>
                        </div>
                      )}
                      <div>
                        <div className="font-medium">模型原始返回</div>
                        <div className="break-all whitespace-pre-wrap">{item.debug.rawModelResponse}</div>
                      </div>
                      {item.debug.normalizedProposal && (
                        <div>
                          <div className="font-medium">归一化 Proposal</div>
                          <div className="break-all whitespace-pre-wrap">{item.debug.normalizedProposal}</div>
                        </div>
                      )}
                    </div>
                  </details>
                )}
              </div>
            ))
          )}
        </div>

        <div className="border-t border-gray-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Upload showUploadList={false} beforeUpload={handleUpload}>
                  <Button size="small" icon={<UploadOutlined />}>上传文件</Button>
                </Upload>
                <Button size="small" icon={simulating ? undefined : <PlayCircleOutlined />} onClick={handleAutoSimulate} disabled={loading}>
                  {simulating ? '测算中...' : '智能测算'}
                </Button>
              </div>
              <Button
                size="small"
                onClick={() => {
                    setMessages([])
                    setUploads([])
                    setConfirmationDrafts({})
                    setPendingTask(null)
                    setDebugRecords([])
                    saveAiConversationState(graphId, {
                      graphId,
                      messages: [],
                      uploads: [],
                      confirmationDrafts: {},
                      pendingTask: null,
                      debugRecords: [],
                    })
                  }}
                >
                清空聊天
            </Button>
          </div>

          {uploads.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {uploads.map(file => (
                <Tag key={file.id} closable onClose={() => setUploads(prev => prev.filter(item => item.id !== file.id))}>
                  {summarizeUpload(file)}
                </Tag>
              ))}
            </div>
          )}

          {selectedMentions.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedMentions.map(item => (
                <button
                  key={item.id}
                  type="button"
                    onClick={() => {
                      setSelectedMentions(prev => prev.filter(node => node.id !== item.id))
                      setDraft(prev => prev.replace('@' + item.name, '').replace(/\s{2,}/g, ' ').trimStart())
                    }}
                  className="rounded-md border border-[#D9D6FF] bg-[#F4F3FF] px-2 py-1 text-[11px] text-[#4E47DD]"
                >
                  @{item.name}
                </button>
              ))}
            </div>
          )}

          <Input.TextArea
            ref={inputRef}
            value={draft}
            onChange={event => handleDraftChange(event.target.value, event.target.selectionStart)}
            autoSize={{ minRows: 3, maxRows: 6 }}
            placeholder="例如：输入 @ 选择节点；或把“销售额指标权重”中省外一组三线机构负责人的权重改成 0.2。"
            onPressEnter={event => {
              if (!event.shiftKey) {
                event.preventDefault()
                void handleSend()
              }
            }}
          />

          {mentionQuery !== null && filteredNodeOptions.length > 0 && (
            <div className="rounded-lg border border-gray-200 bg-white shadow-sm max-h-56 overflow-y-auto">
              <div className="px-2.5 py-1.5 text-[11px] text-gray-500 border-b border-gray-100">
                鎼滅储鑺傜偣: {mentionQuery || '鍏ㄩ儴'}
              </div>
              {filteredNodeOptions.map(option => (
                <button
                  key={option.id}
                  type="button"
                  className="w-full text-left px-2.5 py-2 hover:bg-[#F6F6FD] border-b last:border-b-0 border-gray-100"
                  onClick={() => insertNodeMention(option)}
                >
                  <div className="text-[12px] text-gray-800 break-all">{option.name}</div>
                  <div className="text-[11px] text-gray-500">{option.type} / {option.summary}</div>
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button type="primary" icon={sending ? undefined : <SendOutlined />} disabled={loading} className="bg-[#4E47DD]" onClick={() => void handleSend()}>
              {sending ? '\u53D1\u9001\u4E2D...' : '\u53D1\u9001'}
            </Button>
          </div>
        </div>
      </div>

      <Modal
        open={templateEditorOpen}
        title={editingTemplateKey ? '编辑提示词模板' : '新增提示词模板'}
        onCancel={() => setTemplateEditorOpen(false)}
        onOk={saveTemplate}
        okText={editingTemplateKey ? '保存' : '新增'}
        destroyOnHidden
      >
        <div className="space-y-3">
          <div>
            <div className="mb-1 text-xs text-gray-500">模板名称</div>
            <Input
              value={templateForm.title}
              onChange={event => setTemplateForm(prev => ({ ...prev, title: event.target.value }))}
              placeholder="例如：全局变量引用审核"
            />
          </div>
          <div>
            <div className="mb-1 text-xs text-gray-500">描述</div>
            <Input
              value={templateForm.description}
              onChange={event => setTemplateForm(prev => ({ ...prev, description: event.target.value }))}
              placeholder="简要说明模板适用场景"
            />
          </div>
          <div>
            <div className="mb-1 text-xs text-gray-500">提示词</div>
            <Input.TextArea
              value={templateForm.content}
              onChange={event => setTemplateForm(prev => ({ ...prev, content: event.target.value }))}
              autoSize={{ minRows: 10, maxRows: 18 }}
              placeholder="请输入完整提示词模板"
            />
          </div>
        </div>
      </Modal>
    </div>
  )
}
