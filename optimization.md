# Optimization Log

记录每次代码优化、迁移和结构调整，便于回滚和审核。

## 2026-06-24 数据配置目标模块集成

- 集成 `pms-web/src/pages/system-config/index.tsx` 的数据配置页内入口。
- 恢复 `目标配置`、`目标录入`、`销售商品配置` 三个页内切换。
- 挂载 `TargetConfigView`、`TargetEntryView`、`SalesProductConfigView`，保留 `maintenanceMonth`、`workspaceDepartment`、`initialTargetId` 传参。
- 未修改后端接口、数据库和 AI 层代码。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 文档补充

- 新增 `AGENTS.md`，明确仓库审核约束和禁止事项。
- 新增 `pms-web/docs/职能模板.md`，梳理 `工资模板表.xls` 全部 sheet 的字段、关系和样例。
- 新增本文档，用于持续记录优化变更。

## 2026-06-24 结果汇总表展示

- 优化 `pms-web/src/pages/result/index.tsx`，结果列表按 `汇总表-终版` 字段顺序展示。
- 表格固定 `序号`、`姓名` 两列，其余字段横向滚动。
- 增加字段隐藏/展开控制，固定列不可隐藏。
- 导出 Excel 改为前端按当前汇总表格式生成 `汇总表-终版` sheet，不修改后端导出接口。
- 当前接口未返回的汇总工资字段保持空值；已有字段映射到部门、岗位、绩效等对应列。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 结果页列精简

- 从 `pms-web/src/pages/result/index.tsx` 移除结果表格中的 `结果确认` 列。
- 清理该列专用的确认处理函数、状态和未使用 import。
- 保留流程任务过滤、结果查看、校验和导出逻辑。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 结果页提示精简

- 移除 `pms-web/src/pages/result/index.tsx` 中“当前没有结果确认任务”的黄色说明条。
- 不改变结果任务过滤、结果查看、校验和导出逻辑。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 职能评分字段动态化

- 调整 `pms-web/src/pages/assessment/AssessmentItemListView.tsx`，表格展示改为 OA 职能评分字段：序号、一级部门、二级部门、姓名、岗位、绩效得分、绩效加分、合计。
- 不展示 `入职日期` 字段。
- 调整 `pms-web/src/pages/assessment/index.tsx`，新增字段配置弹窗，支持自定义字段名、删除字段，并按自定义字段名解析 Excel 表头。
- 调整 `pms-web/src/types/functionalAssessment.ts`，补充二级部门和动态字段容器。
- 未修改后端接口、数据库和 AI 层代码。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 职能评分表格样式优化

- 删除 `pms-web/src/pages/assessment/index.tsx` 中职能评分统计看板。
- 优化 `pms-web/src/pages/assessment/AssessmentItemListView.tsx` 表格样式：增加外层边框和阴影、表头底色、隔行底色、hover 高亮和分数字段徽标。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 职能评分表格浅色居中优化

- 调整 `pms-web/src/pages/assessment/AssessmentItemListView.tsx`，移除深色合计徽标，改为浅色系。
- 表格列内容统一居中展示，并微调固定列、自定义列和分数列宽度。
- 增加单元格纵向间距，改善行高和可读性。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 职能评分表格尺寸拖拽

- 调整 `pms-web/src/pages/assessment/AssessmentItemListView.tsx`，支持拖拽表头右侧调整列宽。
- 支持拖拽序号单元格底部调整当前行高，接近 Excel 的行列尺寸调整方式。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-24 结果层表格展示优化

- 调整 `pms-web/src/pages/result/index.tsx`，删除“汇总表字段展示，序号和姓名固定，其余字段横向滚动。”说明。
- 优化结果汇总表容器、表头、隔行底色、hover 高亮和单元格居中展示。
- 金额、工资、扣款、绩效等数值字段使用浅色徽标展示，保持后台表格的可读性。
- 验证：`npm run build` 通过；仅有原有 chunk size / circular chunk warning。

## 2026-06-25 职能板块前端迭代文档

- 新增 `pms-web/docs/职能板块前端功能迭代和优化文档.md`。
- 明确职能板块以 Excel 导入为主，不强依赖 OA、考勤、社保、公积金、个税等外部系统实时拉取。
- 梳理考勤、OA 职能评分、社保、公积金、个税、临时补贴和结果层的前端迭代方向。

## 2026-06-25 职能数据配置三 Tab 改造

- 将侧边栏 `评分配置` 调整为 `职能数据配置`，不新增并列二级菜单。
- 重构 `pms-web/src/pages/assessment/index.tsx`，按 `考勤导入`、`OA职能评分导入`、`社保公积金个税导入` 三个 Tab 组织职能板块导入入口。
- 保留 OA 职能评分现有表格和字段配置能力；考勤、社保公积金个税先以前端导入预览承载，未修改后端接口和数据库。
- 三个 Tab 导入时只识别当前已知字段；发现未知字段后先弹窗列出，由用户决定是否作为新增字段保留。
- 验证：`rtk npm run build` 通过；仅保留原有 chunk size / circular chunk warning。

