# 过滤模块接口深化：运行时工厂、语义描述器与统一摘要

[ADR-0007](0007-deep-filter-modules.md) 与 [ADR-0009](0009-local-filter-toolbar-drawer.md) 把过滤维度收敛到 `FilterModel` / `FeedSurface` / `FilterRuntime` / `Settings`，但接口仍混入 DOM 细节与全局状态：`FeedSurface` 同时持有页面信号读取和抽屉原生标记；`FilterRuntime` 把 Settings、FeedSurface 与 DOM 观察写死在闭包里；`FilterModel.panelGroups` 的 descriptor 带 `name` / `dataset` / `inputType` / `iconKey`，把 DOM 契约漏进模型；`FilterModel.activeConditions` 与工具栏/抽屉/popup 各自的状态文案分别计算；`Shared.decide` 是重复的单行转发；`Taxonomy` 暴露无调用方的宽接口。结果是视图层改动会波及模型，运行时无法直接测试，同一摘要规则存在漂移风险。

## Decision

- **统一摘要 `FilterModel.summary(state, snapshot)`**：只在此处维护 underived 视图状态——`toolbar.status/meta/conditions`、`drawer.summary/diagnostics/canClear` 与 `popup.title/conditions/canClear`；`activeConditions` 转为模块内部函数，工具条、条件溢出弹层、抽屉与 popup 只消费 `summary`。
- **语义描述器**：`FilterModel.panelGroups` 只返回维度语义与检索索引（`key`、`label`、`resultLabel`、`desc`、`checked`、`selection`、`search`），不携带 DOM 属性、控件类型或图标；类型折叠组返回 `parentKey/title/desc/total/hiddenCount/children`。`panel` 视图层按 `selection.dim` 独占映射 `data-*` 选择器、图标与输入控件类型。
- **`FeedSurface` 只读页面信号**：仅保留 `findFeed`、`items`、`toolbarHost`、`currentUser`、`readItem`；抽屉原生标记构造器（`createPanelHeader` / `createMenuList` / `createNativeRow` / `createTypeGroup` / `updateRowSelection`）移入 `panel` 视图层。`FeedSurface` 不再导出 `itemSelector`，面板标记不再因页面信号模块变化而波动。
- **`FilterRuntime` 工厂与适配器**：导出 `create(options)`，注入 `settings` / `page` / `observe` / `schedule` / `cancel` / `log` / `model` / `taxonomy` / `shared` / `buildItem` / `decide`；生产 singleton 只调用工厂并转发方法。纯投影 `evaluateItems`、facets 聚合与未识别聚合移出闭包；结果字段用不透明 `handle`（`enabled:false` 时为原始条目句柄，不再暴露 DOM `el` 约定）；快照保持不可变。
- **单一裁决 owner**：移除 `Shared.decide` 单行转发；运行时直接由 `FilterModel.decide` 裁决。
- **收缩 `Taxonomy` 接口**：仅导出实际被消费的符号，移除 `CARD_SECTION_DEFS`、`EVENT_ACTIONS`、`RELATION_ALIASES`、`actionDef`、`isLocalGroup`、`groupForType`、`cardTypesBySection` 等宽接口与无调用 helper。
- **测试面更新**：单元测试覆盖五个模块 interface（新增 `FilterRuntime` 的注入式工厂、纯投影、防抖、临时显示结束、不可变快照与句柄契约）；E2E 夹具继续以实际 DOM/存储断言行为，不改用内部桩。

## Considered Options

- **保留 FeedSurface 的抽屉标记，只在 panel 里重新导出**——仍是两处所有权与两套接口，不采用。
- **让 FilterModel 继续返回 dataset/inputType 以减少 panel 映射代码**——模型与 PR 面板 DOM 强耦合，改动面板必改模型，不采用。
- **只把 FilterRuntime 的 DOM 观察拆出一个全局函数，不拆工厂**——设置与快照仍写死，无法用内存 adapter 直测运行时，不采用。
- **在 panel 与 popup 各自保留摘要计算**——当前已出现漂移（停用/未识别/facets 计数），统一到 `summary` 更小，不采用。

## Consequences

- 新增过滤维度先改 `FilterModel` 的语义与摘要；视图只需映射一行 descriptor，不再改运行时或页面信号读取。
- 运行时测试无需 DOM、无需真实 `chrome.storage`、无需计时器：通过 `create` 注入假 page/observer/schedule 即可验证防抖、suspended 结束与快捷反馈。
- `panel` 独占 DOM 契约，E2E 选择器契约保持在 `input[data-role-mode]`、`input[data-scope="onlyMyRepos"]`、`input[data-event-key]`、`input[data-section]`、`input[data-actor]`、`input[data-repo]`。
- `FilterRuntime.start()` 仍是一次性运行入口；`create()` 返回的实例额外提供 `stop()` 供生命周期清理与测试使用，singleton 不对外暴露。
- ADR-0007 的模块边界与 ADR-0009 的视图描述契约以本 ADR 为准；manifest 与 popup.html 的脚本加载顺序不变。
