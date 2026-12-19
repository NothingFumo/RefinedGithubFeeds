// RefinedGithubFeeds - 零依赖单元测试
// 测试面是四个模块 interface：Taxonomy / Shared / FilterModel / Settings。
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.join(__dirname, '..', 'src');
const source = ['taxonomy.js', 'filter-model.js', 'shared.js', 'settings.js']
  .map((file) => fs.readFileSync(path.join(root, file), 'utf8'))
  .join('\n');

const ctx = { console };
vm.createContext(ctx);
const api = vm.runInContext(
  source + '\n;({ Taxonomy, FilterModel, Shared, Settings });',
  ctx,
);
const { Taxonomy, FilterModel, Shared, Settings } = api;

let passed = 0;
let failed = 0;
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed += 1;
  } else {
    failed += 1;
    console.log(`FAIL ${name}\n  实际: ${JSON.stringify(actual)}\n  期望: ${JSON.stringify(expected)}`);
  }
}

// ---- taxonomy 完整性 ----
const groups = Taxonomy.NATIVE_GROUP_DEFS;
const types = Taxonomy.CARD_TYPES;
check('原生分组数量为 9', groups.length, 9);
check('8 个分组 + 1 个开关', [
  groups.filter((g) => g.kind === 'group').length,
  groups.filter((g) => g.kind === 'toggle').length,
], [8, 1]);
check('开关只有 StarredRelationships', groups.filter((g) => g.kind === 'toggle').map((g) => g.name), ['StarredRelationships']);
check('每个分组有 mode', groups.every((g) => g.mode === 'local' || g.mode === 'pass-through'), true);
check('local 分组至少有一个类型', groups.filter((g) => g.mode === 'local').every((g) => g.types.length > 0), true);
check('pass-through 分组没有本地类型', groups.filter((g) => g.mode === 'pass-through').every((g) => g.types.length === 0), true);
check('类型总数为 36', types.length, 36);
check('类型不重复', new Set(types.map((t) => t.type)).size, types.length);
check('每个类型都有结构化字段', types.every((t) => (
  t.type && t.actionKey && t.parentKey && t.parentTitle && t.label && t.shortLabel
  && t.desc && t.icon && t.section && t.nativeGroup && Array.isArray(t.searchTerms)
  && t.searchTerms.length > 0
)), true);
check('每个类型都归属 local 分组', types.every((t) => Taxonomy.groupForType(t.type)?.mode === 'local'), true);
check('每个类型都被其分组声明', types.every((t) => Taxonomy.groupForType(t.type)?.types.includes(t.type)), true);
check('分组声明的类型与类型表一一对应',
  groups.flatMap((g) => g.types).sort(),
  types.map((t) => t.type).sort());
check('三个展示分组', Taxonomy.CARD_SECTION_ORDER, ['社交动态', '仓库活动', '发现内容']);
check('展示分组数量', Taxonomy.cardTypesBySection().map((s) => [s.section, s.types.length]), [
  ['社交动态', 12], ['仓库活动', 18], ['发现内容', 6],
]);
check('每个展示分组都有定义', Taxonomy.CARD_SECTION_ORDER.every((name) => !!Taxonomy.sectionDef(name)), true);
check('Announcements 是 local', Taxonomy.isLocalGroup('Announcements'), true);
check('Sponsors 是 pass-through', Taxonomy.isLocalGroup('Sponsors'), false);
check('Stars 是 local', Taxonomy.isLocalGroup('Stars'), true);
check('ANNOUNCEMENT 细类归属 Announcements', Taxonomy.groupForType('ANNOUNCEMENT:OTHER_OTHER').name, 'Announcements');
check('ANNOUNCEMENT 细类展示分组', Taxonomy.sectionForType('ANNOUNCEMENT:OTHER_OTHER'), '仓库活动');

const typeKeysOf = (prefix) => types.filter((t) => t.type.startsWith(prefix)).map((t) => t.type);
check('Star 拆 3 个关系细类', typeKeysOf('STARRED_REPOSITORY:'), [
  'STARRED_REPOSITORY:OTHER_MINE', 'STARRED_REPOSITORY:OTHER_OTHER', 'STARRED_REPOSITORY:SELF',
]);
check('Fork 拆 3 个关系细类', typeKeysOf('FORKED_REPOSITORY:').length, 3);
check('FOLLOW 拆 3 类 + 目标未识别兜底', typeKeysOf('FOLLOW:'), [
  'FOLLOW:OTHER_ME', 'FOLLOW:OTHER_OTHER', 'FOLLOW:SELF', 'FOLLOW:UNKNOWN_TARGET',
]);
check('创建仓库只生成可达两类', typeKeysOf('CREATED_REPOSITORY:'), [
  'CREATED_REPOSITORY:OTHER', 'CREATED_REPOSITORY:SELF',
]);
check('ADDED_TO_LIST 拆 3 个关系细类', typeKeysOf('ADDED_TO_LIST:').length, 3);
check('Announcement 拆 3 个关系细类', typeKeysOf('ANNOUNCEMENT:').length, 3);
check('推荐细分为两个独立类型', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .map((t) => t.type), ['REPOSITORY_RECOMMENDATION:FOR_YOU', 'REPOSITORY_RECOMMENDATION:FOLLOWED']);
check('推荐细分标签', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .map((t) => t.label), ['推荐给你', '你关注的人在看的']);
check('推荐细分归属 Recommendations', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .every((t) => Taxonomy.groupForType(t.type).name === 'Recommendations'), true);
check('旧单键不再作为有效类型', [
  Taxonomy.typeDef('STARRED_REPOSITORY'),
  Taxonomy.typeDef('FOLLOW'),
  Taxonomy.typeDef('ADDED_TO_LIST'),
  Taxonomy.typeDef('REPOSITORY_RECOMMENDATION'),
], [null, null, null, null]);

