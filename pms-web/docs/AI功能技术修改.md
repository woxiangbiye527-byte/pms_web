# AI功能技术修改

## 1. 修改背景

本次改造围绕规则引擎右侧的 AI 规则助手展开，目标不是单纯补一个聊天框，而是把 AI 接入到 GoRules 图谱编辑流程中，形成一条完整链路：

- 能读取当前规则图谱和业务上下文
- 能把用户自然语言请求发送给模型
- 能把模型返回的结构化修改方案转换成前端可执行的 patch
- 能将 patch 落到决策表、表达式、条件分支、连线等不同节点类型
- 能将执行结果、调试信息、失败原因在界面上明确展示

本轮修改主要集中在以下文件：

- `D:\实习\PerformanceSystemFrontend\pms-web\src\services\aiRuleAssistant.ts`
- `D:\实习\PerformanceSystemFrontend\pms-web\src\components\rule-engine\AiRuleAssistantPanel.tsx`
- `D:\实习\PerformanceSystemFrontend\pms-web\src\types\aiRuleAssistant.ts`

## 2. AI 接入链路改造

### 2.1 模型调用改为 Minimax 真实接口

规则助手原先存在前端本地兜底和 demo 逻辑，用户无法确认消息是否真的发送到了模型。现已调整为：

- 规则问答和规则修改统一通过 Minimax API 发送
- 未配置 `apiKey` 或 `baseUrl` 时直接报错
- 不再对模型回复 silently fallback 到本地 mock 聊天逻辑

当前默认模型配置包括：

- `baseUrl: https://api.minimaxi.com/v1/chat/completions`
- `model: MiniMax-M1`
- `backendBaseUrl: VITE_API_BASE_URL || http://localhost:8090/api`

### 2.2 后台数据读取与 mock 回退分离

读取业务上下文时做了双路径处理：

- 优先读取真实后端 `/staff/get_department`、`/staff`、`/metrics`、`/targets`
- 后端不可达时自动回退到现有 mock API

这一层只影响业务数据上下文，不影响 AI 回复来源。界面会明确显示：

- 当前业务数据来源：`backend` 或 `mock`
- AI 消息来源：`minimax`

## 3. 图谱上下文注入能力

### 3.1 完整图谱上下文注入

点击“读取数据”后，不再只把部门、人员、指标等业务数据传给模型，还会把整个规则图谱上下文送给 AI。当前发送给模型的上下文包括：

- `instruction`：本次用户指令
- `graphSummary`：图谱概览
- `activeNode`：当前活动节点
- `activeNodeDetail`：当前活动节点详细内容
- `mentionedNodes`：`@节点` 选中的结构化节点内容
- `uploads`：上传文件信息
- `fullGraph`：完整图谱节点和边
- `recentConversation`：最近 12 条聊天记录

### 3.2 不同节点类型的上下文细化

为了避免模型“看不懂图谱”，`fullGraph` 中对不同节点类型做了显式展开：

- 决策表节点：输入列、输出列、规则行
- 表达式节点：表达式 key/value
- Switch 节点：`hitPolicy`、`statements`
- 函数节点：代码片段
- 边：`sourceId`、`targetId`、`sourceHandle`、`type`

这一步的目的，是让模型可以基于真实结构回答“该改哪里”，而不是让用户反向补节点结构。

## 4. 聊天面板交互改造

### 4.1 `@节点` 选择能力

输入框支持 `@` 触发节点搜索，用户可以直接选择节点。已做的改造包括：

- `@` 下拉展示节点名称、类型和摘要
- 选中节点后形成结构化 mention
- mention 节点会进入 `mentionedNodes`，随请求一起发送给模型

### 4.2 候选点击行为修正

之前候选点击会被误当成用户消息重新发送，导致：

- 界面出现新的用户气泡
- 实际上不是执行 patch，而是拼接了一段前端文本

现已改为：

- 候选点击只触发结构化 follow-up
- 不再伪装成用户消息
- assistant 结果直接追加到聊天记录

### 4.3 右侧面板宽度拖拽

AI 面板增加了类似 VS Code 侧栏的拖拽能力：

- 支持最小/最大宽度限制
- 支持拖拽调整
- 宽度持久化到本地存储

## 5. 模型回复解析与 proposal 归一化

### 5.1 回复解析增强

模型并不总是严格返回合法 JSON，因此在 `parseAssistantJson` 中加入了多层兼容：

- 纯文本回复
- 嵌入式 JSON 回复
- `content` 为对象或数组
- 带说明文字包裹的 proposal
- 非法 JSON 但包含 patch 字段的松散结构

解决了以下问题：

- 聊天区显示 `[object Object]`
- 模型明明返回结构化内容，但前端识别不到
- patch 卡片无法生成

### 5.2 proposal 统一归一化

在 `normalizeProposalShape` / `normalizeOperation` 中，对模型返回的不同 patch 结构统一做标准化处理。当前支持：

- `updateDecisionTableCell`
- `addDecisionTableRow`
- `updateExpressionValue`
- `renameNode`
- `updateSwitchStatements`
- `updateSwitchNode` -> 归一化为 `updateSwitchStatements`
- `addEdge`

