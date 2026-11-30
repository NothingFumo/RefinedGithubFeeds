# RefinedGithubFeeds

浏览器扩展：增强 GitHub `/feed` 动态流的原生 Filter 面板。本文件是领域术语表——只定义概念，不含实现细节。

## Language

**动态流（Feed）**:
GitHub `/feed` 页面展示的仓库与用户活动列表，由原生筛选面板控制服务端过滤。
_Avoid_: 时间线、Timeline、首页

**条目（Item）**:
动态流中的一条活动记录，由 发起者、仓库、事件类型、正文 构成。
_Avoid_: 卡片、post、feed item（口语可用）

**发起者（Actor）**:
触发该条目的用户或组织，如 `torvalds`。
_Avoid_: 作者、user（与 GitHub 的 User 概念混淆）

**事件类型（Event Type）**:
条目的卡片类型标识（card_type），如 `STARRED_REPOSITORY`、`MERGED_PULL_REQUEST`、`FOLLOW`。
_Avoid_: 动作、activity type

**事件类型目录（Taxonomy）**:
把每个事件类型归入一个原生分组与一个展示分组的单一目录；它同时是扩展过滤选项的覆盖契约。
_Avoid_: 映射表、配置、meta

**角色（Role）**:
发起者与当前用户的关系类别：自己 / 组织 / 其他用户。
_Avoid_: 身份、身份类型

**原生分组（Native Group）**:
GitHub 原生 Filter 面板中的事件维度，共 9 项（8 个分组 + 1 个开关）：Announcements、Releases、Sponsors、Stars、Repositories、Repository activity、Follows、Recommendations、StarredRelationships。
_Avoid_: 事件类别、filter group

**透传分组（Pass-through Group）**:
不在扩展内做本地过滤、完全由 GitHub 服务端处理的原生分组；扩展不改写其勾选状态。
_Avoid_: 忽略分组、未支持分组

**角色范围（Role Scope）**:
扩展新增的过滤维度，单选切换只看哪类发起者的动态，与原生分组过滤叠加；无发起者的条目不受角色范围影响。
_Avoid_: 发起者过滤、actor filter

**本地隐藏（Local Hide）**:
过滤命中的处置：只从视口移除条目，不改变 GitHub 服务端偏好；原生分组勾选仍由 GitHub 保存。
_Avoid_: 服务端过滤、真删除

**隐藏（Hide）**:
本地过滤的口语简称；命中后条目从视口移除并计入隐藏计数。
_Avoid_: 删除、block

**隐藏计数（Hidden Count）**:
当前页面被本地隐藏的条目数量，显示为角标，可点击临时撤销。
_Avoid_: 统计、badge number

**临时撤销（Temporary Reveal）**:
点击角标后本页全部条目临时显示、刷新页面即恢复过滤的动作。
_Avoid_: 暂停过滤、bypass

**筛选面板（Filter Panel）**:
GitHub 动态流标题旁的原生 Filter 弹层，含事件分组与 Save/Reset 按钮。
_Avoid_: 设置菜单、preferences dialog

**注入区块（Injected Block）**:
扩展追加进筛选面板底部的增强区块，含角色范围与三组事件类型开关，完全复用原生标记；不包含原生分组。
_Avoid_: 自定义面板、extra section
