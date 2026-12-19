// RefinedGithubFeeds - 事件类型目录（Taxonomy）
// 单一事实源：原生分组、卡片类型、展示分组、图标与描述都在这里声明。
// 其他模块只读取，不再各自维护 card_type 映射。
'use strict';

// 原生 /feed Filter 的 9 个维度（8 个分组 + 1 个布尔开关）。
// mode = 'local'：扩展有对应细粒度类型；mode = 'pass-through'：完全交给 GitHub。
// kind = 'group'：普通分组；kind = 'toggle'：布尔开关（StarredRelationships）。
const NATIVE_GROUP_DEFS = [
  {
    name: 'Announcements',
    label: 'Announcements',
    kind: 'group',
    mode: 'local',
    types: ['ANNOUNCEMENT'],
    icon: 'megaphone',
    desc: '来自仓库的特殊讨论帖',
  },
  {
    name: 'Releases',
    label: 'Releases',
    kind: 'group',
    mode: 'local',
    types: ['RELEASE'],
    icon: 'tag',
    desc: '来自仓库的更新帖',
  },
  {
    name: 'Sponsors',
    label: 'Sponsors',
    kind: 'group',
    mode: 'pass-through',
    types: [],
    icon: 'heart',
    desc: '正在被赞助的相关项目或人物',
  },
  {
    name: 'Stars',
    label: 'Stars',
    kind: 'group',
    mode: 'local',
    types: ['STARRED_REPOSITORY'],
    icon: 'star',
    desc: '人们正在 star 的仓库',
  },
  {
    name: 'Repositories',
    label: 'Repositories',
    kind: 'group',
    mode: 'local',
    types: ['FORKED_REPOSITORY', 'PRIVATE_TO_PUBLIC_REPOSITORY', 'CREATED_REPOSITORY'],
    icon: 'repo',
    desc: '人们创建或 fork 的仓库',
  },
  {
    name: 'RepositoryActivity',
    label: 'Repository activity',
    kind: 'group',
    mode: 'local',
    types: ['MERGED_PULL_REQUEST', 'PULL_REQUEST', 'ISSUE'],
    icon: 'repo',
    desc: '来自仓库的 Issue 与拉取请求',
  },
  {
    name: 'Follows',
    label: 'Follows',
    kind: 'group',
    mode: 'local',
    types: ['FOLLOW'],
    icon: 'personAdd',
    desc: '人们正在关注谁',
  },
  {
    name: 'Recommendations',
    label: 'Recommendations',
    kind: 'group',
    mode: 'local',
    types: [
      'ADDED_TO_LIST',
      'REPOSITORY_RECOMMENDATION:FOR_YOU',
      'REPOSITORY_RECOMMENDATION:FOLLOWED',
      'TRENDING_REPOSITORY',
    ],
    icon: 'markGithub',
    desc: '你可能喜欢的仓库与人物',
  },
  {
    name: 'StarredRelationships',
    label: 'Include events from starred repositories',
    kind: 'toggle',
    mode: 'pass-through',
    types: [],
    icon: 'repo',
    desc: '包含来自已 star 仓库的事件',
  },
];

// 注入区块的展示顺序与分组。
const CARD_SECTION_ORDER = ['社交动态', '仓库活动', '发现内容'];

// 展示分组开关的默认与文案：与 CARD_TYPES.section 一一对应。
const CARD_SECTION_DEFS = {
  '社交动态': { icon: 'people', desc: 'Star、Fork、关注与创建仓库' },
  '仓库活动': { icon: 'repo', desc: 'PR、Issue、Release、公告与仓库状态' },
  '发现内容': { icon: 'markGithub', desc: '推荐、趋势榜与 Star List' },
};

// 推荐类原始 card_type 与按关系来源拆出的两个过滤键。
const RECOMMENDATION_TYPE = 'REPOSITORY_RECOMMENDATION';
const RECOMMENDATION_FOR_YOU = 'REPOSITORY_RECOMMENDATION:FOR_YOU';
const RECOMMENDATION_FOLLOWED = 'REPOSITORY_RECOMMENDATION:FOLLOWED';

