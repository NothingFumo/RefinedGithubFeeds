// RefinedGithubFeeds - 零依赖单元测试
// 覆盖：taxonomy 完整性、classifyCard 回退、decide 纯裁决、settings 合并与订阅。
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = path.join(__dirname, '..', 'src');
const source = ['taxonomy.js', 'shared.js', 'settings.js']
  .map((file) => fs.readFileSync(path.join(root, file), 'utf8'))
  .join('\n');

const ctx = { console };
vm.createContext(ctx);
const api = vm.runInContext(
  source + '\n;({ NATIVE_GROUP_DEFS, CARD_TYPES, CARD_SECTION_ORDER, CARD_SECTION_DEFS, RECOMMENDATION_FOR_YOU, RECOMMENDATION_FOLLOWED, classifyCard, decide, createSettings, memorySettingsAdapter, isLocalGroup, groupForType, cardTypesBySection, sectionDef, sectionForType, listHas, resolveEventKey });',
  ctx,
);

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
const groups = api.NATIVE_GROUP_DEFS;
const types = api.CARD_TYPES;
check('原生分组数量为 9', groups.length, 9);
check('8 个分组 + 1 个开关', [groups.filter((g) => g.kind === 'group').length, groups.filter((g) => g.kind === 'toggle').length], [8, 1]);
check('开关只有 StarredRelationships', groups.filter((g) => g.kind === 'toggle').map((g) => g.name), ['StarredRelationships']);
check('每个分组有 mode', groups.every((g) => g.mode === 'local' || g.mode === 'pass-through'), true);
check('local 分组至少有一个类型', groups.filter((g) => g.mode === 'local').every((g) => g.types.length > 0), true);
check('pass-through 分组没有本地类型', groups.filter((g) => g.mode === 'pass-through').every((g) => g.types.length === 0), true);
check('类型总数为 14', types.length, 14);
check('类型不重复', new Set(types.map((t) => t.type)).size, types.length);
check('每个类型都有标签/描述/图标/分组', types.every((t) => t.label && t.desc && t.icon && t.section && t.nativeGroup), true);
check('每个类型都归属 local 分组', types.every((t) => api.groupForType(t.type)?.mode === 'local'), true);
check('每个类型都被其分组声明', types.every((t) => api.groupForType(t.type)?.types.includes(t.type)), true);
check('分组声明的类型与类型表一一对应',
  groups.flatMap((g) => g.types).sort(),
  types.map((t) => t.type).sort());
check('PULL_REQUEST 有细粒度开关', types.some((t) => t.type === 'PULL_REQUEST'), true);
check('ISSUE 有细粒度开关', types.some((t) => t.type === 'ISSUE'), true);
check('三个展示分组', api.CARD_SECTION_ORDER, ['社交动态', '仓库活动', '发现内容']);
check('展示分组数量', api.cardTypesBySection().map((s) => [s.section, s.types.length]), [['社交动态', 4], ['仓库活动', 6], ['发现内容', 4]]);
check('每个展示分组都有定义', api.CARD_SECTION_ORDER.every((name) => !!api.sectionDef(name)), true);
check('类型展示分组均在目录内', types.every((t) => api.CARD_SECTION_ORDER.includes(t.section)), true);
check('Announcements 是 local', api.isLocalGroup('Announcements'), true);
check('Sponsors 是 pass-through', api.isLocalGroup('Sponsors'), false);
check('Stars 是 local', api.isLocalGroup('Stars'), true);
check('ISSUE 归属 RepositoryActivity', api.groupForType('ISSUE').name, 'RepositoryActivity');
check('ANNOUNCEMENT 归属 Announcements', api.groupForType('ANNOUNCEMENT').name, 'Announcements');
check('ANNOUNCEMENT 展示分组', api.sectionForType('ANNOUNCEMENT'), '仓库活动');
check('推荐细分为两个独立类型', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .map((t) => t.type), [api.RECOMMENDATION_FOR_YOU, api.RECOMMENDATION_FOLLOWED]);
check('推荐细分标签', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .map((t) => t.label), ['推荐给你', '你关注的人在看的']);
check('推荐细分归属 Recommendations', types
  .filter((t) => t.type.startsWith('REPOSITORY_RECOMMENDATION'))
  .every((t) => api.groupForType(t.type).name === 'Recommendations'), true);

// ---- resolveEventKey ----
const R = api.resolveEventKey;
check('FOLLOWED 关系映射关注细类', R('REPOSITORY_RECOMMENDATION', 'FOLLOWED'), api.RECOMMENDATION_FOLLOWED);
check('FOLLOWED 大小写不敏感', R('REPOSITORY_RECOMMENDATION', 'followed'), api.RECOMMENDATION_FOLLOWED);
check('STARRED 关系映射默认推荐', R('REPOSITORY_RECOMMENDATION', 'STARRED'), api.RECOMMENDATION_FOR_YOU);
check('CONTRIBUTED 关系映射默认推荐', R('REPOSITORY_RECOMMENDATION', 'CONTRIBUTED'), api.RECOMMENDATION_FOR_YOU);
check('缺失关系映射默认推荐', R('REPOSITORY_RECOMMENDATION', null), api.RECOMMENDATION_FOR_YOU);
check('其他类型保留原值', R('ISSUE', 'FOLLOWED'), 'ISSUE');
check('空 card_type 返回 null', R(null, 'FOLLOWED'), null);

