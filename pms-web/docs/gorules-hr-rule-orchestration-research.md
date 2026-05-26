# GoRules 用于 HR 绩效规则编排的调研总结

## 背景

当前设想是让不会代码、不会 Zen 表达式、不会 JSON 的 HR 同学，直接使用 GoRules 规则引擎来维护和编排绩效规则。

这类用户的核心诉求不是掌握规则引擎本身，而是能够用业务语言维护绩效政策、查看规则命中情况、完成审批和发布。因此，本次调研的重点不是“能不能培训 HR 学会 GoRules”，而是“如何把 GoRules 改造成 HR 可用的绩效规则编排能力”。

## 调研结论

结论很明确：

- 不建议让 HR 直接使用原生 GoRules 画布、Zen 表达式或 JSON。
- 更合理的方案是把 GoRules 作为底层规则执行内核，在上层封装一个面向绩效场景的领域化编排界面。
- HR 应该操作的是“表单、表格、向导、自然语言描述、模拟结果”，而不是规则图、表达式语法和底层模型结构。

换句话说，GoRules 适合作为运行时和规则编辑基础设施，但不适合作为非技术 HR 的最终交互界面直接暴露。

## GoRules 当前可复用的能力

### 1. 开源 JDM Editor

GoRules 提供了可嵌入的 React 编辑器组件，可用于可视化规则建模和编辑：

- JDM Editor 官网：https://gorules.io/editor
- JDM Editor 文档：https://docs.gorules.io/developers/jdm/jdm-editor
- GitHub 仓库：https://github.com/gorules/jdm-editor

这意味着前端层面可以直接复用现成编辑器能力，而不是从零做一套规则编辑器。

### 2. 开源独立编辑器

GoRules 还提供了独立的开源编辑器项目：

- https://github.com/gorules/editor

这个项目更适合用于：

- 快速验证 GoRules 编辑能力是否满足需求
- 参考其交互设计和集成方式
- 作为内部 PoC 的基础

### 3. 决策表和字段 Schema 能力

从文档看，GoRules 的编辑器支持：

- 独立 `DecisionTable` 组件
- 输入输出 schema 配置
- 权限级别控制
- 模拟器集成

这几点对 HR 场景非常关键，因为绩效规则天然更适合做成“决策表”而不是自由图形编排。

### 4. ZEN Engine 执行能力

GoRules 的底层 ZEN Engine 可以作为规则执行引擎，承接前台维护后的规则运行：

- https://github.com/gorules/zen

这部分适合作为平台底层，不需要 HR 直接感知。

### 5. BRMS 产品能力

GoRules 还有商业化 BRMS 能力，覆盖规则治理场景：

- BRMS overview：https://docs.gorules.io/developers/deployment/brms/overview
- BRE vs BRMS：https://docs.gorules.io/developers/overview/bre-vs-brms
- BRMS 产品页：https://gorules.io/brms

如果后续需要版本管理、审批、审计、多环境发布等企业治理能力，BRMS 比自研更省成本。

### 6. AI / 自然语言生成规则能力

官方公开宣传支持从文档、表格、纯文本生成规则，并有 AI Copilot / MCP 相关能力：

- AI Business Rules：https://gorules.io/ai
- MCP integration：https://docs.gorules.io/developers/mcp

这说明“自然语言到规则”的方向是成立的，但公开资料更偏产品能力展示，不等于已有可直接拿来给 HR 上线的完整开源方案。

### 7. 低代码集成参考

存在一个 Node-RED 集成案例，可作为“外层低代码界面 + 内层 GoRules 引擎”的参考：

- https://flows.nodered.org/node/node-red-contrib-gorules

它不是绩效场景案例，但验证了 GoRules 可以被封装进更友好的业务编排界面。

## 对 HR 绩效场景的判断

绩效规则与通用风控、审批、策略引擎相比，有几个明显特点：