// 细粒度类型：只声明能被扩展稳定识别并本地隐藏的事件类型。
// 原生分组里没有对应类型的维度（Sponsors / StarredRelationships）
// 走 pass-through，不在这里伪造开关。
const CARD_TYPES = [
  {
    type: 'STARRED_REPOSITORY',
    label: 'Star（仓库被 star）',
    desc: '仓库被 star',
    section: '社交动态',
    nativeGroup: 'Stars',
    icon: 'star',
  },
  {
    type: 'FORKED_REPOSITORY',
    label: 'Fork（仓库被 fork）',
    desc: '仓库被 fork',
    section: '社交动态',
    nativeGroup: 'Repositories',
    icon: 'repo',
  },
  {
    type: 'FOLLOW',
    label: '关注（FOLLOW）',
    desc: '用户关注了某人',
    section: '社交动态',
    nativeGroup: 'Follows',
    icon: 'personAdd',
  },
  {
    type: 'CREATED_REPOSITORY',
    label: '创建仓库',
    desc: '创建了新仓库',
    section: '社交动态',
    nativeGroup: 'Repositories',
    icon: 'repo',
  },
  {
    type: 'MERGED_PULL_REQUEST',
    label: 'PR 合并',
    desc: '拉取请求被合并',
    section: '仓库活动',
    nativeGroup: 'RepositoryActivity',
    icon: 'repo',
  },
  {
    type: 'PULL_REQUEST',
    label: '新 PR',
    desc: '新拉取请求',
    section: '仓库活动',
    nativeGroup: 'RepositoryActivity',
    icon: 'repo',
  },
  {
    type: 'ISSUE',
    label: 'Issue',
    desc: '新 Issue',
    section: '仓库活动',
    nativeGroup: 'RepositoryActivity',
    icon: 'repo',
  },
  {
    type: 'RELEASE',
    label: 'Release 发布',
    desc: '发布新版本',
    section: '仓库活动',
    nativeGroup: 'Releases',
    icon: 'tag',
  },
  {
    type: 'PRIVATE_TO_PUBLIC_REPOSITORY',
    label: '私有转公开',
    desc: '仓库从私有转为公开',
    section: '仓库活动',
    nativeGroup: 'Repositories',
    icon: 'repo',
  },
  {
    type: 'ANNOUNCEMENT',
    label: '公告（Announcements）',
    desc: '仓库发布公告或讨论帖',
    section: '仓库活动',
    nativeGroup: 'Announcements',
    icon: 'megaphone',
  },
  {
    type: 'ADDED_TO_LIST',
    label: '加入 Star List',
    desc: '加入 Star List',
    section: '发现内容',
    nativeGroup: 'Recommendations',
    icon: 'star',
  },
  {
    type: 'REPOSITORY_RECOMMENDATION:FOR_YOU',
    label: '推荐给你',
    desc: 'Recommended for you · 基于你 star 或贡献过的仓库',
    section: '发现内容',
    nativeGroup: 'Recommendations',
    icon: 'markGithub',
  },
  {
    type: 'REPOSITORY_RECOMMENDATION:FOLLOWED',
    label: '你关注的人在看的',
    desc: 'Popular among people you follow · 你关注的人正在关注的仓库',
    section: '发现内容',
    nativeGroup: 'Recommendations',
    icon: 'markGithub',
  },
  {
    type: 'TRENDING_REPOSITORY',
    label: '趋势榜',
    desc: 'Trending repositories',
    section: '发现内容',
    nativeGroup: 'Recommendations',
    icon: 'star',
  },
];

