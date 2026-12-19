# 分类以 card_type 为主键，推荐类按关系来源细分

GitHub `/feed` 的 `data-hydro-view.payload.feed_card` 以 `card_type` 标识事件类型；扩展保留三个展示分组，并只对 `REPOSITORY_RECOMMENDATION` 按 `resource_relationship` 拆成两个独立细类：`FOLLOWED` 归“你关注的人在看的”，`STARRED`/`CONTRIBUTED` 或缺失归“推荐给你”。

## Context

- 官方原生 Filter 是 8 个分组 + 1 个 `StarredRelationships` 开关，共 9 个服务端维度；扩展不改写这些维度，只做本地隐藏。
- 公开证据显示 `card_type` 至少有 13 种已识别值，但 GitHub 未公开完整枚举；第三方 2026 过滤脚本还观察到 `resource_relationship` 可区分推荐卡的受众来源。
- `Sponsors` 没有可确认的 `card_type`，`gatherer` 是内部采集器字段，`created_at` 常为批次时间，部分卡片无可见时间。
- 本地过滤维度收敛为：事件类型（含推荐细分）、展示分组、角色范围与屏蔽发起者、屏蔽仓库与只看我仓库。

## Decision

- `card_type` 为一级事件类型键；推荐类按 `resource_relationship` 细分，其余类型单键。
- 保留三个展示分组：社交动态、仓库活动、发现内容；不复制原生 8 分组作为扩展标题。
- `resource_relationship` 只用于推荐细分，不单独成为过滤维度；时间年龄、关键词、`gatherer` 不进入本轮本地维度。
- 未知 `card_type` 归入未识别事件类型，只做归集与本地诊断，不伪造细类、不默认隐藏；`Sponsors` 与 `StarredRelationships` 继续透传。
- 分组卡与子卡不单独裁决，继承顶层条目裁决，也不单独挂快捷按钮。
- 术语表继续使用根目录 `CONTEXT.md`，规范术语为“事件类型（Event Type）”。

## Considered Options

- **用原生 8 分组作为扩展标题**——会与上方原生面板重复，也无法提供“社交 / 仓库活动 / 发现”的另一个观察视角，不采用。
- **所有事件类型都按 `resource_relationship` 拆分**——只有推荐类有可靠证据和用户价值，其他类型缺字段语义，不采用。
- **把时间、关键词、`gatherer` 做成本地维度**——时间字段不可靠、关键词会引入历史已移除的规则系统、`gatherer` 是内部非公开字段，均不采用。
- **先拿到登录态完整枚举再设计**——`/feed` 未登录即跳转登录页，枚举本就开放演进；先做已知目录 + 未识别兜底，后续用诊断补齐。

## Consequences

- `taxonomy` 需要表达推荐细类的独立开关与分类键；旧 `REPOSITORY_RECOMMENDATION` 设置的兼容迁移需要单独决策。
- 嵌套分组卡与发布预览体的选择器处理要统一到顶层条目；测试夹具需要补分组卡场景。
- 未识别类型诊断只留本地，不上报网络。
