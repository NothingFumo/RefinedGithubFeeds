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
check('8 个分组 + 1 个开关', [groups.filter((g) => g.kind === 'group').length, groups.filter((g) => g.kind === 'toggle').length], [8, 1]);
check('开关只有 StarredRelationships', groups.filter((g) => g.kind === 'toggle').map((g) => g.name), ['StarredRelationships']);
check('每个分组有 mode', groups.every((g) => g.mode === 'local' || g.mode === 'pass-through'), true);
check('local 分组至少有一个类型', groups.filter((g) => g.mode === 'local').every((g) => g.types.length > 0), true);
check('pass-through 分组没有本地类型', groups.filter((g) => g.mode === 'pass-through').every((g) => g.types.length === 0), true);
check('类型总数为 14', types.length, 14);
check('类型不重复', new Set(types.map((t) => t.type)).size, types.length);
check('每个类型都有标签/描述/图标/分组', types.every((t) => t.label && t.desc && t.icon && t.section && t.nativeGroup), true);
check('每个类型都归属 local 分组', types.every((t) => Taxonomy.groupForType(t.type)?.mode === 'local'), true);
check('每个类型都被其分组声明', types.every((t) => Taxonomy.groupForType(t.type)?.types.includes(t.type)), true);
check('分组声明的类型与类型表一一对应',
  groups.flatMap((g) => g.types).sort(),
  types.map((t) => t.type).sort());
check('PULL_REQUEST 有细粒度开关', types.some((t) => t.type === 'PULL_REQUEST'), true);
check('ISSUE 有细粒度开关', types.some((t) => t.type === 'ISSUE'), true);
check('三个展示分组', Taxonomy.CARD_SECTION_ORDER, ['社交动态', '仓库活动', '发现内容']);
check('展示分组数量', Taxonomy.cardTypesBySection().map((s) => [s.section, s.types.length]), [['社交动态', 4], ['仓库活动', 6], ['发现内容', 4]]);
check('每个展示分组都有定义', Taxonomy.CARD_SECTION_ORDER.every((name) => !!Taxonomy.sectionDef(name)), true);
check('类型展示分组均在目录内', types.every((t) => Taxonomy.CARD_SECTION_ORDER.includes(t.section)), true);
check('Announcements 是 local', Taxonomy.isLocalGroup('Announcements'), true);
check('Sponsors 是 pass-through', Taxonomy.isLocalGroup('Sponsors'), false);
check('Stars 是 local', Taxonomy.isLocalGroup('Stars'), true);
check('ISSUE 归属 RepositoryActivity', Taxonomy.groupForType('ISSUE').name, 'RepositoryActivity');
check('ANNOUNCEMENT 归属 Announcements', Taxonomy.groupForType('ANNOUNCEMENT').name, 'Announcements');
check('ANNOUNCEMENT 展示分组', Taxonomy.sectionForType('ANNOUNCEMENT'), '仓库活动');
check('推荐细分为两个独立类型', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .map((t) => t.type), ['REPOSITORY_RECOMMENDATION:FOR_YOU', 'REPOSITORY_RECOMMENDATION:FOLLOWED']);
check('推荐细分标签', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .map((t) => t.label), ['推荐给你', '你关注的人在看的']);
check('推荐细分归属 Recommendations', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .every((t) => Taxonomy.groupForType(t.type).name === 'Recommendations'), true);

// ---- Shared.classifyCard ----
const C = Shared.classifyCard;
check('FOLLOWED 关系映射关注细类', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'FOLLOWED' }), 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('FOLLOWED 大小写不敏感', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'followed' }), 'REPOSITORY_RECOMMENDATION:FOLLOWED');
check('STARRED 关系映射默认推荐', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'STARRED' }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('CONTRIBUTED 关系映射默认推荐', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'CONTRIBUTED' }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('缺失关系映射默认推荐', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: null }), 'REPOSITORY_RECOMMENDATION:FOR_YOU');
check('其他类型保留原值', C({ hydroCardType: 'ISSUE', hydroRelationship: 'FOLLOWED' }), 'ISSUE');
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

