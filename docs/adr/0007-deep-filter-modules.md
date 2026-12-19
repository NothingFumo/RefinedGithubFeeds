# 过滤维度、运行时与页面结构收敛为深层 module

> 接口边界由 [ADR-0010](0010-filter-runtime-and-view-contracts.md) 进一步收敛：`FeedSurface` 只读页面信号，抽屉 DOM 标记归 `panel`；`FilterModel` 提供统一 `summary` 与语义描述器；`FilterRuntime` 通过 `create(options)` 注入 adapter；`Shared.decide` 移除。

## Context

> 表面职责部分由 [ADR-0009](0009-local-filter-toolbar-drawer.md) 更新：`FeedSurface` 现在提供工具条宿主与抽屉使用的原生标记，不再定位原生 Filter 注入宿主。

多维度本地过滤上线后，同一维度语义散落在 `settings`、`shared`、`content`、`panel`、`taxonomy` 五处：新增维度需要同时改存储归一化、裁决、快捷按钮、面板构建与同步。`content` 与 `panel` 通过可变全局 `FeedFacets` 和 `typeof syncPanel*` 互探，各自订阅设置并各自观察 DOM。条目选择器与原生面板标记留在 `shared` / `panel`，与 ADR-0005 的页面结构集中原则不符。测试则通过 `vm` 抓取内部符号，夹具依赖全局桩对象与固定 `sleep`。

## Decision

- 新增 `FilterModel` 深层 module：拥有过滤维度的状态归一化/合并、纯裁决、快捷动作与面板行描述；`Settings` 只保留存储键与持久化 adapter。
- `FeedSurface` 成为页面结构深层 module：容器与条目列表、条目 DOM → 纯值信号、筛选面板宿主与原生行标记；`Shared` 只保留纯分类、条目构造与裁决调用。
- 新增 `FilterRuntime` 深层 module：唯一 Settings 订阅、DOM 变化观察、条目裁决结果、隐藏计数、临时撤销、facets 与未识别诊断，对外发布不可变快照；`content` / `panel` 只做视图 adapter，通过 runtime 派发意图，不再互相调用全局函数。
- `tools/e2e_harness.js` 成为端到端测试深层 module：对外只有 `setup` 与 `run`，DOM 夹具、chrome 存储桩、条件等待与报告聚合都在实现内；单元测试只读取 `Taxonomy` / `Shared` / `FilterModel` / `Settings` 四个模块 interface。
- 保持零构建、源码即产物；content scripts 与 popup 的加载顺序以 manifest / popup.html 为准。

## Considered Options

- **保留分散工具函数与全局状态**——每次加维度都改五处，测试只能跨过 module interface，不采用。
- **引入打包器与 ES module 构建**——能显式导出，但破坏“源码即产物”的零构建约束，本次不采用。
- **content ↔ panel 使用自定义事件总线**——仍保留两套状态订阅与 DOM 观察；不可变运行时快照 seam 更小，不采用。

## Consequences

- 新增或调整过滤维度先改 `FilterModel` 与契约测试；快捷按钮与面板行自动从描述派生。
- GitHub `/feed` 页面结构变化集中在 `FeedSurface`；`shared.js` 不含 DOM 选择器。
- 测试不再读取 `window.__fixture` / `window.__rgfStore` 或抓取内部符号表；场景等待观察到的 DOM/存储状态，而不是固定 `sleep`。
- 模块通过顶层 `const` 对象暴露 interface，后续脚本依赖加载顺序；新增模块必须同步 manifest、popup.html 与夹具脚本顺序。