const starMine = Taxonomy.typeDef('STARRED_REPOSITORY:OTHER_MINE');
check('结构化字段：Star 别人操作我的仓库', [
  starMine.actionKey, starMine.parentTitle, starMine.actorRelation, starMine.repoRelation,
  starMine.label, starMine.shortLabel,
], ['STARRED_REPOSITORY', 'Star', 'other', 'mine', '别人 Star 我的仓库', '别人 · 我的仓库']);
check('结构化字段：Follow 兜底', [
  Taxonomy.typeDef('FOLLOW:UNKNOWN_TARGET').actorRelation,
  Taxonomy.typeDef('FOLLOW:UNKNOWN_TARGET').targetRelation,
  Taxonomy.typeDef('FOLLOW:UNKNOWN_TARGET').label,
], [null, 'unknown', '关注（目标未识别）']);
check('搜索索引来自结构化字段：紧凑短语可用', starMine.searchTerms.some((term) => term.replace(/\s+/g, '').toLowerCase().includes('别人star我的仓库')), true);
check('旧键扇出：仓库动作', Taxonomy.legacyTypesForBase('STARRED_REPOSITORY'), typeKeysOf('STARRED_REPOSITORY:'));
check('旧键扇出：FOLLOW', Taxonomy.legacyTypesForBase('FOLLOW'), typeKeysOf('FOLLOW:'));
check('旧键扇出：推荐类', Taxonomy.legacyTypesForBase('REPOSITORY_RECOMMENDATION'), [
  'REPOSITORY_RECOMMENDATION:FOR_YOU', 'REPOSITORY_RECOMMENDATION:FOLLOWED',
]);
check('仍有效的不拆分键不迁移', Taxonomy.legacyTypesForBase('TRENDING_REPOSITORY'), []);

const socialGroups = Taxonomy.cardTypeGroupsBySection('社交动态');
check('事件动作分组：社交动态', socialGroups.map((g) => [g.title, g.split, g.children.length]), [
  ['Star', true, 3], ['Fork', true, 3], ['关注', true, 4], ['创建仓库', true, 2],
]);
const discoveryGroups = Taxonomy.cardTypeGroupsBySection('发现内容');
check('事件动作分组：发现内容', discoveryGroups.map((g) => [g.title, g.split, g.children.length]), [
  ['加入 Star List', true, 3], ['推荐给你', false, 1], ['你关注的人在看的', false, 1], ['趋势榜', false, 1],
]);