// ---- Shared.buildItem ----
const signals = (over) => ({
  actor: 'bob',
  actorIsOrganization: false,
  repo: 'bob/tool',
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

// ---- Shared.decide / FilterModel 纯裁决 ----
const D = Shared.decide;
const baseItem = (over) => ({
  actor: 'bob',
  actorRole: 'user',
  repo: 'bob/tool',
  eventKey: 'STARRED_REPOSITORY',
  cardSubPosition: null,
  inMyRepos: false,
  ...over,
});

check('默认全部显示', D(baseItem(), {}), false);
check('类型关闭后隐藏', D(baseItem(), { cardTypes: { STARRED_REPOSITORY: false } }), true);
check('未知类型不被类型开关误杀', D(baseItem({ eventKey: 'SPONSORED_REPOSITORY' }), { cardTypes: { STARRED_REPOSITORY: false } }), false);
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
check('角色与类型叠加', D(baseItem({ actorRole: 'user' }), { cardTypes: { STARRED_REPOSITORY: false }, scope: { roleMode: 'orgs' } }), true);

check('事件大类关闭后隐藏', D(baseItem(), { sections: { '社交动态': false } }), true);
check('其他事件大类关闭不影响当前条目', D(baseItem(), { sections: { '仓库活动': false } }), false);
check('公告归属仓库活动大类', D(baseItem({ eventKey: 'ANNOUNCEMENT' }), { sections: { '仓库活动': false } }), true);
check('其他事件大类关闭不影响公告条目', D(baseItem({ eventKey: 'ANNOUNCEMENT' }), { sections: { '社交动态': false } }), false);
check('推荐细分归属发现内容大类', D(baseItem({ eventKey: 'REPOSITORY_RECOMMENDATION:FOLLOWED' }), { sections: { '发现内容': false } }), true);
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
  cardTypes: { STARRED_REPOSITORY: false },
  blockedActors: ['BOB'],
  blockedRepos: ['bob/tool'],
});
check('快捷动作：隐藏态标签与 aria',
  hiddenActions.map((a) => [a.label, a.pressed]),
  [['恢复此类动态', true], ['恢复 @bob', true], ['恢复此仓库', true]]);
check('快捷动作：类型切换写回 checked', FilterModel.applyQuick(FilterModel.normalize({}), 'type', 'STARRED_REPOSITORY'), { cardTypes: { STARRED_REPOSITORY: false } });
check('快捷动作：已隐藏类型恢复', FilterModel.applyQuick({ ...FilterModel.normalize({}), cardTypes: { STARRED_REPOSITORY: false } }, 'type', 'STARRED_REPOSITORY'), { cardTypes: { STARRED_REPOSITORY: true } });
check('快捷动作：发起者屏蔽', FilterModel.applyQuick(FilterModel.normalize({}), 'actor', 'bob'), { blockedActors: ['bob'] });
check('快捷动作：发起者恢复（大小写不敏感）', FilterModel.applyQuick({ ...FilterModel.normalize({}), blockedActors: ['BOB'] }, 'actor', 'bob'), { blockedActors: [] });
check('快捷动作：仓库屏蔽', FilterModel.applyQuick(FilterModel.normalize({}), 'repo', 'bob/tool'), { blockedRepos: ['bob/tool'] });
check('维度切换：角色单选', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'roleMode', value: 'orgs', checked: true }), { scope: { roleMode: 'orgs' } });
check('维度切换：只看我仓库', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'onlyMyRepos', value: true, checked: true }), { scope: { onlyMyRepos: true } });
check('维度切换：事件大类', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'section', value: '仓库活动', checked: false }), { sections: { '仓库活动': false } });
check('维度切换：事件类型', FilterModel.applySelection(FilterModel.normalize({}), { dim: 'cardType', value: 'FOLLOW', checked: false }), { cardTypes: { FOLLOW: false } });

// ---- FilterModel：面板行描述 ----
const panelState = FilterModel.normalize({
  scope: { roleMode: 'orgs', onlyMyRepos: true },
  sections: { '仓库活动': false },
  cardTypes: { FOLLOW: false },
  blockedActors: ['zed'],
  blockedRepos: [],
});
const panelSnapshot = { actors: ['alice', 'bob', 'zed'], repos: ['a/b', 'c/d'] };
const panelGroups = FilterModel.panelGroups(panelState, panelSnapshot);
check('面板描述：分组顺序',
  panelGroups.map((g) => g.title),
  ['角色范围', '事件大类', '社交动态', '仓库活动', '发现内容', '发起者', '仓库']);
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
check('面板描述：类型勾选', panelGroups[2].rows.find((r) => r.dataset.eventKey === 'FOLLOW').checked, false);
check('面板描述：发起者列表发现项加已屏蔽项', panelGroups[5].rows.map((r) => r.dataset.actor), ['alice', 'bob', 'zed']);
check('面板描述：已屏蔽发起者取消勾选', panelGroups[5].rows.find((r) => r.dataset.actor === 'zed').checked, false);
check('面板描述：仓库列表', panelGroups[6].rows.map((r) => r.dataset.repo), ['a/b', 'c/d']);
const manyActors = Array.from({ length: 30 }, (_, i) => `actor${i}`);
const cappedGroups = FilterModel.panelGroups(FilterModel.normalize({ blockedActors: ['zzzz'] }), { actors: manyActors, repos: [] });
check('面板描述：发现项上限 24 且保留已屏蔽项',
  [cappedGroups[5].rows.length, cappedGroups[5].rows.at(-1).dataset.actor],
  [25, 'zzzz']);