对于缺失 `type` 的平铺结构，也会自动推断：

- 有 `rowIndex + field + newValue` -> `updateDecisionTableCell`
- 有 `expressionKey/field + newValue` -> `updateExpressionValue`

## 6. patch 执行能力扩展

### 6.1 决策表 patch

已支持：

- 修改单元格
- 新增规则行
- 单节点多行批量修改

匹配逻辑做了增强：

- 节点可按 `nodeId` 或 `nodeName` 命中
- 输出列可按 `id / field / name` 匹配
- 若只有一个输出列，可自动兜底命中
- 行可按 `rowIndex`、`rowMatch`、输入条件值回退匹配

同时加入空行过滤：

- `addDecisionTableRow.row` 为空
- 或所有字段均为空

这类 patch 会被直接判定为无效，不再写入空白规则行。

### 6.2 表达式 patch

表达式节点已支持：

- 按 `expressionKey` 精准命中
- 单表达式节点兜底命中
- 按 `oldValue` 回退匹配

另外补了表达式重写逻辑，处理模型只给中文意图、不直接给公式的情况。例如：

- 取消封顶
- 修改统一上限
- 取消主管岗位特殊限制

这类场景会基于旧公式和用户指令自动重写表达式，避免把中文句子直接写进公式。

### 6.3 Switch 节点 patch

这是本轮重点补齐的部分。已支持：

- 更新 `switchNode.content.statements`
- 兼容 `updateSwitchNode` 和 `updateSwitchStatements`
- 按 `targetEdgeStatements` 同步更新旧边的 `sourceHandle`

原因是 GoRules 的 switch 分支不只在节点内容里维护，边的 `sourceHandle` 也绑定了 statement id。如果只改分支条件，不改边 handle，图谱上虽然“看到分支变了”，但实际路由不会生效。

### 6.4 新增连线 patch

新增 `addEdge` 支持，用于处理模型返回的新增分支连接。

执行逻辑：

- 向 `graph.edges` 中新增边
- 优先按 `condition` 找到对应 statement
- 若模型未返回 `condition`，但当前 patch 只新增了 1 个 switch 分支，则自动把边挂到这个新增分支上

这样解决了：

- switch 分支已经新增
- 但新连线没有挂到正确分支 handle 上

## 7. proposal 卡片展示增强

原先卡片只显示一句摘要，用户无法知道具体改哪里。现已按不同类型展示更细节的修改信息。

### 7.1 决策表

显示：

- 节点名
- 节点 id
- 字段名
- 目标行号
- 匹配条件
- 新值

### 7.2 表达式

显示：

- 节点名
- 节点 id
- 表达式 key
- 旧公式
- 新公式

### 7.3 Switch

显示：

- 节点名
- 节点 id
- 分支数量
- 每条 statement 的 condition 和 statement id

### 7.4 连线

显示：

- sourceId
- targetId
- condition（如有）

## 8. 调试能力增强

为了验证“消息是否真的进模型”“模型到底返回了什么”，每条 assistant 消息增加了调试信息折叠区，展示：

- 请求指令
- 请求载荷
- 模型原始返回
- 归一化后的 proposal
- 消息来源（`minimax`）

这项改造用于定位以下问题：

- 模型是否真的接收到了完整图谱
- 模型是否返回了 patch
- patch 是否在归一化阶段被过滤
- 应用失败到底是模型问题还是执行层问题

## 9. 已解决的典型问题

本轮已处理过的典型问题包括：

- 模型返回结构化 JSON，但前端没有“应用修改”按钮
- patch 摘要生成了，但点击后无实际修改
- 表达式 patch 被写成中文句子
- switch 分支新增了，但连线不生效
- 决策表新增了空白行
- 聊天区显示 `[object Object]`
- 候选点击被当成用户消息重新发送
- 用户无法知道 patch 准备改哪个节点、哪一行、哪个字段

## 10. 当前已知边界

虽然执行链路已显著增强，但仍存在一些依赖模型质量的边界：

- 模型如果返回的 `nodeId / rowIndex / field / rowMatch` 全部缺失或错误，前端只能做有限纠偏
- switch 相关 patch 如果同时涉及复杂边重排，仍依赖模型返回的 `condition` 或完整 `targetEdgeStatements`
- 决策表“新增行”的字段值仍需要模型明确返回，否则会被前端过滤为无效 patch

## 11. 建议的后续优化

建议继续做三类收口：

1. patch 应用结果可视化
- 显示“成功修改 2 行 / 新增 3 条边 / 更新 1 个 switch 节点”

2. patch 回滚能力
- 对每次 AI 应用形成局部版本快照，支持撤销

3. 模型协议再收紧
- 强制所有操作返回标准 `type`
- 决策表新增行必须返回完整 `row`
- switch 修改必须同时返回 `newStatements + addEdge/targetEdgeStatements`

## 12. 验证结果

本轮文档整理时，代码已通过一次构建校验：

- `npm run build` 通过

