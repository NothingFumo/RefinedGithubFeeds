# RefinedGithubFeeds

浏览器扩展：为 GitHub `/feed` 动态流提供本地过滤工具条、独立过滤抽屉、分类命令面板与快捷操作。本文件是领域术语表——只定义概念，不含实现细节。

## Language

**动态流（Feed）**:
GitHub `/feed` 页面展示的仓库与用户活动列表，由原生 Filter 控制服务端过滤；扩展在视口内做本地过滤。
_Avoid_: 时间线、Timeline、首页

**条目（Item）**:
动态流中的一条活动记录，由 发起者、仓库、事件类型、正文 构成；顶层条目是显隐与计数的单位，内含子卡的分组卡本身仍是一个条目。
_Avoid_: 卡片、post、feed item（口语可用）

**发起者（Actor）**:
触发该条目的用户或组织，如 `torvalds`。
_Avoid_: 作者、user（与 GitHub 的 User 概念混淆）

**事件类型（Event Type）**:
扩展本地过滤使用的结构化细类；由事件动作、关系角色、展示分组、原生分组、标签与检索别名共同定义，如 `STARRED_REPOSITORY:OTHER_MINE`（别人 Star 我的仓库）、`FOLLOW:OTHER_ME`（别人关注我）、`REPOSITORY_RECOMMENDATION:FOR_YOU`（推荐给你）。旧版单一 `card_type` 键只作为迁移输入，不再作为有效本地类型键。
_Avoid_: 动作、activity type、消息类型

**事件动作（Event Action）**:
事件类型细类所属的父动作，如 `Star`、`Fork`、`PR 合并`、`关注`、`加入 Star List`；过滤抽屉中显示为可折叠父标题，本身不是过滤开关。
_Avoid_: 事件父类、父类型

**关系角色（Event Relation）**:
事件类型的结构化关系轴，包括发起者关系（`self` / `other`）、仓库归属关系（`mine` / `other` / `any`）或关注目标关系（`me` / `other` / `unknown`）；事件动作与关系角色组合派生出细类键、标签、条件展示文案、旧键迁移目标与检索索引。
_Avoid_: 身份、角色范围、来源

**关系来源（Resource Relationship）**:
推荐类事件的 `resource_relationship`，如已 star 仓库（STARRED）、关注的人（FOLLOWED）、贡献过的仓库（CONTRIBUTED）；只用于推荐类细类 `FOR_YOU` 与 `FOLLOWED` 的解析，不是通用本地过滤维度。
_Avoid_: 推荐原因、算法来源、gatherer

**分类检索（Classification Search）**:
由本地过滤工具条的搜索输入触发的分类命令面板。它只读取由事件类型目录与过滤模型生成的结构化检索索引和受控别名（事件动作、关系角色、维度名、发起者/仓库值与当前生效条件），支持中文/英文、多词 AND 与无空格紧凑匹配；结果按动作组展示，点击行内开关直接切换对应过滤条件，但不自动应用查询、不搜索 feed 正文、不持久化查询、不请求网络。
_Avoid_: feed 搜索、全局搜索、查询语言

**分组卡（Grouped Card）**:
聚合多个同类动作的顶层条目（例如同时 star 多个仓库），内部包含一个或多个子卡；显隐与分类裁决以顶层条目为准。
_Avoid_: 聚合卡、group

**子卡（Subcard）**:
分组卡内嵌的条目，或分组发布体的预览体；不单独作为筛选对象，继承顶层条目的裁决。
_Avoid_: 嵌套条目、sub-item

**未识别事件类型（Unrecognized Event Type）**:
不在事件类型目录中的 card_type 条目；只做归集与本地诊断，不伪造细类、不默认隐藏。工具条 meta 与抽屉底部显示未识别数量，控制台输出具体清单。
_Avoid_: 其他类型、other

**事件类型目录（Taxonomy）**:
结构化事件动作、关系角色、原生分组、展示分组、图标、标签与受控别名的单一事实源；由此派生全部细类键、抽屉折叠分组、工具条条件文案、快捷按钮目标、旧键迁移与分类检索索引。它同时是扩展过滤选项的覆盖契约。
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
扩展的展示分组与原生分组相互独立：原生 Filter 完全由 GitHub 服务端处理，扩展不再向原生 Filter 注入区块；展示分组只用于组织扩展的本地隐藏维度。
_Avoid_: 原生分组映射

**透传分组（Pass-through Group）**:
不在扩展内做本地过滤、完全由 GitHub 服务端处理的原生分组；当前为 Sponsors 与 StarredRelationships，扩展不改写其勾选状态。
_Avoid_: 忽略分组、未支持分组

**本地过滤维度（Local Filter Dimension）**:
扩展在本地裁决中使用的全部维度，包括结构化事件类型细类（含关系角色）、事件大类、角色范围、只看我仓库、屏蔽发起者与屏蔽仓库；与 GitHub 原生分组相互独立。
_Avoid_: 过滤规则、filter fields

**角色范围（Role Scope）**:
聚焦范围中的单选维度：只看哪类发起者的动态，无发起者的条目不受影响；可与只看我仓库、隐藏条件叠加。
_Avoid_: 发起者过滤、actor filter

**只看我仓库（Only My Repos）**:
聚焦范围中的布尔维度：只保留与当前用户仓库相关的条目；无仓库条目不因此隐藏。
_Avoid_: 我的仓库过滤