// ---- Shared.classifyCard（一级动作键） ----
const C = Shared.classifyCard;
check('FOLLOWED 关系映射关注细类', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'FOLLOWED' }), 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('FOLLOWED 大小写不敏感', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'followed' }), 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('STARRED 关系映射默认推荐', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'STARRED' }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('CONTRIBUTED 关系映射默认推荐', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'CONTRIBUTED' }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('缺失关系映射默认推荐', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: null }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('其他类型保留动作键', C({ hydroCardType: 'ISSUE', hydroRelationship: 'FOLLOWED' }), 'ISSUE');
check('空 card_type 返回 null', C({ hydroCardType: null, hydroRelationship: 'FOLLOWED' }), null);
check('hydro 主锚点优先', C({ hydroCardType: 'ISSUE', text: 'starred', iconClasses: 'octicon-feed-star' }), 'ISSUE');
check('hydro 未知类型保留原值', C({ hydroCardType: 'SPONSORED_REPOSITORY' }), 'SPONSORED_REPOSITORY');
check('推荐文案', C({ text: 'Recommended for you' }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('关注的人在看文案', C({ text: 'Popular among people you follow' }), 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('关注的人在看项目文案', C({ text: 'Popular projects among people you follow' }), 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('趋势榜文案', C({ text: 'Trending repositories' }), 'TRENDING_REPOSITORY');
check('Star List 链接优先于文案（翻译安全）', C({ text: '添加了一个存储库', hasListLink: true }), 'ADDED_TO_LIST');
check('英文加入 List 文案', C({ text: 'alice added a repository to their list' }), 'ADDED_TO_LIST');
check('feed-person 角标', C({ iconClasses: 'octicon octicon-feed-person' }), 'FOLLOW');
check('feed-repo 角标', C({ iconClasses: 'octicon octicon-feed-repo' }), 'CREATED_REPOSITORY');
check('feed-forked 角标', C({ iconClasses: 'octicon octicon-feed-forked' }), 'FORKED_REPOSITORY');
check('feed-merged 角标', C({ iconClasses: 'octicon octicon-feed-merged' }), 'MERGED_PULL_REQUEST');
check('feed-tag 角标', C({ iconClasses: 'octicon octicon-feed-tag' }), 'RELEASE');
check('feed-star 角标', C({ iconClasses: 'octicon octicon-feed-star' }), 'STARRED_REPOSITORY');
check('feed-megaphone 角标', C({ iconClasses: 'octicon octicon-feed-megaphone' }), 'ANNOUNCEMENT');
check('feed-public 图标', C({ hasPublicIcon: true }), 'PRIVATE_TO_PUBLIC_REPOSITORY');
check('released 文案', C({ text: 'acme released v1.0' }), 'RELEASE');
check('forked 文案', C({ text: 'bob forked a repository' }), 'FORKED_REPOSITORY');
check('starred 文案', C({ text: 'bob starred a repository' }), 'STARRED_REPOSITORY');
check('followed 文案', C({ text: 'bob followed alice' }), 'FOLLOW');
check('created a repository 文案', C({ text: 'bob created a repository' }), 'CREATED_REPOSITORY');
check('私有转公开文案', C({ text: 'bob made this repository public' }), 'PRIVATE_TO_PUBLIC_REPOSITORY');
check('公告文案', C({ text: 'acme posted an announcement' }), 'ANNOUNCEMENT');
check('无信号返回 null', C({}), null);
check('翻译后的无 hydro 卡片不误判', C({ text: 'alice 主演 存储库' }), null);

// ---- Shared.buildItem：角色、仓库归属、关注目标与细类键 ----
const signals = (over) => ({
  actor: 'bob',
  actorIsOrganization: false,
  repo: 'bob/tool',
  targetUser: null,
  hydroCardType: 'STARRED_REPOSITORY',
  hydroRelationship: null,
  cardSubPosition: null,
  iconClasses: '',
  hasPublicIcon: false,
  hasListLink: false,
  text: '',
  ...over,
});
check('buildItem：自己角色', Shared.buildItem(signals({ actor: 'Alice' }), 'alice').actorRole, 'self');
check('buildItem：组织角色', Shared.buildItem(signals({ actor: 'acme-org', actorIsOrganization: true }), 'alice').actorRole, 'org');
check('buildItem：用户角色', Shared.buildItem(signals(), 'alice').actorRole, 'user');
check('buildItem：无发起者角色为 null', Shared.buildItem(signals({ actor: null }), 'alice').actorRole, null);
check('buildItem：自有仓库为 true', Shared.buildItem(signals({ repo: 'Alice/Tool' }), 'alice').inMyRepos, true);
check('buildItem：外部仓库为 false', Shared.buildItem(signals(), 'alice').inMyRepos, false);
check('buildItem：缺少登录名时归属为 null', Shared.buildItem(signals(), null).inMyRepos, null);
check('buildItem：子卡位置保留数字', Shared.buildItem(signals({ cardSubPosition: 1 }), 'alice').cardSubPosition, 1);
check('buildItem：非数字子卡位置归 null', Shared.buildItem(signals({ cardSubPosition: '1' }), 'alice').cardSubPosition, null);

check('细类：我 Star 仓库', Shared.buildItem(signals({ actor: 'alice' }), 'alice').eventKey, 'STARRED_REPOSITORY:SELF');
check('细类：别人 Star 我的仓库', Shared.buildItem(signals({ actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'STARRED_REPOSITORY:OTHER_MINE');
check('细类：别人 Star 其他仓库', Shared.buildItem(signals({ actor: 'bob', repo: 'bob/tool' }), 'alice').eventKey, 'STARRED_REPOSITORY:OTHER_OTHER');
check('细类：组织 Star 我的仓库按别人处理', Shared.buildItem(signals({ actor: 'acme', actorIsOrganization: true, repo: 'alice/tool' }), 'alice').eventKey, 'STARRED_REPOSITORY:OTHER_MINE');
check('细类：别人 Fork 我的仓库', Shared.buildItem(signals({ hydroCardType: 'FORKED_REPOSITORY', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'FORKED_REPOSITORY:OTHER_MINE');
check('细类：别人合并 PR', Shared.buildItem(signals({ hydroCardType: 'MERGED_PULL_REQUEST', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'MERGED_PULL_REQUEST:OTHER_MINE');
check('细类：别人开 PR', Shared.buildItem(signals({ hydroCardType: 'PULL_REQUEST', actor: 'bob', repo: 'bob/tool' }), 'alice').eventKey, 'PULL_REQUEST:OTHER_OTHER');
check('细类：别人开 Issue', Shared.buildItem(signals({ hydroCardType: 'ISSUE', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'ISSUE:OTHER_MINE');
check('细类：别人 Release', Shared.buildItem(signals({ hydroCardType: 'RELEASE', actor: 'bob', repo: 'bob/tool' }), 'alice').eventKey, 'RELEASE:OTHER_OTHER');
check('细类：别人转公开我的仓库', Shared.buildItem(signals({ hydroCardType: 'PRIVATE_TO_PUBLIC_REPOSITORY', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'PRIVATE_TO_PUBLIC_REPOSITORY:OTHER_MINE');
check('细类：别人公告', Shared.buildItem(signals({ hydroCardType: 'ANNOUNCEMENT', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'ANNOUNCEMENT:OTHER_MINE');
check('细类：别人把我的仓库加入 Star List', Shared.buildItem(signals({ hydroCardType: 'ADDED_TO_LIST', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'ADDED_TO_LIST:OTHER_MINE');
check('细类：我加入 Star List', Shared.buildItem(signals({ hydroCardType: 'ADDED_TO_LIST', actor: 'alice', repo: 'other/tool' }), 'alice').eventKey, 'ADDED_TO_LIST:SELF');
check('细类：别人创建仓库', Shared.buildItem(signals({ hydroCardType: 'CREATED_REPOSITORY', actor: 'bob', repo: 'bob/new' }), 'alice').eventKey, 'CREATED_REPOSITORY:OTHER');
check('细类：我创建仓库', Shared.buildItem(signals({ hydroCardType: 'CREATED_REPOSITORY', actor: 'alice', repo: 'alice/new' }), 'alice').eventKey, 'CREATED_REPOSITORY:SELF');

check('FOLLOW：别人关注我', Shared.buildItem(signals({ hydroCardType: 'FOLLOW', actor: 'bob', repo: null, targetUser: 'alice' }), 'alice').eventKey, 'FOLLOW:OTHER_ME');
check('FOLLOW：别人关注别人', Shared.buildItem(signals({ hydroCardType: 'FOLLOW', actor: 'bob', repo: null, targetUser: 'carol' }), 'alice').eventKey, 'FOLLOW:OTHER_OTHER');
check('FOLLOW：我关注别人', Shared.buildItem(signals({ hydroCardType: 'FOLLOW', actor: 'alice', repo: null, targetUser: 'bob' }), 'alice').eventKey, 'FOLLOW:SELF');
check('FOLLOW：目标缺失兜底', Shared.buildItem(signals({ hydroCardType: 'FOLLOW', actor: 'bob', repo: null, targetUser: null }), 'alice').eventKey, 'FOLLOW:UNKNOWN_TARGET');
check('FOLLOW：目标 @ 前缀归一', Shared.buildItem(signals({ hydroCardType: 'FOLLOW', actor: 'bob', repo: null, targetUser: ' @Alice ' }), 'alice').eventKey, 'FOLLOW:OTHER_ME');
check('FOLLOW：保留目标与目标角色字段', Shared.buildItem(signals({ hydroCardType: 'FOLLOW', actor: 'bob', repo: null, targetUser: 'alice' }), 'alice').targetRole, 'self');

check('细类：推荐给你保持不变', Shared.buildItem(signals({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'STARRED', actor: null, repo: 'suggest/alpha' }), 'alice').eventKey, 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('细类：关注的人在看保持不变', Shared.buildItem(signals({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'FOLLOWED', actor: null, repo: 'popular/beta' }), 'alice').eventKey, 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('细类：趋势榜保持不变', Shared.buildItem(signals({ hydroCardType: 'TRENDING_REPOSITORY', actor: null, repo: 'trend/x' }), 'alice').eventKey, 'TRENDING_REPOSITORY');
check('细类：未知类型保持不变', Shared.buildItem(signals({ hydroCardType: 'SPONSORED_REPOSITORY', actor: 'bob', repo: 'alice/tool' }), 'alice').eventKey, 'SPONSORED_REPOSITORY');

// ---- Shared.decide / FilterModel 纯裁决 ----
const D = Shared.decide;
const baseItem = (over) => ({
  actor: 'bob',
  actorRole: 'user',
  repo: 'bob/tool',
  eventKey: 'STARRED_REPOSITORY:OTHER_OTHER',
  cardSubPosition: null,
  inMyRepos: false,
  ...over,
});
check('默认全部显示', D(baseItem(), {}), false);
check('细分类型关闭后隐藏', D(baseItem(), { cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false } }), true);
check('其他 Star 细分关闭不影响当前条目', D(baseItem(), { cardTypes: { 'STARRED_REPOSITORY:OTHER_MINE': false, 'STARRED_REPOSITORY:SELF': false } }), false);
check('Star 我的仓库细分只隐藏我的仓库条目', D(baseItem({ inMyRepos: true, repo: 'alice/tool', eventKey: 'STARRED_REPOSITORY:OTHER_MINE' }), { cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false } }), false);
check('未知类型不被类型开关误杀', D(baseItem({ eventKey: 'SPONSORED_REPOSITORY' }), { cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false } }), false);
check('推荐默认细分关闭隐藏', D(baseItem({ eventKey: 'REPOSITORY_RECOMMENDATION:FOR_YOU' }), { cardTypes: { 'REPOSITORY_RECOMMENDATION:FOR_YOU': false } }), true);
check('推荐默认细分关闭不影响关注细分', D(baseItem({ eventKey: 'REPOSITORY_RECOMMENDATION:FOLLOWED' }), { cardTypes: { 'REPOSITORY_RECOMMENDATION:FOR_YOU': false } }), false);
check('关注细分关闭不影响默认细分', D(baseItem({ eventKey: 'REPOSITORY_RECOMMENDATION:FOR_YOU' }), { cardTypes: { 'REPOSITORY_RECOMMENDATION:FOLLOWED': false } }), false);
check('self：自己显示', D(baseItem({ actorRole: 'self' }), { scope: { roleMode: 'self' } }), false);
check('self：用户隐藏', D(baseItem(), { scope: { roleMode: 'self' } }), true);
check('orgs：组织显示', D(baseItem({ actorRole: 'org' }), { scope: { roleMode: 'orgs' } }), false);
check('orgs：用户隐藏', D(baseItem(), { scope: { roleMode: 'orgs' } }), true);
check('users：其他用户显示', D(baseItem(), { scope: { roleMode: 'users' } }), false);
check('users：自己隐藏', D(baseItem({ actorRole: 'self' }), { scope: { roleMode: 'users' } }), true);
check('无发起者不受角色范围影响', D(baseItem({ actor: null, actorRole: null }), { scope: { roleMode: 'self' } }), false);
check('只看我仓库：外部仓库隐藏', D(baseItem({ inMyRepos: false }), { scope: { onlyMyRepos: true } }), true);
check('只看我仓库：自有仓库显示', D(baseItem({ inMyRepos: true }), { scope: { onlyMyRepos: true } }), false);
check('只看我仓库：无仓库条目不隐藏', D(baseItem({ repo: null, inMyRepos: null }), { scope: { onlyMyRepos: true } }), false);
check('只看我仓库：未知用户不隐藏', D(baseItem({ inMyRepos: null }), { scope: { onlyMyRepos: true } }), false);
check('角色与类型叠加', D(baseItem({ actorRole: 'user' }), { cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false }, scope: { roleMode: 'orgs' } }), true);

check('事件大类关闭后隐藏', D(baseItem(), { sections: { '社交动态': false } }), true);
check('其他事件大类关闭不影响当前条目', D(baseItem(), { sections: { '仓库活动': false } }), false);
check('公告细类归属仓库活动大类', D(baseItem({ eventKey: 'ANNOUNCEMENT:OTHER_OTHER' }), { sections: { '仓库活动': false } }), true);
check('其他事件大类关闭不影响公告条目', D(baseItem({ eventKey: 'ANNOUNCEMENT:OTHER_OTHER' }), { sections: { '社交动态': false } }), false);
check('推荐细分归属发现内容大类', D(baseItem({ eventKey: 'REPOSITORY_RECOMMENDATION:FOLLOWED' }), { sections: { '发现内容': false } }), true);
check('关注目标未识别细类归属社交动态', D(baseItem({ eventKey: 'FOLLOW:UNKNOWN_TARGET' }), { sections: { '社交动态': false } }), true);
check('发起者屏蔽（大小写不敏感）', D(baseItem({ actor: 'Bob' }), { blockedActors: ['bob'] }), true);
check('未屏蔽发起者显示', D(baseItem(), { blockedActors: ['alice'] }), false);
check('仓库屏蔽（大小写不敏感）', D(baseItem({ repo: 'Bob/Tool' }), { blockedRepos: ['bob/tool'] }), true);
check('未屏蔽仓库显示', D(baseItem(), { blockedRepos: ['alice/other'] }), false);
check('无发起者不受屏蔽列表影响', D(baseItem({ actor: null, eventKey: null }), { blockedActors: ['bob'] }), false);

// ---- FilterModel：快捷动作与维度切换 ----
const quickItem = baseItem();
const defaultActions = FilterModel.quickActions(quickItem, FilterModel.normalize({}));
check('快捷动作：类型/发起者/仓库三项',
  defaultActions.map((a) => [a.dim, a.label, a.pressed]),
  [['type', '隐藏此类动态', false], ['actor', '隐藏 @bob', false], ['repo', '隐藏此仓库', false]]);
check('快捷动作：未知类型不生成类型按钮',
  FilterModel.quickActions(baseItem({ eventKey: 'SPONSORED_REPOSITORY' }), FilterModel.normalize({})).map((a) => a.dim),
  ['actor', 'repo']);
const hiddenActions = FilterModel.quickActions(quickItem, {
  ...FilterModel.normalize({}),
  cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false },
  blockedActors: ['BOB'],
  blockedRepos: ['bob/tool'],
});
check('快捷动作：隐藏态标签与 aria',
  hiddenActions.map((a) => [a.label, a.pressed]),
  [['恢复此类动态', true], ['恢复 @bob', true], ['恢复此仓库', true]]);
check('快捷动作：类型切换写回细类键', FilterModel.applyQuick(FilterModel.normalize({}), 'type', 'STARRED_REPOSITORY:OTHER_OTHER'), { cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false } });
check('快捷动作：已隐藏细类恢复', FilterModel.applyQuick({ ...FilterModel.normalize({}), cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false } }, 'type', 'STARRED_REPOSITORY:OTHER_OTHER'), { cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': true } });
check('快捷动作：发起者屏蔽', FilterModel.applyQuick(FilterModel.normalize({}), 'actor', 'bob'), { blockedActors: ['bob'] });
check('快捷动作：发起者恢复（大小写不敏感）', FilterModel.applyQuick({ ...FilterModel.normalize({}), blockedActors: ['BOB'] }, 'actor', 'bob'), { blockedActors: [] });
check('快捷动作：仓库屏蔽', FilterModel.applyQuick(FilterModel.normalize({}), 'repo', 'bob/tool'), { blockedRepos: ['bob/tool'] });
check('维度切换：角色单选', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'roleMode', value: 'orgs', checked: true }), { scope: { roleMode: 'orgs' } });
check('维度切换：只看我仓库', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'onlyMyRepos', value: true, checked: true }), { scope: { onlyMyRepos: true } });
check('维度切换：事件大类', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'section', value: '仓库活动', checked: false }), { sections: { '仓库活动': false } });
check('维度切换：事件类型细类', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'cardType', value: 'FOLLOW:OTHER_ME', checked: false }), { cardTypes: { 'FOLLOW:OTHER_ME': false } });

// ---- FilterModel：旧键扇出迁移 ----
check('迁移：Star 旧键关闭扇出到三个细类', FilterModel.normalize({
  cardTypes: { STARRED_REPOSITORY: false },
}).cardTypes, {
  'STARRED_REPOSITORY:OTHER_MINE': false,
  'STARRED_REPOSITORY:OTHER_OTHER': false,
  'STARRED_REPOSITORY:SELF': false,
});
check('迁移：FOLLOW 旧键关闭扇出到四个细类', FilterModel.normalize({
  cardTypes: { FOLLOW: false },
}).cardTypes, {
  'FOLLOW:OTHER_ME': false,
  'FOLLOW:OTHER_OTHER': false,
  'FOLLOW:SELF': false,
  'FOLLOW:UNKNOWN_TARGET': false,
});
check('迁移：创建仓库旧键关闭扇出到两个可达细类', FilterModel.normalize({
  cardTypes: { CREATED_REPOSITORY: false },
}).cardTypes, {
  'CREATED_REPOSITORY:OTHER': false,
  'CREATED_REPOSITORY:SELF': false,
});
check('迁移：ADDED_TO_LIST 旧键扇出', Object.keys(FilterModel.normalize({
  cardTypes: { ADDED_TO_LIST: false },
}).cardTypes).length, 3);
check('迁移：旧键开启只清理不写子键', FilterModel.normalize({
  cardTypes: { STARRED_REPOSITORY: true, ISSUE: false },
}).cardTypes, {
  'ISSUE:OTHER_MINE': false,
  'ISSUE:OTHER_OTHER': false,
  'ISSUE:SELF': false,
});
check('迁移：新细类键优先于旧键 false', FilterModel.normalize({
  cardTypes: { FOLLOW: false, 'FOLLOW:SELF': true },
}).cardTypes, {
  'FOLLOW:SELF': true,
  'FOLLOW:OTHER_ME': false,
  'FOLLOW:OTHER_OTHER': false,
  'FOLLOW:UNKNOWN_TARGET': false,
});
check('迁移：旧推荐键 false 扇出到两个推荐细分', FilterModel.normalize({
  cardTypes: { REPOSITORY_RECOMMENDATION: false },
}).cardTypes, {
  'REPOSITORY_RECOMMENDATION:FOR_YOU': false,
  'REPOSITORY_RECOMMENDATION:FOLLOWED': false,
});
check('迁移：旧推荐键 true 清理且保留显式新键', FilterModel.normalize({
  cardTypes: { REPOSITORY_RECOMMENDATION: false, 'REPOSITORY_RECOMMENDATION:FOR_YOU': true },
}).cardTypes, {
  'REPOSITORY_RECOMMENDATION:FOR_YOU': true,
  'REPOSITORY_RECOMMENDATION:FOLLOWED': false,
});
check('迁移：未知 card_type 布尔设置保留', FilterModel.normalize({
  cardTypes: { SPONSORED_REPOSITORY: false, STARRED_REPOSITORY: false },
}).cardTypes.SPONSORED_REPOSITORY, false);

// ---- FilterModel：面板行描述与分层目录 ----
const panelState = FilterModel.normalize({
  scope: { roleMode: 'orgs', onlyMyRepos: true },
  sections: { '仓库活动': false },
  cardTypes: { 'FOLLOW:OTHER_ME': false, 'STARRED_REPOSITORY:OTHER_MINE': false },
  blockedActors: ['zed'],
  blockedRepos: [],
});
const panelSnapshot = { actors: ['alice', 'bob', 'zed'], repos: ['a/b', 'c/d'] };
const panelGroups = FilterModel.panelGroups(panelState, panelSnapshot);
check('面板描述：分组顺序',
  panelGroups.map((g) => g.title),
  ['角色范围', '事件大类', '社交动态', '仓库活动', '发现内容', '发起者', '仓库']);
check('面板描述：7 个分组', panelGroups.length, 7);
check('面板描述：分区归属 hide/scope',
  panelGroups.map((g) => [g.id, g.zone]),
  [
    ['role', 'scope'], ['sections', 'hide'], ['types-社交动态', 'hide'],
    ['types-仓库活动', 'hide'], ['types-发现内容', 'hide'], ['actors', 'hide'], ['repos', 'hide'],
  ]);
check('面板描述：角色单选与只看我仓库',
  panelGroups[0].rows.map((r) => [r.inputType, r.checked, r.selection.dim, r.selection.value]),
  [
    ['radio', false, 'roleMode', 'all'],
    ['radio', false, 'roleMode', 'self'],
    ['radio', true, 'roleMode', 'orgs'],
    ['radio', false, 'roleMode', 'users'],
    ['checkbox', true, 'onlyMyRepos', true],
  ]);
check('面板描述：事件大类勾选', panelGroups[1].rows.map((r) => [r.dataset.section, r.checked]), [['社交动态', true], ['仓库活动', false], ['发现内容', true]]);

const socialNodes = panelGroups[2].rows;
check('面板描述：社交动态为四个可折叠动作组', socialNodes.map((n) => [n.kind, n.title]), [
  ['typeGroup', 'Star'], ['typeGroup', 'Fork'], ['typeGroup', '关注'], ['typeGroup', '创建仓库'],
]);
const starNode = socialNodes.find((n) => n.parentKey === 'STARRED_REPOSITORY');
check('面板描述：Star 子开关为短标签', starNode.children.map((r) => [r.dataset.eventKey, r.label]),
  [
    ['STARRED_REPOSITORY:OTHER_MINE', '别人 · 我的仓库'],
    ['STARRED_REPOSITORY:OTHER_OTHER', '别人 · 其他仓库'],
    ['STARRED_REPOSITORY:SELF', '我操作'],
  ]);
check('面板描述：类型子开关保留完整检索标签', starNode.children.map((r) => r.resultLabel), [
  '别人 Star 我的仓库', '别人 Star 其他仓库', '我 Star 仓库',
]);
check('面板描述：普通行 resultLabel 回退到 label', panelGroups[0].rows.every((r) => r.resultLabel === r.label), true);
check('面板描述：Star 父组隐藏计数与勾选', [
  starNode.total, starNode.hiddenCount, starNode.children.map((r) => r.checked),
], [3, 1, [false, true, true]]);
const followNode = socialNodes.find((n) => n.parentKey === 'FOLLOW');
check('面板描述：关注四个细类且带隐藏计数', [
  followNode.total, followNode.hiddenCount,
  followNode.children.map((r) => r.checked),
], [4, 1, [false, true, true, true]]);
check('面板描述：发现内容为一个折叠组 + 三个单行', panelGroups[4].rows.map((n) => [n.kind, n.kind === 'typeGroup' ? n.title : n.label]), [
  ['typeGroup', '加入 Star List'],
  ['row', '推荐给你'],
  ['row', '你关注的人在看的'],
  ['row', '趋势榜'],
]);
const leafCount = panelGroups.reduce((sum, g) => sum + g.rows.reduce((n, node) => n + (node.kind === 'typeGroup' ? node.children.length : 1), 0), 0);
check('面板描述：叶子开关总数 36 类型 + 5 角色 + 3 大类 + 3 发起者 + 2 仓库', leafCount, 49);
check('面板描述：发起者列表发现项加已屏蔽项', panelGroups[5].rows.map((r) => [r.dataset.actor, r.checked]), [
  ['alice', true], ['bob', true], ['zed', false],
]);
check('面板描述：仓库列表', panelGroups[6].rows.map((r) => r.dataset.repo), ['a/b', 'c/d']);
check('面板描述：每行带检索索引', panelGroups.every((g) => g.rows.every((node) => (
  node.kind === 'typeGroup'
    ? node.children.every((child) => child.search && child.search.haystack)
    : node.search && node.search.haystack
))), true);

const manyActors = Array.from({ length: 30 }, (_, i) => `actor${i}`);
const cappedGroups = FilterModel.panelGroups(FilterModel.normalize({ blockedActors: ['zzzz'] }), { actors: manyActors, repos: [] });
check('面板描述：发现项上限 24 且保留已屏蔽项',
  [cappedGroups[5].rows.length, cappedGroups[5].rows.at(-1).dataset.actor],
  [25, 'zzzz']);

// ---- FilterModel：分类检索 ----
function visibleLeafRows(view) {
  const out = [];
  for (const group of view.groups) {
    for (const node of group.rows) {
      if (node.kind === 'typeGroup') {
        for (const child of node.children) if (child.visible) out.push(child);
      } else if (node.visible) {
        out.push(node);
      }
    }
  }
  return out;
}
const searchState = FilterModel.normalize({});
const emptyView = FilterModel.panelView(searchState, panelSnapshot, '');
check('检索：空查询不激活且全部可见', [
  emptyView.active, emptyView.matchCount,
  emptyView.groups.every((g) => g.visible && g.rows.every((n) => (
    n.kind === 'typeGroup' ? n.visible && n.children.every((c) => c.visible) : n.visible
  ))),
], [false, 0, true]);

const compactView = FilterModel.panelView(searchState, panelSnapshot, '别人star我的仓库');
check('检索：中文/英文紧凑匹配只命中 Star 别人的我的仓库', [
  compactView.active,
  compactView.matchCount,
  visibleLeafRows(compactView).map((r) => r.dataset.eventKey),
], [true, 1, ['STARRED_REPOSITORY:OTHER_MINE']]);
check('检索：命中父组自动标记可见且其他大组隐藏', [
  compactView.groups.find((g) => g.id === 'types-社交动态').visible,
  compactView.groups.find((g) => g.id === 'role').visible,
  compactView.groups.find((g) => g.id === 'types-仓库活动').visible,
  compactView.groups.find((g) => g.id === 'types-发现内容').visible,
], [true, false, false, false]);
const socialView = compactView.groups.find((g) => g.id === 'types-社交动态');
check('检索：仅目标细类所在折叠组可见', socialView.rows
  .filter((n) => n.kind === 'typeGroup')
  .map((n) => [n.parentKey, n.visible]), [
  ['STARRED_REPOSITORY', true],
  ['FORKED_REPOSITORY', false],
  ['FOLLOW', false],
  ['CREATED_REPOSITORY', false],
]);

const forkView = FilterModel.panelView(searchState, panelSnapshot, 'Fork 我的仓库');
check('检索：多词 AND 匹配 Fork 我的仓库', [
  forkView.matchCount,
  visibleLeafRows(forkView).map((r) => r.dataset.eventKey),
], [1, ['FORKED_REPOSITORY:OTHER_MINE']]);

const aliasView = FilterModel.panelView(searchState, panelSnapshot, '标星 其他仓库');
check('检索：同义词与关系词组合匹配', [
  aliasView.matchCount,
  visibleLeafRows(aliasView).map((r) => r.dataset.eventKey),
], [1, ['STARRED_REPOSITORY:OTHER_OTHER']]);

const actorView = FilterModel.panelView(searchState, panelSnapshot, '@bob');
check('检索：匹配发起者值', [
  actorView.matchCount,
  visibleLeafRows(actorView).map((r) => r.dataset.actor),
], [1, ['bob']]);

const noMatchView = FilterModel.panelView(searchState, panelSnapshot, 'zzz-no-such-filter');
check('检索：无匹配结果', [
  noMatchView.active, noMatchView.matchCount, noMatchView.groups.every((g) => !g.visible),
  visibleLeafRows(noMatchView).length,
], [true, 0, true, 0]);

const hiddenSearchState = FilterModel.normalize({
  cardTypes: { 'STARRED_REPOSITORY:OTHER_MINE': false },
  blockedActors: ['zed'],
});
const hiddenSearchView = FilterModel.panelView(hiddenSearchState, panelSnapshot, '已隐藏');
check('检索：当前生效隐藏条件可检索', [
  hiddenSearchView.matchCount,
  visibleLeafRows(hiddenSearchView).map((r) => r.dataset.eventKey || r.dataset.actor),
], [2, ['STARRED_REPOSITORY:OTHER_MINE', 'zed']]);

const searchStarView = FilterModel.panelView(searchState, panelSnapshot, 'star');
check('检索：动作词命中全部 Star 细类', visibleLeafRows(searchStarView)
  .filter((r) => r.dataset.eventKey && r.dataset.eventKey.startsWith('STARRED_REPOSITORY:'))
  .map((r) => r.dataset.eventKey), [
  'STARRED_REPOSITORY:OTHER_MINE',
  'STARRED_REPOSITORY:OTHER_OTHER',
  'STARRED_REPOSITORY:SELF',
]);

// ---- FilterModel：当前生效条件、方向标签与快捷撤销 ----
const summaryState = FilterModel.normalize({
  scope: { roleMode: 'orgs', onlyMyRepos: true },
  sections: { '仓库活动': false },
  cardTypes: {
    'STARRED_REPOSITORY:OTHER_OTHER': false,
    'FOLLOW:OTHER_ME': false,
    'SPONSORED_REPOSITORY': false,
  },
  blockedActors: ['bob', 'zed'],
  blockedRepos: ['owner/repo'],
});
const activeSummary = FilterModel.activeConditions(summaryState);
check('生效条件：隐藏在前、聚焦范围在后',
  activeSummary.map((entry) => entry.label),
  [
    '事件大类 · 仓库活动',
    '事件类型 · 别人 Star 其他仓库',
    '事件类型 · 别人关注我',
    '事件类型 · SPONSORED_REPOSITORY',
    '发起者 · @bob',
    '发起者 · @zed',
    '仓库 · owner/repo',
    '角色范围 · 只看组织',
    '只看我仓库',
  ]);
check('生效条件：方向标签与方向前缀',
  activeSummary.map((entry) => [entry.kind, entry.directionLabel, entry.displayLabel]),
  [
    ['hide', '隐藏', '隐藏：事件大类 · 仓库活动'],
    ['hide', '隐藏', '隐藏：事件类型 · 别人 Star 其他仓库'],
    ['hide', '隐藏', '隐藏：事件类型 · 别人关注我'],
    ['hide', '隐藏', '隐藏：事件类型 · SPONSORED_REPOSITORY'],
    ['hide', '隐藏', '隐藏：发起者 · @bob'],
    ['hide', '隐藏', '隐藏：发起者 · @zed'],
    ['hide', '隐藏', '隐藏：仓库 · owner/repo'],
    ['scope', '只看', '只看：角色范围 · 只看组织'],
    ['scope', '只看', '只看：我的仓库'],
  ]);
check('生效条件：每项带精确移除选择',
  activeSummary.map((entry) => entry.removeSelection),
  [
    { dim: 'section', value: '仓库活动', checked: true },
    { dim: 'cardType', value: 'STARRED_REPOSITORY:OTHER_OTHER', checked: true },
    { dim: 'cardType', value: 'FOLLOW:OTHER_ME', checked: true },
    { dim: 'cardType', value: 'SPONSORED_REPOSITORY', checked: true },
    { dim: 'actor', value: 'bob', checked: true },
    { dim: 'actor', value: 'zed', checked: true },
    { dim: 'repo', value: 'owner/repo', checked: true },
    { dim: 'roleMode', value: 'all', checked: true },
    { dim: 'onlyMyRepos', value: true, checked: false },
  ]);
check('生效条件：默认无生效条件', FilterModel.activeConditions(FilterModel.normalize({})), []);
check('生效条件：总开关停用时无生效条件', FilterModel.activeConditions(FilterModel.normalize({
  enabled: false,
  scope: { roleMode: 'users' },
  blockedActors: ['bob'],
})), []);
check('生效条件：true 维度不入摘要', FilterModel.activeConditions(FilterModel.normalize({
  sections: { '仓库活动': true },
  cardTypes: { 'FOLLOW:OTHER_ME': true },
})), []);
const clearedSummary = FilterModel.clearConditions(summaryState);
check('清空本地条件：保留 enabled 并重置全部过滤状态', clearedSummary, {
  enabled: true,
  scope: { roleMode: 'all', onlyMyRepos: false },
  sections: {},
  cardTypes: {},
  blockedActors: [],
  blockedRepos: [],
});
check('清空本地条件：停用状态也保留 enabled=false', FilterModel.clearConditions({ ...summaryState, enabled: false }).enabled, false);
check('快捷反馈文案：事件类型用具体细类标签', FilterModel.quickActionTargetLabel('type', 'STARRED_REPOSITORY:OTHER_OTHER'), '别人 Star 其他仓库');
check('快捷反馈文案：FOLLOW 细类标签', FilterModel.quickActionTargetLabel('type', 'FOLLOW:OTHER_ME'), '别人关注我');
check('快捷反馈文案：发起者带 @', FilterModel.quickActionTargetLabel('actor', 'bob'), '@bob');
check('快捷反馈文案：仓库原值', FilterModel.quickActionTargetLabel('repo', 'owner/repo'), 'owner/repo');
check('快捷隐藏判断', [
  FilterModel.isQuickHidden('type', 'FOLLOW:OTHER_ME', { cardTypes: { 'FOLLOW:OTHER_ME': false } }),
  FilterModel.isQuickHidden('actor', 'BOB', { blockedActors: ['bob'] }),
  FilterModel.isQuickHidden('repo', 'owner/repo', {}),
], [true, true, false]);
check('快捷撤销：事件类型恢复勾选', FilterModel.undoQuick(FilterModel.normalize({ cardTypes: { 'FOLLOW:OTHER_ME': false } }), 'type', 'FOLLOW:OTHER_ME'), { cardTypes: { 'FOLLOW:OTHER_ME': true } });
check('快捷撤销：发起者移出屏蔽', FilterModel.undoQuick(FilterModel.normalize({ blockedActors: ['bob', 'carol'] }), 'actor', 'BOB'), { blockedActors: ['carol'] });
check('快捷撤销：仓库移出屏蔽', FilterModel.undoQuick(FilterModel.normalize({ blockedRepos: ['owner/repo'] }), 'repo', 'Owner/Repo'), { blockedRepos: [] });

// ---- Settings adapter interface ----
(async () => {
  const memory = Settings.memoryAdapter();
  const settings = Settings.create(memory);

  check('settings 默认值', await settings.read(), {
    enabled: true,
    scope: { roleMode: 'all', onlyMyRepos: false },
    sections: {},
    cardTypes: {},
    blockedActors: [],
    blockedRepos: [],
  });

  let seen = null;
  settings.subscribe((next) => { seen = next; });

  await settings.patch({ enabled: false });
  check('settings 总开关', settings.get().enabled, false);
  check('settings 订阅收到变更', seen.enabled, false);

  await settings.patch({ scope: { roleMode: 'orgs' } });
  check('settings scope 深合并', settings.get().scope, { roleMode: 'orgs', onlyMyRepos: false });

  await settings.patch({ cardTypes: { 'FOLLOW:OTHER_ME': false } });
  check('settings cardTypes 合并', settings.get().cardTypes, { 'FOLLOW:OTHER_ME': false });

  await settings.patch({ sections: { '仓库活动': false } });
  check('settings sections 合并', settings.get().sections, { '仓库活动': false });
  await settings.patch({ sections: { '发现内容': false } });
  check('settings sections 累加合并', settings.get().sections, { '仓库活动': false, '发现内容': false });

  await settings.patch({ blockedActors: ['bob', 'Bob', ' carol ', ''] });
  check('settings blockedActors 去重清洗', settings.get().blockedActors, ['bob', 'carol']);
  await settings.patch({ blockedRepos: ['other/tool'] });
  check('settings blockedRepos 保存', settings.get().blockedRepos, ['other/tool']);

  await Promise.all([
    settings.patch({ scope: { onlyMyRepos: true } }),
    settings.patch({ cardTypes: { 'STARRED_REPOSITORY:OTHER_OTHER': false } }),
    settings.patch({ blockedActors: ['dave'] }),
    settings.patch({ blockedRepos: ['x/y'] }),
  ]);
  check('settings 并发写入不丢键', [
    settings.get().scope.onlyMyRepos,
    settings.get().cardTypes['STARRED_REPOSITORY:OTHER_OTHER'],
    settings.get().blockedActors,
    settings.get().blockedRepos,
  ], [true, false, ['dave'], ['x/y']]);

  const replaced = await settings.replace({
    enabled: true,
    scope: { roleMode: 'self', onlyMyRepos: true },
    sections: { '社交动态': false },
    cardTypes: { 'FOLLOW:OTHER_ME': false },
    blockedActors: ['bob'],
    blockedRepos: ['a/b'],
  });
  check('settings replace 整态替换', replaced, {
    enabled: true,
    scope: { roleMode: 'self', onlyMyRepos: true },
    sections: { '社交动态': false },
    cardTypes: { 'FOLLOW:OTHER_ME': false },
    blockedActors: ['bob'],
    blockedRepos: ['a/b'],
  });
  check('settings replace 写入存储', (await memory.get())['rgf.sections'], { '社交动态': false });
  const cleared = await settings.replace(FilterModel.clearConditions(settings.get()));
  check('settings replace 清空条件真正移除键', [
    cleared.scope, cleared.sections, cleared.cardTypes, cleared.blockedActors, cleared.blockedRepos,
  ], [
    { roleMode: 'all', onlyMyRepos: false }, {}, {}, [], [],
  ]);
  check('settings replace 清空后存储键为空对象', (await memory.get())['rgf.cardTypes'], {});
  const stable = await settings.replace(cleared);
  check('settings replace 无变更保持状态', stable, cleared);

  const legacyRecMemory = Settings.memoryAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: false, FOLLOW: false },
  });
  const legacyRec = Settings.create(legacyRecMemory);
  check('settings 旧推荐/关注键扇出迁移', (await legacyRec.read()).cardTypes, {
    'REPOSITORY_RECOMMENDATION:FOR_YOU': false,
    'REPOSITORY_RECOMMENDATION:FOLLOWED': false,
    'FOLLOW:OTHER_ME': false,
    'FOLLOW:OTHER_OTHER': false,
    'FOLLOW:SELF': false,
    'FOLLOW:UNKNOWN_TARGET': false,
  });
  const persistedRec = (await legacyRecMemory.get())['rgf.cardTypes'];
  check('settings 迁移后旧键从存储删除', [
    Object.prototype.hasOwnProperty.call(persistedRec, 'REPOSITORY_RECOMMENDATION'),
    Object.prototype.hasOwnProperty.call(persistedRec, 'FOLLOW'),
    persistedRec['FOLLOW:OTHER_ME'],
  ], [false, false, false]);

  const legacyStarMemory = Settings.memoryAdapter({
    'rgf.cardTypes': { STARRED_REPOSITORY: false, 'STARRED_REPOSITORY:SELF': true },
  });
  const legacyStar = Settings.create(legacyStarMemory);
  check('settings 新细类键优先于旧键迁移', (await legacyStar.read()).cardTypes, {
    'STARRED_REPOSITORY:SELF': true,
    'STARRED_REPOSITORY:OTHER_MINE': false,
    'STARRED_REPOSITORY:OTHER_OTHER': false,
  });

  const legacyTrueMemory = Settings.memoryAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: true, ISSUE: false },
  });
  const legacyTrue = Settings.create(legacyTrueMemory);
  check('settings 旧键开启清理后扇出 ISSUE false', (await legacyTrue.read()).cardTypes, {
    'ISSUE:OTHER_MINE': false,
    'ISSUE:OTHER_OTHER': false,
    'ISSUE:SELF': false,
  });

  const legacy = Settings.create(Settings.memoryAdapter({
    'rgf.enabled': false,
    'rgf.nativeGroups': { Stars: false },
  }));
  const legacyState = await legacy.read();
  check('settings 尊重 enabled', legacyState.enabled, false);
  check('settings 忽略旧 nativeGroups 键', 'nativeGroups' in legacyState, false);

  const invalid = Settings.create(Settings.memoryAdapter({
    'rgf.scope': { roleMode: 'bogus', onlyMyRepos: true },
  }));
  check('settings 非法 roleMode 回退', (await invalid.read()).scope, { roleMode: 'all', onlyMyRepos: true });

  const invalidLists = Settings.create(Settings.memoryAdapter({
    'rgf.blockedActors': ['alice', 'ALICE', 42, '  '],
    'rgf.blockedRepos': 'not-an-array',
    'rgf.sections': { '仓库活动': false, bogus: 'yes' },
  }));
  const invalidListState = await invalidLists.read();
  check('settings 屏蔽发起者清洗与去重', invalidListState.blockedActors, ['alice']);
  check('settings 非法 blockedRepos 回退空数组', invalidListState.blockedRepos, []);
  check('settings sections 仅保留布尔值', invalidListState.sections, { '仓库活动': false });

  console.log(`\n${passed} 通过, ${failed} 失败`);
  process.exit(failed ? 1 : 0);
})();
