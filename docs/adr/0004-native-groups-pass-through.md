# 原生分组不接管，扩展只做本地细化

> Status: Amended by ADR-0006 — 原生分组仍 pass-through；Announcements 已纳入本地类型，扩展维度扩展为角色范围、事件大类、事件类型、发起者与仓库屏蔽。
>
> 表面方式由 ADR-0009 更新：本地过滤改由顶部工具条 + 独立抽屉承载，不再向原生 Filter 注入；原生分组 pass-through 原则不变。

新版 `/feed` 的原生 Filter 提供 9 个服务端维度；扩展只增加角色范围与细粒度事件类型的本地隐藏。原生分组完全交给 GitHub。

## Context

旧实现拦截原生复选框并维护 `rgf.nativeGroups` 镜像，试图让扩展成为唯一状态源。这带来两个问题：没有对应 card_type 的分组（Announcements / Sponsors / StarredRelationships）开关变成 no-op；同时 click 拦截阻止了 GitHub 的服务端过滤，用户失去恢复这些内容的唯一手段。

`/feed` 的原生面板已经覆盖全部 9 个维度，扩展再接管只会制造第二套状态。

## Decision

- 原生 Filter 面板保持不动：不拦截点击、不同步复选框、不拦截 Save/Reset。
- 扩展只注入角色范围与细粒度事件类型（后续新增事件大类、发起者与仓库屏蔽见 ADR-0006）；类型开关只做本地隐藏。
- `mode: pass-through` 的原生分组不进入本地裁决；`mode: local` 的分组由 taxonomy 声明类型，供细粒度开关使用。
- 删除 `rgf.nativeGroups` 状态，并在读取设置时清理旧键。

## Consequences

- 9 个原生维度始终可用，服务端过滤语义完整。
- 扩展无法显示被 GitHub 服务端过滤掉的条目；需要恢复时使用原生面板。
- 本地类型开关只负责“隐藏”，不负责“拉取”，UI 文案必须避免暗示相反语义。
- 测试必须断言原生复选框未被改写，Save/Reset 的 `defaultPrevented` 为 false。
