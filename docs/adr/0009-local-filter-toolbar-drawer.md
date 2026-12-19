# 本地过滤工具条 + 独立过滤抽屉取代原生 Filter 注入

扩展的本地过滤不再注入 GitHub 原生 Filter 面板，而是以 feed 顶部本地过滤工具条为常驻入口，配合独立过滤抽屉与分类命令面板；原生 Filter 完全归还 GitHub。

> 摘要、语义描述器与抽屉 DOM 标记所有权由 [ADR-0010](0010-filter-runtime-and-view-contracts.md) 修订：`FilterModel.activeConditions` 现为内部函数，所有视图文案统一由 `FilterModel.summary` 提供；抽屉原生行标记由 `panel` 视图层独占。

## Context

- 旧实现把本地过滤维度注入原生 Filter 弹层底部：本地过滤即时生效，原生分组要 Save/Reset 才生效，两套状态语义混在同一弹层里；用户必须先打开原生 Filter 并滚到底部才能配置本地条件。
- 顶部角标同时承担隐藏计数、快捷反馈、临时撤销与启用/停用，语义过载；悬停摘要只读且易截断，不能逐项移除条件。
- 卡片快捷按钮用 3 个平铺 hover 按钮展示全部操作，视觉拥挤、键盘聚焦不可发现、触屏不可用。
- 多个条件生效后用户不知道隐藏了哪些类型、隐藏了多少类、如何恢复；Popup 只有一个启用开关。
- 已落地结构化 36 细类与分类检索（ADR-0008），需要匹配的可承载表面，而不是继续挤压原生 Filter 弹层。

## Decision

- **三个本地交互表面**（由 panel.js 作为视图 adapter 实现）：
  - **本地过滤工具条**：插入 feed 顶部（`FeedSurface.toolbarHost`），显示状态、未识别诊断、分类搜索输入、临时显示全部/恢复过滤、启用按钮、调整筛选按钮与生效条件 chips。
  - **独立过滤抽屉**：右侧 `role="dialog"` 遮罩抽屉，固定分为「隐藏条件」与「聚焦范围」两组；承载角色范围单选、只看我仓库、事件大类、按动作 `<details>` 折叠的 36 个细类、发起者/仓库开关、未识别诊断与「清空本地条件」；不重复放置搜索框；关闭重开保留手动展开状态。
  - **分类命令面板**：由工具条搜索输入触发，使用 `FilterModel.panelView` 的检索索引与匹配语义；结果按动作/维度组显示，行内复选框直接切换条件；搜索本身不自动应用条件、不搜索 feed 正文、不持久化查询；`Esc` 第一次清空查询、第二次关闭；点击外部关闭并清理查询。
- **原生 Filter 完全不动**：删除 `FeedSurface.findPanel`、原生面板注入区块 `.rgf-filter-block` 与分隔线；不读取、不改写、不拦截原生控件；原生 Save/Reset 只影响 GitHub 服务端维度。
- **条件方向模型**：`FilterModel.activeConditions` 返回带 `kind: 'hide' | 'scope'`、`directionLabel`、`displayLabel`、`removeSelection` 的生效条件。隐藏条件在前、聚焦范围在后；工具条 chips 使用 `隐藏：…` / `只看：…` 前缀；每项可以精确移除；Popup 摘要复用同一描述。
- **工具条 chips 折叠**：最多显示 6 个；超过 6 个显示 `+N` 按钮，打开条件溢出弹层列出全部生效条件并可逐项移除；降回 6 个以内自动关闭。
- **临时显示全部**：工具条按钮在 `suspended` 时变为「恢复过滤」并 `aria-pressed=true`；无隐藏计数且未临时显示时禁用；任意设置变更（包括 popup 清空或 chrome.storage 同步）都结束临时显示。
- **清空本地条件**：`FilterModel.clearConditions` 重置 `scope`、`sections`、`cardTypes`、`blockedActors`、`blockedRepos` 并保留 `enabled`；新增 `Settings.replace` 整态写入（`patch` 只合并无法删除键），工具条抽屉底部与 popup 共用该能力。
- **卡片快捷交互**：主按钮保留一键隐藏/恢复事件类型细类；`⋯` 更多菜单承载隐藏/恢复 @发起者、隐藏/恢复此仓库、查看当前条件；通过 DOM CustomEvent `rgf:open-drawer` 请求打开抽屉；桌面端 `opacity:0` 但保持可聚焦，`:hover` / `:focus-within` 显示，`@media (hover: none), (pointer: coarse)` 常显；点击继续走 window 捕获事件委托。
- **Popup**：改为轻量应急中心，显示总开关、从设置推导的生效/已保存条件（带方向标签）、清空本地条件与打开 `/feed`；不复制过滤抽屉的全部维度。
- **视觉**：沿用 GitHub Primer CSS 变量与间距，新增工具条、chips、抽屉、命令面板与条件弹层样式；不接管页面其他区域。

## Considered Options

- **继续原生 Filter 注入为主**——即时本地设置与延迟原生 Save 混杂，入口过深，不采用。
- **双入口（工具条 + 原生注入同时可编辑）**——同一状态两套 UI 增加维护与认知负担，不采用。
- **Popup 主导全部过滤**——popup 无法实时读取 feed 条目与 facets，也不适合持续配置 36 个细类，不采用。
- **工具条只显示数量，条件放悬停弹层或只在抽屉显示**——隐藏状态仍不可见，不采用。
- **抽屉和工具条同时放搜索框**——重复入口，不采用。
- **三按钮平铺保留**——卡片右上角拥挤且键盘不可发现，不采用。
- **不加 `Settings.replace`，清空时写回 true 项**——会在存储中留下大量 true 键，不符合“清空条件”，不采用。

## Consequences

- 原生筛选面板无需再防御式定位宿主或注入区块；`FeedSurface` 只保留 `toolbarHost`、条目信号读取与抽屉使用的原生行/折叠组标记。
- `OWN_SELECTOR` 更新为工具条、抽屉、抽屉遮罩、分类命令面板、条件溢出弹层、toast 与快捷按钮，避免自身 DOM 触发运行时刷新循环。
- 初始未隐藏时临时显示按钮禁用，不再存在“0 条隐藏仍可临时撤销”的多义操作；角标与只读悬停摘要移除。
- Popup 与页面共享 `FilterModel.activeConditions` / `clearConditions` 与 `Settings.replace`，条件文案与清空语义保持同源。
- 测试覆盖工具条状态与 chips、溢出弹层、抽屉分组与手动展开、命令面板匹配/切换/Esc/外部关闭、快捷菜单与 toast、临时显示全部、总开关停用恢复，以及对原生 Filter 不被注入/接管的断言。