- 规则内容高度业务化，充满组织、职级、序列、指标、权重、封顶、例外等概念
- 规则维护者通常更熟悉 Excel、制度文档、绩效政策，而不是技术表达式
- 规则发布需要强治理，必须考虑版本、生效时间、审批和审计
- 规则结果必须可解释，否则 HR 不敢上线

因此，HR 真正需要维护的不是规则图，而是“绩效政策表”和“样例验证结果”。

## 推荐的改造方向

## 1. 把 GoRules 当内核，不当最终 UI

推荐架构是：

- 上层：HR 规则配置界面
- 中层：规则编译、校验、模拟、版本治理
- 底层：GoRules JDM + ZEN Engine 执行

HR 只接触业务语义，技术实现细节由平台负责转换。

## 2. 做领域化规则模型

不要让 HR 直接面对字段路径和表达式，而是先定义绩效领域对象，例如：

- 适用范围：部门、岗位序列、职级、城市、用工类型
- 指标：销售额、回款率、项目交付率、出勤、360 评分
- 条件操作：大于、小于、区间、枚举、是否满足
- 规则动作：加分、扣分、绩效系数、封顶、评级、淘汰
- 元信息：版本、生效时间、优先级、备注、例外说明

系统将这些业务字段编译成底层规则定义。

## 3. 第一阶段只开放决策表，不开放完整画布

绩效规则更适合“行列式维护”，不适合让 HR 自由拖拽图节点。

建议第一期只开放：

- 决策表
- 条件模板
- 规则优先级
- 命中策略
- 模拟器
- 审批发布

建议先不要开放：

- 自由表达式编写
- 自定义函数
- 复杂图编排
- 原始 JSON 编辑

### 4. 表达式由系统生成

例如 HR 配置：

- 指标：在岗月数
- 运算：大于等于
- 阈值：6

系统再生成底层表达式。

这样可以避免：

- 语法错误
- 字段路径错误
- 表达式风格不统一

### 5. 提供“规则向导”

建议把常见绩效规则抽象成模板化向导，例如：

- 奖金系数规则
- 绩效评级规则
- 晋升资格规则
- 特殊加扣分规则
- 末位处理规则

HR 按步骤完成配置：

1. 选择规则类型
2. 选择适用范围
3. 填写条件矩阵
4. 选择输出动作
5. 预览自然语言描述
6. 运行模拟验证

### 6. 必须支持自然语言解释

每条规则都建议有两种视图：

- 业务描述版
- 技术执行版

例如：

- 业务版：销售岗员工在回款率大于等于 95% 且销售额位于 100 万到 200 万之间时，绩效系数为 1.2
- 技术版：JDM / 表达式 / trace 信息

HR 看业务版，研发和平台管理员看技术版。

### 7. 必须支持样例模拟和命中解释

这是落地成败的关键能力。对于任一员工样例，平台应该能展示：

- 输入了哪些绩效数据
- 命中了哪些规则
- 为什么命中
- 哪条规则覆盖了哪条规则
- 最终输出了什么结果

如果没有这部分能力，HR 无法独立验证规则正确性，也不敢承担维护责任。

### 8. 增加审批、版本和审计

绩效规则属于高敏感业务配置，至少要有：

- 草稿态
- 校验态
- 模拟验证
- 审批流
- 发布时间管理
- 版本回溯
- 操作审计

如果这部分全部自研，成本并不低。若项目有预算，可优先评估 GoRules BRMS。

## 可复用代码和案例的结论

结论分成两部分看。

### 1. 有可复用的基础代码

可以直接复用或重点参考的内容包括：

- `@gorules/jdm-editor`
- `gorules/editor`
- `gorules/zen`
- GoRules 文档里的决策表、schema、模拟器和权限能力

这些足以支撑“自建一个 HR 友好的上层规则平台”。

### 2. 没有找到现成开源的 HR 绩效规则编排完整案例

本次调研没有找到一个公开可直接复用的“HR 绩效规则平台 + GoRules”完整开源项目。