// ---- classifyCard 回退 ----
const C = api.classifyCard;
check('hydro 主锚点优先', C({ hydroCardType: 'ISSUE', text: 'starred', iconClasses: 'octicon-feed-star' }), 'ISSUE');
check('hydro 推荐 FOLLOWED 细分', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'FOLLOWED' }), api.RECOMMENDATION_FOLLOWED);
check('hydro 推荐 STARRED 细分', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION', hydroRelationship: 'STARRED' }), api.RECOMMENDATION_FOR_YOU);
check('hydro 推荐缺失关系细分', C({ hydroCardType: 'REPOSITORY_RECOMMENDATION' }), api.RECOMMENDATION_FOR_YOU);
check('hydro 未知类型保留原值', C({ hydroCardType: 'SPONSORED_REPOSITORY' }), 'SPONSORED_REPOSITORY');
check('推荐文案', C({ text: 'Recommended for you' }), api.RECOMMENDATION_FOR_YOU);
check('关注的人在看文案', C({ text: 'Popular among people you follow' }), api.RECOMMENDATION_FOLLOWED);
check('关注的人在看项目文案', C({ text: 'Popular projects among people you follow' }), api.RECOMMENDATION_FOLLOWED);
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

// ---- decide 纯裁决 ----
const D = api.decide;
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
check('推荐默认细分关闭隐藏', D(baseItem({ eventKey: api.RECOMMENDATION_FOR_YOU }), { cardTypes: { [api.RECOMMENDATION_FOR_YOU]: false } }), true);
check('推荐默认细分关闭不影响关注细分', D(baseItem({ eventKey: api.RECOMMENDATION_FOLLOWED }), { cardTypes: { [api.RECOMMENDATION_FOR_YOU]: false } }), false);
check('关注细分关闭不影响默认细分', D(baseItem({ eventKey: api.RECOMMENDATION_FOR_YOU }), { cardTypes: { [api.RECOMMENDATION_FOLLOWED]: false } }), false);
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
check('推荐细分归属发现内容大类', D(baseItem({ eventKey: api.RECOMMENDATION_FOLLOWED }), { sections: { '发现内容': false } }), true);
check('发起者屏蔽（大小写不敏感）', D(baseItem({ actor: 'Bob' }), { blockedActors: ['bob'] }), true);
check('未屏蔽发起者显示', D(baseItem(), { blockedActors: ['alice'] }), false);
check('仓库屏蔽（大小写不敏感）', D(baseItem({ repo: 'Bob/Tool' }), { blockedRepos: ['bob/tool'] }), true);
check('未屏蔽仓库显示', D(baseItem(), { blockedRepos: ['alice/other'] }), false);
check('无发起者不受屏蔽列表影响', D(baseItem({ actor: null, eventKey: null }), { blockedActors: ['bob'] }), false);
check('listHas 大小写不敏感', api.listHas('Alice', ['alice']), true);
check('listHas 空列表', api.listHas('alice', []), false);

// ---- settings ----
(async () => {
  const adapter = api.memorySettingsAdapter();
  const settings = api.createSettings(adapter);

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

  const legacyRec = api.createSettings(api.memorySettingsAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: false, FOLLOW: false },
  }));
  check('settings 旧推荐键迁移为两个细分关闭', (await legacyRec.read()).cardTypes, {
    FOLLOW: false,
    [api.RECOMMENDATION_FOR_YOU]: false,
    [api.RECOMMENDATION_FOLLOWED]: false,
  });

  const legacyTrue = api.createSettings(api.memorySettingsAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: true, ISSUE: false },
  }));
  check('settings 旧推荐键开启时仅清理旧键', (await legacyTrue.read()).cardTypes, { ISSUE: false });

  const legacyMixed = api.createSettings(api.memorySettingsAdapter({
    'rgf.cardTypes': { REPOSITORY_RECOMMENDATION: false, [api.RECOMMENDATION_FOR_YOU]: true },
  }));
  check('settings 新细分键优先于旧键迁移', (await legacyMixed.read()).cardTypes, {
    [api.RECOMMENDATION_FOR_YOU]: true,
    [api.RECOMMENDATION_FOLLOWED]: false,
  });

  const legacy = api.createSettings(api.memorySettingsAdapter({
    'rgf.enabled': false,
    'rgf.nativeGroups': { Stars: false },
  }));
  const legacyState = await legacy.read();
  check('settings 尊重 enabled', legacyState.enabled, false);
  check('settings 忽略旧 nativeGroups 键', 'nativeGroups' in legacyState, false);

  const invalid = api.createSettings(api.memorySettingsAdapter({
    'rgf.scope': { roleMode: 'bogus', onlyMyRepos: true },
  }));
  check('settings 非法 roleMode 回退', (await invalid.read()).scope, { roleMode: 'all', onlyMyRepos: true });

  const invalidLists = api.createSettings(api.memorySettingsAdapter({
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
