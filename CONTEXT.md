# RefinedGithubFeeds

浏览器扩展：增强 GitHub `/feed` 动态流的原生 Filter 面板。本文件是领域术语表——只定义概念，不含实现细节。

## Language

**动态流（Feed）**:
GitHub `/feed` 页面展示的仓库与用户活动列表，由原生筛选面板控制服务端过滤。
_Avoid_: 时间线、Timeline、首页

**条目（Item）**:
动态流中的一条活动记录，由 发起者、仓库、事件类型、正文 构成；顶层条目是显隐与计数的单位，内含子卡的分组卡本身仍是一个条目。
_Avoid_: 卡片、post、feed item（口语可用）

**发起者（Actor）**:
触发该条目的用户或组织，如 `torvalds`。
_Avoid_: 作者、user（与 GitHub 的 User 概念混淆）

**事件类型（Event Type）**:
条目的卡片类型标识（card_type），如 `STARRED_REPOSITORY`、`MERGED_PULL_REQUEST`、`FOLLOW`；推荐类事件按关系来源再分细类。
_Avoid_: 动作、activity type、消息类型

**关系来源（Resource Relationship）**:
条目与当前用户或关注网络的来源关系，如已 star 仓库（STARRED）、关注的人（FOLLOWED）、贡献过的仓库（CONTRIBUTED）；用于细分推荐类事件类型。
_Avoid_: 推荐原因、算法来源、gatherer

**分组卡（Grouped Card）**:
聚合多个同类动作的顶层条目（例如同时 star 多个仓库），内部包含一个或多个子卡；显隐与分类裁决以顶层条目为准。
_Avoid_: 聚合卡、group

**子卡（Subcard）**:
分组卡内嵌的条目，或分组发布体的预览体；不单独作为筛选对象，继承顶层条目的裁决。
_Avoid_: 嵌套条目、sub-item

**未识别事件类型（Unrecognized Event Type）**:
不在事件类型目录中的 card_type 条目；只做归集与本地诊断，不伪造细类、不默认隐藏。
_Avoid_: 其他类型、other

**事件类型目录（Taxonomy）**:
把每个事件类型（含推荐细类）归入一个原生分组与一个展示分组的单一目录；它同时是扩展过滤选项的覆盖契约。
_Avoid_: 映射表、配置、meta

**展示分组（Section）**:
事件类型目录中的三个粗粒度分组：社交动态、仓库活动、发现内容；扩展可按组整组本地隐藏。
_Avoid_: 类型组、分类、category

**角色（Role）**:
发起者与当前用户的关系类别：自己 / 组织 / 其他用户。
_Avoid_: 身份、身份类型

**原生分组（Native Group）**:
GitHub 原生 Filter 面板中的事件维度，共 9 项（8 个分组 + 1 个开关）：Announcements、Releases、Sponsors、Stars、Repositories、Repository activity、Follows、Recommendations、StarredRelationships。
_Avoid_: 事件类别、filter group

**展示分组边界**:
扩展的展示分组与原生分组相互独立：原生分组继续由 GitHub 服务端过滤，展示分组只用于组织扩展的本地事件类型开关。
_Avoid_: 原生分组映射

**透传分组（Pass-through Group）**:
不在扩展内做本地过滤、完全由 GitHub 服务端处理的原生分组；当前为 Sponsors 与 StarredRelationships，扩展不改写其勾选状态。
_Avoid_: 忽略分组、未支持分组

**本地过滤维度（Local Filter Dimension）**:
扩展在本地裁决中使用的全部维度，包括事件类型、展示分组、角色范围、只看我仓库、屏蔽发起者与屏蔽仓库；与 GitHub 原生分组相互独立。
_Avoid_: 过滤规则、filter fields

**角色范围（Role Scope）**:
扩展新增的过滤维度，单选切换只看哪类发起者的动态，与原生分组过滤叠加；无发起者的条目不受角色范围影响。
_Avoid_: 发起者过滤、actor filter

**屏蔽发起者（Blocked Actor）**:
扩展新增的过滤维度：登录名出现在屏蔽列表中的发起者，其条目在本地隐藏；比较不区分大小写。
_Avoid_: 黑名单用户、mute list

**屏蔽仓库（Blocked Repo）**:
扩展新增的过滤维度：`owner/name` 出现在屏蔽列表中的仓库，其条目在本地隐藏；比较不区分大小写。
_Avoid_: 黑名单仓库、repo mute

**快捷按钮（Quick Actions）**:
顶层条目悬停时右上角出现的维度操作按钮（类型、发起者、仓库），与筛选面板共用同一份设置并双向实时同步；子卡不单独挂载。
_Avoid_: 快捷菜单、hover 按钮

**本地隐藏（Local Hide）**:
过滤命中的处置：只从视口移除条目，不改变 GitHub 服务端偏好；原生分组勾选仍由 GitHub 保存。
_Avoid_: 服务端过滤、真删除

**隐藏（Hide）**:
本地过滤的口语简称；命中后条目从视口移除并计入隐藏计数。
_Avoid_: 删除、block

**隐藏计数（Hidden Count）**:
当前页面被本地隐藏的顶层条目数量（分组卡与子卡合计 1 条，预览体不额外计数），显示为角标，可点击临时撤销；筛选面板摘要行同时显示该值。
_Avoid_: 统计、badge number

**隐藏条件（Hidden Condition）**:
当前生效的本地过滤条件，例如事件类型 · 趋势榜、发起者 · @bob、仓库 · owner/repo、展示大类 · 仓库活动、角色范围 · 只看组织、只看我仓库；摘要按筛选面板顺序列出，不按类别重复计数。
_Avoid_: 隐藏类、被隐藏的动态

**隐藏摘要（Hidden Summary）**:
当前页面全部生效隐藏条件的列表，由角标悬停/聚焦与面板摘要行共享；临时撤销期间保留同一列表并标明将隐藏条数；不显示每类条数。
_Avoid_: 隐藏类型列表、统计

**临时撤销（Temporary Reveal）**:
点击角标后本页全部条目临时显示、刷新页面或显式修改任意过滤条件即恢复过滤的动作。
_Avoid_: 暂停过滤、bypass

**筛选面板（Filter Panel）**:
GitHub 动态流标题旁的原生 Filter 弹层，含事件分组与 Save/Reset 按钮。
_Avoid_: 设置菜单、preferences dialog

**注入区块（Injected Block）**:
扩展追加进筛选面板底部的增强区块，含摘要、角色范围、事件大类、三组事件类型以及发起者/仓库屏蔽开关，完全复用原生标记；不包含原生分组。
_Avoid_: 自定义面板、extra section