## 2026-06-25 字段配置覆盖三个 Tab

- 调整 `pms-web/src/pages/assessment/index.tsx`，将字段配置弹窗从 OA 专用改为按当前 Tab 复用。
- `考勤导入`、`OA职能评分导入`、`社保公积金个税导入` 均支持新增和删除自定义字段。
- 三个 Tab 的字段配置分别存储，导入时按各自 Tab 的已知字段和自定义字段识别。
- 验证：`rtk npm run build` 通过；仅保留原有 chunk size / circular chunk warning。

## 2026-06-25 字段配置批量导入

- 在 `pms-web/src/pages/assessment/index.tsx` 的字段配置弹窗中新增 `批量导入字段`。
- 支持粘贴 Excel 表头复制内容，按制表符、逗号或换行识别字段，例如 `skill/MCP名 类型 地址 描述`。
- 识别结果先加入当前 Tab 的待确认字段列表，仍由用户删除、修改后再应用。
- 验证：`rtk npm run build` 通过；仅保留原有 chunk size / circular chunk warning。

## 2026-06-25 字段配置统一管理

- 调整 `pms-web/src/pages/assessment/index.tsx` 字段配置弹窗，统一展示系统字段和自定义字段。
- 系统字段支持隐藏/恢复，不做物理删除；自定义字段支持删除。
- 每个 Tab 单独保存自定义字段和隐藏字段。
- 导入识别和导入期望字段改为使用“未隐藏系统字段 + 自定义字段”。
- 验证：`rtk npm run build` 通过；仅保留原有 chunk size / circular chunk warning。

## 2026-06-25 字段配置去系统化

- 调整 `pms-web/src/pages/assessment/index.tsx`，取消字段配置中的系统字段/隐藏字段概念，改为当前 Tab 字段清单。
- 考勤导入、社保公积金个税导入默认不再预置字段；OA 职能评分首次默认保留 OA 评分字段。
- 字段支持新增、批量导入、编辑、删除，并可勾选固定字段。
- 调整 `pms-web/src/pages/assessment/AssessmentItemListView.tsx`，OA 表格按字段清单渲染并支持固定列。
- 验证：`rtk npm run build` 通过；仅保留原有 chunk size / circular chunk warning。

## 2026-06-29 职能数据配置表格样式统一

- 调整 `pms-web/src/pages/assessment/AssessmentItemListView.tsx`，将 OA 职能评分表格统一为内嵌预览卡片，降低行高和分数徽标强度。
- 调整 `pms-web/src/pages/assessment/index.tsx`，考勤、社保公积金个税预览表统一使用浅色表头、隔行底色和表格内部横纵滚动。
- 不修改导入解析、后端接口、数据库和 AI 层代码。

## 2026-06-29 表格双击编辑

- 调整 `pms-web/src/pages/assessment/index.tsx` 和 `AssessmentItemListView.tsx`，职能数据配置中的考勤、OA 职能评分、社保公积金个税表格支持双击单元格编辑。
- 调整 `pms-web/src/pages/assessment/PerformanceBaseMaintainView.tsx`，绩效基数维护表支持双击单元格编辑并写回本地数据。
- 不修改后端接口、数据库和 AI 层代码。
## 2026-06-29 变量映射表批量维护变量名

- 调整 `pms-web/src/pages/variable-mapping/index.tsx`，新增“批量维护变量名”入口。
- 支持粘贴 Excel 两列内容：中文名称、变量名；按中文名称匹配已有变量映射并批量回填英文变量名。
- 增加变量名格式和重复校验；不匹配的中文名称不会新增记录，避免误写入。

## 2026-06-29 职能导入字段同步到变量映射表

- 调整 `pms-web/src/pages/assessment/index.tsx`，考勤、社保公积金个税导入数据持久化保存，避免刷新或切换页面后丢失。
- 调整 `pms-web/src/pages/variable-mapping/index.tsx`，新增“读取导入字段”按钮，从职能数据配置的字段配置和已上传数据中生成待维护变量映射。
- 新读取字段默认变量名为空，保留中文名称和来源，后续可通过批量维护变量名按中文名称回填。

## 2026-06-29 变量映射表重复判断与样式优化

- 修复 `pms-web/src/pages/variable-mapping/index.tsx` 中空变量名被当成重复变量名的问题；批量维护时仅校验非空变量名。
- 表格列顺序调整为中文名称在前、变量名在后，便于先按业务字段查找再维护 GoRules 变量。
- 表格样式调整为浅色内嵌卡片、居中表头与内容、斑马纹行和轻量 hover 状态。
- 优化批量维护提示，区分中文名称未匹配和变量名重复；表格行 key 增加索引兜底，避免历史重复 id 造成分页行复用。
- 批量维护变量名支持“中文字段 空格 英文变量名”格式，并在中文字段匹配时忽略空格差异。
