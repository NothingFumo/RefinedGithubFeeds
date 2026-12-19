# 事件类型按关系角色结构化拆分，并与分类检索同源

> 交互承载表面部分被 [ADR-0009](0009-local-filter-toolbar-drawer.md) 取代：折叠动作组、分类检索与条件展示不再注入原生 Filter，而由 feed 顶部工具条、独立过滤抽屉与分类命令面板承载；领域模型、36 细类、迁移与检索匹配语义继续有效。

事件类型不再是单一 `card_type` 平铺开关，而是由「事件动作 + 关系角色」生成的结构化细类；最初用折叠动作组控制选项数量，分类检索索引直接由同一份结构化目录与过滤模型派生。

## Context

- 旧 ADR-0006 只把 `REPOSITORY_RECOMMENDATION` 按 `resource_relationship` 拆成两类，其余 12 类保持单一键，共 14 个开关。
- 用户要求区分「别人操作我的仓库 / 别人操作其他仓库 / 我操作仓库」、「别人关注我 / 别人关注别人 / 我关注别人」等真正不同的事件；`ADDED_TO_LIST` 同样存在行动者与仓库关系，必须纳入拆分。
- 拆完后叶子开关约 36 个，再加角色范围、事件大类、发起者、仓库会超过 90 行；直接平铺会损害面板可用性。
- 常见过滤面板实践对超过 10–15 个选项使用搜索框、可折叠分组、渐进披露与稳定的展开状态；已应用案例搜索框只有在索引来自分类模型时才不会与分类标签漂移。

## Decision

- `Taxonomy` 保存结构化事件动作定义：动作键/标题/描述、展示分组、原生分组、图标、受控动作别名与短语。
- 每个细类显式记录关系轴：`actorRelation`（`self` / `other`）、`repoRelation`（`mine` / `other` / `any`）或 FOLLOW 的 `targetRelation`（`me` / `other` / `unknown`）。细类键、完整标签、短标签、搜索索引、隐藏摘要、快捷按钮目标与旧键迁移全部从这些字段与动作定义生成。
- 拆分为 36 个细类：
  - 9 个仓库动作（Star、Fork、PR 合并、新 PR、Issue、Release、私有转公开、公告、加入 Star List）× 3 个可达关系（`OTHER_MINE`、`OTHER_OTHER`、`SELF`）。
  - 创建仓库只生成 `OTHER` / `SELF`，不生成「别人创建我的仓库」这一不可达组合。
  - 关注生成 `OTHER_ME`、`OTHER_OTHER`、`SELF` 与兜底 `UNKNOWN_TARGET`；目标用户从 `FeedSurface` 标题内非发起者的用户/组织链接提取，缺失时回退到标题 `@login`，仍缺失则归入兜底细类。
  - 推荐给你、你关注的人在看的、趋势榜保持不拆分。
- PR / Issue 暂不增加「我的 PR / 我的 Issue」内容归属细类：真实卡片 DOM 未实测到稳定作者信号前，只按 `actorRelation + repoRelation` 拆分，避免伪造本地过滤条件。
- 不拆分的无行动者类型（推荐类、趋势榜）不按仓库归属硬拆；Sponsors 与 StarredRelationships 继续原生透传；未知 `card_type` 继续本地诊断。
- 面板用 `<details>` 折叠动作组：父标题只作展开/收起入口，不新增父级复选框；父标题显示 `x 个细类` 或 `已隐藏 x/y`；所有折叠组默认关闭；手动展开状态留在面板生命周期内，切换设置不自动折叠。
- 面板顶部常驻分类检索框：由 `FilterModel.panelView` 生成每行检索描述（含 Taxonomy 结构化字段、受控别名、维度名、`@发起者` / 仓库值、当前生效隐藏状态词）；匹配采用大小写/NFKC 归一化、空白分词全部词项 AND、以及去空格紧凑匹配；不提供查询语法、模糊拼写、feed 正文搜索或网络查询。
- 搜索只改变面板行的可见性、匹配计数、无结果提示与临时展开状态：命中动作组自动展开，清空后恢复之前手动展开状态；不修改过滤设置与隐藏摘要；搜索词只留在面板生命周期内；搜索框聚焦且非空时 `Esc` 只清空搜索，不关闭原生 Filter；`Enter` 阻止表单提交。
- 旧设置键迁移：`rgf.cardTypes` 中旧单一键（包括 `REPOSITORY_RECOMMENDATION` 与已拆分动作键）为 `false` 时，扇出到该键派生的全部细类；显式新细类键优先；旧键为 `true` 或其他值时只清理旧键；迁移后的归一化结果在 `Settings.read()` 写回存储；未知 `card_type` 布尔键保留；`rgf.scope`、`rgf.sections`、`rgf.blockedActors`、`rgf.blockedRepos` 不变。
- `Taxonomy` / `FilterModel` / `FeedSurface` / `Panel` 深模块边界保持不变：面板不维护分类别名表，`FeedSurface` 集中处理 DOM 信号与原生标记。

## Considered Options

- **继续平铺 36 个类型开关**——选项过长、无法快速定位，且需要额外手写迁移/搜索表，不采用。
- **只加搜索框，搜索词表硬编码在 panel.js**——分类标签与检索索引两处维护、会漂移，不采用。
- **父标题做三态复选框**——父级开关是否清空子开关不明确，还增加持久化状态，不采用。
- **搜索即过滤（直接生成查询条件）**——引入第二套与本地维度并行的查询语义，不采用。
- **凭猜测拆分 PR / Issue 内容作者**——会伪造不可靠分类并可能误隐藏，不采用。
- **用模板字符串拼接全部分类逻辑**——难以测试、容易被翻译/改文案破坏，不采用。

## Consequences

- `Taxonomy` 成为动作、细类、关系字段、标签与检索别名的单一事实源；新增事件动作只改目录定义即可派生面板折叠组、快捷按钮、隐藏摘要与搜索索引。
- `FilterModel.panelGroups` 返回带 `kind: 'typeGroup' | 'row'` 的描述，`panelView` 在其上叠加检索可见性与匹配数；panel.js 只负责 DOM 渲染、展开状态与输入事件。
- `FeedSurface.readItem` 增加 `targetUser` 信号；`Shared.buildItem` 计算 `targetRole` 并调用 `Taxonomy.resolveTypeKey` 得到 `eventKey`（结构化细类键）。
- `Settings.read()` 会在迁移后写回清洗结果；旧键不再出现在持久化 `rgf.cardTypes` 中，旧用户原本关闭的分类在升级后继续关闭。
- 测试覆盖结构化字段、可达组合、36 个细类、旧键扇出与存储清理、分类检索匹配语义、折叠与手动展开恢复、快捷按钮 / toast / 隐藏摘要与面板双向联动。