// ---- FilterModel：隐藏摘要与快捷撤销 ----
const summaryState = FilterModel.normalize({
  scope: { roleMode: 'orgs', onlyMyRepos: true },
  sections: { '仓库活动': false },
  cardTypes: { FOLLOW: false, 'SPONSORED_REPOSITORY': false },
  blockedActors: ['bob', 'zed'],
  blockedRepos: ['owner/repo'],
});
check('隐藏摘要：按 Filter 面板顺序列出全部生效条件',
  FilterModel.hiddenConditions(summaryState).map((entry) => entry.label),
  [
    '角色范围 · 只看组织',
    '只看我仓库',
    '展示大类 · 仓库活动',
    '事件类型 · 关注（FOLLOW）',
    '事件类型 · SPONSORED_REPOSITORY',
    '发起者 · @bob',
    '发起者 · @zed',
    '仓库 · owner/repo',
  ]);
check('隐藏摘要：默认无隐藏条件', FilterModel.hiddenConditions(FilterModel.normalize({})), []);
check('隐藏摘要：总开关停用时无生效条件', FilterModel.hiddenConditions(FilterModel.normalize({
  enabled: false,
  scope: { roleMode: 'users' },
  blockedActors: ['bob'],
})), []);
check('隐藏摘要：未启用维度不入摘要', FilterModel.hiddenConditions(FilterModel.normalize({
  sections: { '仓库活动': true },
  cardTypes: { FOLLOW: true },
})), []);
check('快捷反馈文案：事件类型用具体标签', FilterModel.quickActionTargetLabel('type', 'STARRED_REPOSITORY'), 'Star（仓库被 star）');
check('快捷反馈文案：发起者带 @', FilterModel.quickActionTargetLabel('actor', 'bob'), '@bob');
check('快捷反馈文案：仓库原值', FilterModel.quickActionTargetLabel('repo', 'owner/repo'), 'owner/repo');
check('快捷隐藏判断', [
  FilterModel.isQuickHidden('type', 'FOLLOW', { cardTypes: { FOLLOW: false } }),
  FilterModel.isQuickHidden('actor', 'BOB', { blockedActors: ['bob'] }),
  FilterModel.isQuickHidden('repo', 'owner/repo', {}),
], [true, true, false]);
check('快捷撤销：事件类型恢复勾选', FilterModel.undoQuick(FilterModel.normalize({ cardTypes: { FOLLOW: false } }), 'type', 'FOLLOW'), { cardTypes: { FOLLOW: true } });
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

  await settings.patch({ cardTypes: { FOLLOW: false } });
  check('settings cardTypes 合并', settings.get().cardTypes, { FOLLOW: false });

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
    settings.patch({ cardTypes: { STARRED_REPOSITORY: false } }),
    settings.patch({ blockedActors: ['dave'] }),
    settings.patch({ blockedRepos: ['x/y'] }),
  ]);
  check('settings 并发写入不丢键', [
    settings.get().scope.onlyMyRepos,
    settings.get().cardTypes.STARRED_REPOSITORY,
    settings.get().blockedActors,
    settings.get().blockedRepos,
  ], [true, false, ['dave'], ['x/y']]);

  const legacyRec = Settings.create(Settings.memoryAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: false, FOLLOW: false },
  }));
  check('settings 旧推荐键迁移为两个细分关闭', (await legacyRec.read()).cardTypes, {
    FOLLOW: false,
    'REPOSITORY_RECOMMENDATION:FOR_YOU': false,
    'REPOSITORY_RECOMMENDATION:FOLLOWED': false,
  });

  const legacyTrue = Settings.create(Settings.memoryAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: true, ISSUE: false },
  }));
  check('settings 旧推荐键开启时仅清理旧键', (await legacyTrue.read()).cardTypes, { ISSUE: false });

  const legacyMixed = Settings.create(Settings.memoryAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: false, 'REPOSITORY_RECOMMENDATION:FOR_YOU': true },
  }));
  check('settings 新细分键优先于旧键迁移', (await legacyMixed.read()).cardTypes, {
    'REPOSITORY_RECOMMENDATION:FOR_YOU': true,
    'REPOSITORY_RECOMMENDATION:FOLLOWED': false,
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