// GitHub 原生 Feed 过滤面板 octicon 路径（16x16 viewBox）。
const OCTICON_PATHS = {
  heart: 'm8 14.25.345.666a.75.75 0 0 1-.69 0l-.008-.004-.018-.01a7.152 7.152 0 0 1-.31-.17 22.055 22.055 0 0 1-3.434-2.414C2.045 10.731 0 8.35 0 5.5 0 2.836 2.086 1 4.25 1 5.797 1 7.153 1.802 8 3.02 8.847 1.802 10.203 1 11.75 1 13.914 1 16 2.836 16 5.5c0 2.85-2.045 5.231-3.885 6.818a22.066 22.066 0 0 1-3.744 2.584l-.018.01-.006.003h-.002ZM4.25 2.5c-1.336 0-2.75 1.164-2.75 3 0 2.15 1.58 4.144 3.365 5.682A20.58 20.58 0 0 0 8 13.393a20.58 20.58 0 0 0 3.135-2.211C12.92 9.644 14.5 7.65 14.5 5.5c0-1.836-1.414-3-2.75-3-1.373 0-2.609.986-3.029 2.456a.749.749 0 0 1-1.442 0C6.859 3.486 5.623 2.5 4.25 2.5Z',
  markGithub: 'M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656',
  megaphone: 'M3.25 9a.75.75 0 0 1 .75.75c0 2.142.456 3.828.733 4.653a.122.122 0 0 0 .05.064.212.212 0 0 0 .117.033h1.31c.085 0 .18-.042.258-.152a.45.45 0 0 0 .075-.366A16.743 16.743 0 0 1 6 9.75a.75.75 0 0 1 1.5 0c0 1.588.25 2.926.494 3.85.293 1.113-.504 2.4-1.783 2.4H4.9c-.686 0-1.35-.41-1.589-1.12A16.4 16.4 0 0 1 2.5 9.75.75.75 0 0 1 3.25 9Z',
  personAdd: 'M7.9 8.548h-.001a5.528 5.528 0 0 1 3.1 4.659.75.75 0 1 1-1.498.086A4.01 4.01 0 0 0 5.5 9.5a4.01 4.01 0 0 0-4.001 3.793.75.75 0 1 1-1.498-.085 5.527 5.527 0 0 1 3.1-4.66 3.5 3.5 0 1 1 4.799 0ZM13.25 0a.75.75 0 0 1 .75.75V2h1.25a.75.75 0 0 1 0 1.5H14v1.25a.75.75 0 0 1-1.5 0V3.5h-1.25a.75.75 0 0 1 0-1.5h1.25V.75a.75.75 0 0 1 .75-.75ZM5.5 4a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 4Z',
  repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z',
  star: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 0 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z',
  tag: 'M1 7.775V2.75C1 1.784 1.784 1 2.75 1h5.025c.464 0 .91.184 1.238.513l6.25 6.25a1.75 1.75 0 0 1 0 2.474l-5.026 5.026a1.75 1.75 0 0 1-2.474 0l-6.25-6.25A1.752 1.752 0 0 1 1 7.775Zm1.5 0c0 .066.026.13.073.177l6.25 6.25a.25.25 0 0 0 .354 0l5.025-5.025a.25.25 0 0 0 0-.354l-6.25-6.25a.25.25 0 0 0-.177-.073H2.75a.25.25 0 0 0-.25.25ZM6 5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
  person: 'M10.561 8.073a6.005 6.005 0 0 1 3.432 5.142.75.75 0 1 1-1.498.07 4.5 4.5 0 0 0-8.99 0 .75.75 0 0 1-1.498-.07 6.004 6.004 0 0 1 3.431-5.142 3.999 3.999 0 1 1 5.123 0ZM10.5 5a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
  people: 'M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 0 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z',
  personFill: 'M4.243 4.757a3.757 3.757 0 1 1 5.851 3.119 6.006 6.006 0 0 1 3.9 5.339.75.75 0 0 1-.715.784H2.721a.75.75 0 0 1-.714-.784 6.006 6.006 0 0 1 3.9-5.34 3.753 3.753 0 0 1-1.664-3.118Z',
  organization: 'M1.75 16A1.75 1.75 0 0 1 0 14.25V1.75C0 .784.784 0 1.75 0h8.5C11.216 0 12 .784 12 1.75v12.5c0 .085-.006.168-.018.25h2.268a.25.25 0 0 0 .25-.25V8.285a.25.25 0 0 0-.111-.208l-1.055-.703a.749.749 0 1 1 .832-1.248l1.055.703c.487.325.779.871.779 1.456v5.965A1.75 1.75 0 0 1 14.25 16h-3.5a.766.766 0 0 1-.197-.026c-.099.017-.2.026-.303.026h-3a.75.75 0 0 1-.75-.75V14h-1v1.25a.75.75 0 0 1-.75.75Zm-.25-1.75c0 .138.112.25.25.25H4v-1.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 .75.75v1.25h2.25a.25.25 0 0 0 .25-.25V1.75a.25.25 0 0 0-.25-.25h-8.5a.25.25 0 0 0-.25.25ZM3.75 6h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1 0-1.5ZM3 3.75A.75.75 0 0 1 3.75 3h.5a.75.75 0 0 1 0 1.5h-.5A.75.75 0 0 1 3 3.75Zm4 3A.75.75 0 0 1 7.75 6h.5a.75.75 0 0 1 0 1.5h-.5A.75.75 0 0 1 7 6.75ZM7.75 3h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1 0-1.5ZM3 9.75A.75.75 0 0 1 3.75 9h.5a.75.75 0 0 1 0 1.5h-.5A.75.75 0 0 1 3 9.75ZM7.75 9h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1 0-1.5Z',
};

function groupDef(name) {
  return NATIVE_GROUP_DEFS.find((group) => group.name === name) || null;
}

function typeDef(type) {
  return CARD_TYPES.find((card) => card.type === type) || null;
}

// 原始 card_type + 关系来源 -> 过滤键。
// 只有 REPOSITORY_RECOMMENDATION 按关系来源细分，其余类型保持原值。
function resolveEventKey(cardType, relationship) {
  if (!cardType) return null;
  if (cardType === RECOMMENDATION_TYPE) {
    return String(relationship || '').toUpperCase() === 'FOLLOWED'
      ? RECOMMENDATION_FOLLOWED
      : RECOMMENDATION_FOR_YOU;
  }
  return cardType;
}

function isLocalGroup(name) {
  const group = groupDef(name);
  return !!group && group.mode === 'local';
}

function typesForGroup(name) {
  const group = groupDef(name);
  return group ? group.types : [];
}

function groupForType(type) {
  const card = typeDef(type);
  return card ? groupDef(card.nativeGroup) : null;
}

function cardTypesBySection() {
  return CARD_SECTION_ORDER.map((section) => ({
    section,
    types: CARD_TYPES.filter((card) => card.section === section),
  }));
}

function sectionDef(section) {
  return CARD_SECTION_DEFS[section] || null;
}

function sectionForType(type) {
  const card = typeDef(type);
  return card ? card.section : null;
}