更准确地说，现状是：

- 有规则引擎和编辑器基础件
- 有低代码集成参考
- 有商业产品级治理能力
- 但没有公开的、完整的、现成适配 HR 绩效规则的成品案例

因此，这类项目大概率仍需要你们基于 GoRules 做一层业务化封装。

## 推荐落地方案

结合成本、交付速度和可控性，建议考虑以下三种方案。

### 方案 A：采购或试用 GoRules BRMS

适合场景：

- 需要强治理
- 多人协作维护
- 审批审计要求高
- 希望尽快上线

特点：

- 规则治理能力成熟
- 自研成本较低
- 仍需要你们在前台做一层 HR 友好化封装

### 方案 B：基于开源组件自建平台

核心组合：

- `@gorules/jdm-editor`
- ZEN Engine
- 自研绩效规则向导、决策表、审批和模拟器

适合场景：

- 有前端研发能力
- 希望控制软件成本
- 接受中等规模定制开发

这是整体上最平衡的一种方案。

### 方案 C：表单 / Excel / 自然语言输入，再编译到 GoRules

适合场景：

- HR 技术能力极弱
- 绩效政策本身高度结构化
- 更重视录入体验而非引擎原生建模能力

这类方案中，GoRules 只作为执行内核，HR 基本不需要知道 GoRules 的存在。

## 最建议的实施路径

如果从项目落地角度看，建议按以下路径推进：

### 第一步：先做 PoC

用 GoRules 开源编辑器或 JDM Editor 做验证，确认以下问题：

- 决策表是否足够表达当前绩效规则
- 能否基于 schema 做字段约束
- 模拟器是否满足解释需求
- 输出结构是否便于接入现有绩效系统

### 第二步：确定 HR 领域模型

梳理绩效规则中的核心概念，形成固定元数据：

- 组织维度
- 人员维度
- 指标维度
- 规则动作
- 生效条件
- 输出结果

这是后续“业务配置 -> 引擎规则”转换的基础。

### 第三步：实现规则向导和决策表界面

先覆盖 80% 最常见的规则场景，不追求一次性支持所有复杂规则。

建议优先覆盖：

- 奖金系数
- 绩效评级
- 特殊加扣分
- 晋升资格

### 第四步：补治理能力

逐步补齐：

- 规则版本
- 发布审批
- 回滚
- 审计
- 差异对比

### 第五步：再评估 AI 辅助录入

在规则结构和元数据稳定后，再引入：

- Excel 导入
- 文档转规则
- 自然语言转规则草稿

否则 AI 输出会因为领域模型未稳定而难以治理。

## 最终建议

本次调研的核心判断是：

- 不要让 HR 学 GoRules
- 要让 GoRules 学会表达 HR 的绩效规则

从产品设计上，正确方向不是“开放通用规则引擎给非技术用户”，而是“把通用规则引擎包装成绩效政策配置平台”。

对你们来说，最可行的路线通常是：

- 短期：基于 GoRules 开源能力做 PoC
- 中期：做一层 HR 向导式规则配置界面
- 长期：补审批治理和 AI 辅助录入

## 参考资料

- GoRules Editor: https://gorules.io/editor
- JDM Editor 文档: https://docs.gorules.io/developers/jdm/jdm-editor
- JDM Editor GitHub: https://github.com/gorules/jdm-editor
- GoRules Editor GitHub: https://github.com/gorules/editor
- ZEN Engine GitHub: https://github.com/gorules/zen
- BRMS Overview: https://docs.gorules.io/developers/deployment/brms/overview
- BRE vs BRMS: https://docs.gorules.io/developers/overview/bre-vs-brms
- GoRules BRMS: https://gorules.io/brms
- GoRules AI: https://gorules.io/ai
- GoRules MCP: https://docs.gorules.io/developers/mcp
- node-red-contrib-gorules: https://flows.nodered.org/node/node-red-contrib-gorules
