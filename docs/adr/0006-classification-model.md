# 分类以 card_type 为主键，推荐类按关系来源细分

> 部分被 [ADR-0008](0008-structured-event-classification-search.md) 取代：事件类型不再以单一 `card_type` 为有效本地键，已改为结构化事件动作 + 关系角色的细类；推荐类关系来源与未识别诊断等边界继续保留。

GitHub `/feed` 的 `data-hydro-view.payload.feed_card` 以 `card_type` 标识事件类型；扩展保留三个展示分组，并只对 `REPOSITORY_RECOMMENDATION` 按 `resource_relationship` 拆成两个独立细类：`FOLLOWED` 归“你关注的人在看的”，`STARRED`/`CONTRIBUTED` 或缺失归“推荐给你”。

## Context

- 官方原生 Filter 是 8 个分组 + 1 个 `StarredRelationships` 开关，共 9 个服务端维度；扩展不改写这些维度，只做本地隐藏。
- 公开证据显示 `card_type` 至少有 13 种已识别值，但 GitHub 未公开完整枚举；第三方 2026 过滤脚本还观察到 `resource_relationship` 可区分推荐卡的受众来源。
- `Sponsors` 没有可确认的 `card_type`，`gatherer` 是内部采集器字段，`created_at` 常为批次时间，部分卡片无可见时间。
- 本地过滤维度收敛为：事件类型（含推荐细分）、展示分组、角色范围与屏蔽发起者、屏蔽仓库与只看我仓库。

## Decision

- `card_type` 为一级事件类型键；推荐类按 `resource_relationship` 拆成两个独立按键：`REPOSITORY_RECOMMENDATION:FOR_YOU` 与 `REPOSITORY_RECOMMENDATION:FOLLOWED`，其余类型单键。两个细分键都不与旧键 `REPOSITORY_RECOMMENDATION` 同名，避免“只隐藏默认细分”被误判为旧设置。
- 旧版 `cardTypes.REPOSITORY_RECOMMENDATION=false` 读取时兼容迁移为两个细分键都关闭并清理旧键；旧键为 `true` 时仅清理，新细分键已显式存在时以新键为准。
- 14 个事件类型开关保留三个展示分组：社交动态、仓库活动、发现内容；不复制原生 8 分组作为扩展标题。
- `resource_relationship` 只用于推荐细分，不单独成为过滤维度；时间年龄、关键词、`gatherer` 不进入本轮本地维度。
- 未知 `card_type` 归入未识别事件类型，只做归集与本地诊断：不伪造细类、不默认隐藏、不提供类型快捷按钮；面板摘要行附 `· 未识别 N 条`，控制台输出具体 `card_type` 清单，不上报网络。`Sponsors` 与 `StarredRelationships` 继续透传。
- 分组卡与子卡不单独裁决：嵌套子卡由顶层条目统一承载，发布预览体继承顶层条目裁决，均不单独挂快捷按钮；隐藏计数只按顶层条目统计（分组卡与子卡合计 1 条，预览体不额外计数）。
- 快捷按钮仅挂在顶层条目，提供类型（按细分键）、发起者、仓库三个动作；事件大类只由面板控制。点击通过 window 捕获阶段事件委托处理，避免 GitHub Turbo/React 克隆或重建按钮 DOM 后监听器丢失。
- 面板的展示分组复选框是独立维度，不改写各类型开关；发起者/仓库列表最多列出本页最新识别的 24 项，已屏蔽项始终保留，列表内部滚动；所有设置继续存 `chrome.storage.sync`。
- 原生面板边界保持不变：不改写原生复选框，不拦截 Save/Reset，Reset to default 不改写扩展设置。
- 术语表继续使用根目录 `CONTEXT.md`，规范术语为“事件类型（Event Type）”。

## Considered Options

- **用原生 8 分组作为扩展标题**——会与上方原生面板重复，也无法提供“社交 / 仓库活动 / 发现”的另一个观察视角，不采用。
- **所有事件类型都按 `resource_relationship` 拆分**——只有推荐类有可靠证据和用户价值，其他类型缺字段语义，不采用。
- **把时间、关键词、`gatherer` 做成本地维度**——时间字段不可靠、关键词会引入历史已移除的规则系统、`gatherer` 是内部非公开字段，均不采用。
- **先拿到登录态完整枚举再设计**——`/feed` 未登录即跳转登录页，枚举本就开放演进；先做已知目录 + 未识别兜底，后续用诊断补齐。
- **用旧键作为默认推荐细分键**——无法区分旧版“全部推荐关闭”与新界面“只关闭默认细分”，会造成升级后误迁移，不采用。

## Consequences

- `taxonomy` 中推荐细分为两个独立类型；`shared` 用 `eventKey` 表达解析后的过滤键，`cardType` 仅作为数据源字段概念。
- 旧 `rgf.cardTypes.REPOSITORY_RECOMMENDATION` 仅在读取时迁移，不落盘为重复逻辑键。
- 嵌套分组卡与发布预览体的选择器处理统一到顶层条目；测试夹具覆盖分组卡顶层计数、无子卡按钮，以及 DOM 克隆后快捷按钮仍生效的事件委托回归。
- 未识别类型诊断只留本地，不上报网络。