**屏蔽发起者（Blocked Actor）**:
隐藏条件维度：登录名出现在屏蔽列表中的发起者，其条目在本地隐藏；比较不区分大小写。
_Avoid_: 黑名单用户、mute list

**屏蔽仓库（Blocked Repo）**:
隐藏条件维度：`owner/name` 出现在屏蔽列表中的仓库，其条目在本地隐藏；比较不区分大小写。
_Avoid_: 黑名单仓库、repo mute

**快捷按钮（Quick Actions）**:
顶层条目右上角的操作区：有事件类型细类时显示一键「隐藏/恢复此类动态」主按钮，另有 `⋯` 更多菜单提供隐藏/恢复 @发起者、隐藏/恢复此仓库与「查看当前条件」；桌面端在 hover 与 focus-within 显示，触屏/粗指针设备常显；子卡不单独挂载。与工具条、抽屉、命令面板双向实时同步。
_Avoid_: 快捷菜单、hover 按钮

**本地隐藏（Local Hide）**:
过滤命中的处置：只从视口移除条目，不改变 GitHub 服务端偏好；原生分组勾选仍由 GitHub 保存。
_Avoid_: 服务端过滤、真删除

**隐藏（Hide）**:
本地过滤的口语简称；命中后条目从视口移除并计入隐藏计数。
_Avoid_: 删除、block

**隐藏计数（Hidden Count）**:
当前页面被本地隐藏的顶层条目数量（分组卡与子卡合计 1 条，预览体不额外计数），在本地过滤工具条与过滤抽屉摘要中显示。
_Avoid_: 统计、badge number

**生效条件（Active Condition）**:
当前本地过滤维度中生效的条件集合，带方向：隐藏条件（`隐藏：`）与聚焦范围（`只看：`）。每条带精确移除选择；显示在工具条 chips、条件溢出弹层、过滤抽屉与 popup 摘要中。
_Avoid_: 隐藏类、过滤规则

**隐藏条件（Hidden Condition）**:
生效条件中的排除方向，包括事件类型细类（如别人 Star 其他仓库）、事件大类、发起者与仓库；工具条 chip 前缀为 `隐藏：`，抽屉中归入「隐藏条件」区。
_Avoid_: 隐藏类、被隐藏的动态

**聚焦范围（Focus Scope）**:
生效条件中的保留方向，包括角色范围（只看组织/自己/其他用户）与只看我仓库；工具条 chip 前缀为 `只看：`，抽屉中归入「聚焦范围」区；作为独立维度与隐藏条件叠加。
_Avoid_: 仅显示、条件模式

**条件 chips（Condition Chips）**:
本地过滤工具条上的可移除条件标签，显示方向的完整文案与 `×`；最多直接显示 6 个，超出折叠为 `+N` 条件溢出弹层。摘要不显示每类条数。
_Avoid_: 隐藏摘要、badge list

**条件溢出弹层（Overflow Popover）**:
条件数量超过 6 时由 `+N` 按钮打开的弹层，列出全部生效条件并允许逐项移除；条件降到 6 个以内时自动关闭。
_Avoid_: 更多菜单、overflow

**本地过滤工具条（Local Filter Toolbar）**:
插入 feed 顶部的常驻控制条，显示工具条状态、未识别诊断、分类搜索输入、临时显示全部/恢复过滤、启用按钮、调整筛选按钮与生效条件 chips；不注入原生 Filter。
_Avoid_: 角标、badge、注入区块

**过滤抽屉（Filter Drawer）**:
由工具条「调整筛选」打开或由快捷菜单「查看当前条件」打开的右侧独立对话框；固定分为「隐藏条件」与「聚焦范围」两组，承载角色范围、事件大类、折叠事件类型细类、发起者/仓库开关、未识别诊断与「清空本地条件」；不重复放置搜索框。
_Avoid_: 筛选面板、原生面板、注入区块

**分类命令面板（Command Palette）**:
由工具条搜索框聚焦/输入展开的悬浮结果面板，按动作组展示匹配的过滤条件行；每个结果行直接切换对应条件而不自动关闭面板；显示匹配数量、空查询提示、无结果提示；`Esc` 先清空查询、再次关闭；点击外部关闭并清理临时查询。
_Avoid_: 搜索框弹层、palette

**扩展弹窗（Popup）**:
浏览器工具栏打开的轻量应急中心：总开关、从同步设置推导的生效/已保存条件摘要（带方向标签）、清空本地条件与打开 `/feed`；不复制完整过滤抽屉。
_Avoid_: 设置页、完整面板

**筛选面板（Filter Panel）**:
GitHub 动态流标题旁的原生 Filter 弹层，含事件分组与 Save/Reset 按钮；扩展保持其 DOM、事件与状态完全不受接管，不再在其中注入任何 UI。
_Avoid_: 设置菜单、preferences dialog、过滤抽屉

**临时显示全部（Temporary Reveal）**:
点击工具条「临时显示全部」后本页全部条目临时显示、按钮变为「恢复过滤」、工具条状态显示将隐藏条数的动作；再次点击、刷新页面、popup 或任意设置/过滤条件变更都会恢复过滤。
_Avoid_: 暂停过滤、bypass、临时撤销

**本地隐藏状态（Suspended）**:
内部运行时状态，表示临时显示全部正在生效；不写入同步设置。
_Avoid_: temporary off
