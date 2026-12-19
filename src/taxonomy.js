// RefinedGithubFeeds - 事件类型目录（Taxonomy）
// 单一事实源：原生分组映射、卡片类型、展示分组、图标与描述都在这里声明。
// 其他模块只读取 Taxonomy interface，不再各自维护 card_type 映射。
'use strict';

const Taxonomy = (() => {
  // 原生 /feed Filter 的 9 个维度（8 个分组 + 1 个布尔开关）。
  // mode = 'local'：扩展有对应细粒度类型；mode = 'pass-through'：完全交给 GitHub。
  // kind = 'group'：普通分组；kind = 'toggle'：布尔开关（StarredRelationships）。
  // groups 的 types 在生成结构化事件类型后填充，保持声明的 9 个原生维度不变。
  const NATIVE_GROUP_BASE = [
    { name: 'Announcements', kind: 'group', mode: 'local' },
    { name: 'Releases', kind: 'group', mode: 'local' },
    { name: 'Sponsors', kind: 'group', mode: 'pass-through' },
    { name: 'Stars', kind: 'group', mode: 'local' },
    { name: 'Repositories', kind: 'group', mode: 'local' },
    { name: 'RepositoryActivity', kind: 'group', mode: 'local' },
    { name: 'Follows', kind: 'group', mode: 'local' },
    { name: 'Recommendations', kind: 'group', mode: 'local' },
    { name: 'StarredRelationships', kind: 'toggle', mode: 'pass-through' },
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

  // 关系角色的受控同义词：只用于检索索引与说明，不依赖用户词典或网络。
  const RELATION_ALIASES = {
    actor: {
      self: ['我', '自己', '本人', 'self'],
      other: ['别人', '他人', '其他用户', '其他人', '组织', 'other'],
      any: ['任何人', '发起者', 'actor'],
    },
    repo: {
      mine: ['我的仓库', '自己仓库', '自有仓库', '你的仓库', '自己的仓库', 'my repo', 'my repositories', 'mine'],
      other: ['其他仓库', '他人仓库', '别人的仓库', '外部仓库', 'other repo', 'other repository'],
      any: ['仓库', 'repo', 'repository'],
    },
    target: {
      me: ['我', '自己', '我的账号', '关注我', 'following me', 'me'],
      other: ['别人', '他人', '其他用户', '关注别人', 'following others', 'other'],
      unknown: ['未识别', '未知', '目标未识别', 'unknown', 'unknown target'],
    },
  };

  // 结构化事件动作定义：拆分动作按 actorRelation + repoRelation/targetRelation 生成细类。
  // 每个事件动作保留展示分组、原生分组、图标、描述与受控别名；所有视图从此单一事实源派生。
  const SECTION_ENTRY_ORDER = {
    '社交动态': ['STARRED_REPOSITORY', 'FORKED_REPOSITORY', 'FOLLOW', 'CREATED_REPOSITORY'],
    '仓库活动': [
      'MERGED_PULL_REQUEST',
      'PULL_REQUEST',
      'ISSUE',
      'RELEASE',
      'PRIVATE_TO_PUBLIC_REPOSITORY',
      'ANNOUNCEMENT',
    ],
    '发现内容': [
      'ADDED_TO_LIST',
      'REPOSITORY_RECOMMENDATION:FOR_YOU',
      'REPOSITORY_RECOMMENDATION:FOLLOWED',
      'TRENDING_REPOSITORY',
    ],
  };

  const REPO_ACTION_SPECS = [
    {
      key: 'STARRED_REPOSITORY',
      title: 'Star',
      desc: '仓库被 star',
      section: '社交动态',
      nativeGroup: 'Stars',
      icon: 'star',
      aliases: ['star', '标星', '收藏', '仓库被 star', 'STARRED_REPOSITORY'],
      phrases: { otherMine: '别人 Star 我的仓库', otherOther: '别人 Star 其他仓库', self: '我 Star 仓库' },
    },
    {
      key: 'FORKED_REPOSITORY',
      title: 'Fork',
      desc: '仓库被 fork',
      section: '社交动态',
      nativeGroup: 'Repositories',
      icon: 'repo',
      aliases: ['fork', '复刻', '派生', '仓库被 fork', 'FORKED_REPOSITORY'],
      phrases: { otherMine: '别人 Fork 我的仓库', otherOther: '别人 Fork 其他仓库', self: '我 Fork 仓库' },
    },
    {
      key: 'MERGED_PULL_REQUEST',
      title: 'PR 合并',
      desc: '拉取请求被合并',
      section: '仓库活动',
      nativeGroup: 'RepositoryActivity',
      icon: 'repo',
      aliases: ['merged pull request', 'merged pr', '合并 pr', '合并拉取请求', 'MERGED_PULL_REQUEST'],
      phrases: { otherMine: '别人合并我仓库的 PR', otherOther: '别人合并其他仓库的 PR', self: '我合并 PR' },
    },
    {
      key: 'PULL_REQUEST',
      title: '新 PR',
      desc: '新拉取请求',
      section: '仓库活动',
      nativeGroup: 'RepositoryActivity',
      icon: 'repo',
      aliases: ['pull request', 'pr', '拉取请求', '新 pr', 'PULL_REQUEST'],
      phrases: { otherMine: '别人给我的仓库开 PR', otherOther: '别人给其他仓库开 PR', self: '我开 PR' },
    },
    {
      key: 'ISSUE',
      title: 'Issue',
      desc: '新 Issue',
      section: '仓库活动',
      nativeGroup: 'RepositoryActivity',
      icon: 'repo',
      aliases: ['issue', '问题', '工单', 'ISSUE'],
      phrases: { otherMine: '别人在我的仓库开 Issue', otherOther: '别人在其他仓库开 Issue', self: '我开 Issue' },
    },
    {
      key: 'RELEASE',
      title: 'Release 发布',
      desc: '发布新版本',
      section: '仓库活动',
      nativeGroup: 'Releases',
      icon: 'tag',
      aliases: ['release', '发布', '版本', '发布新版本', 'RELEASE'],
      phrases: { otherMine: '别人在我的仓库发布 Release', otherOther: '别人在其他仓库发布 Release', self: '我发布 Release' },
    },
    {
      key: 'PRIVATE_TO_PUBLIC_REPOSITORY',
      title: '私有转公开',
      desc: '仓库从私有转为公开',
      section: '仓库活动',
      nativeGroup: 'Repositories',
      icon: 'repo',
      aliases: ['private to public', '公开仓库', '私有转公开', 'PRIVATE_TO_PUBLIC_REPOSITORY'],
      phrases: { otherMine: '别人把我的仓库转为公开', otherOther: '别人把其他仓库转为公开', self: '我把仓库转为公开' },
    },
    {
      key: 'ANNOUNCEMENT',
      title: '公告',
      desc: '仓库发布公告或讨论帖',
      section: '仓库活动',
      nativeGroup: 'Announcements',
      icon: 'megaphone',
      aliases: ['announcement', 'announcements', '公告', '讨论帖', 'ANNOUNCEMENT'],
      phrases: { otherMine: '别人在我的仓库发公告', otherOther: '别人在其他仓库发公告', self: '我发公告' },
    },
    {
      key: 'ADDED_TO_LIST',
      title: '加入 Star List',
      desc: '加入 Star List',
      section: '发现内容',
      nativeGroup: 'Recommendations',
      icon: 'star',
      aliases: ['star list', 'list', '加入列表', '收藏列表', 'ADDED_TO_LIST'],
      phrases: {
        otherMine: '别人把我的仓库加入 Star List',
        otherOther: '别人把其他仓库加入 Star List',
        self: '我加入 Star List',
      },
    },
  ];

  const FOLLOW_ACTION_SPEC = {
    key: 'FOLLOW',
    title: '关注',
    desc: '用户关注了某人',
    section: '社交动态',
    nativeGroup: 'Follows',
    icon: 'personAdd',
    aliases: ['follow', 'follows', 'followed', '关注', '关注了', 'FOLLOW'],
  };

  const CREATED_ACTION_SPEC = {
    key: 'CREATED_REPOSITORY',
    title: '创建仓库',
    desc: '创建了新仓库',
    section: '社交动态',
    nativeGroup: 'Repositories',
    icon: 'repo',
    aliases: ['created repository', 'create repo', '创建仓库', '新建仓库', 'CREATED_REPOSITORY'],
    phrases: { other: '别人创建仓库', self: '我创建仓库' },
  };

  const UNSPLIT_ACTION_SPECS = [
    {
      key: RECOMMENDATION_FOR_YOU,
      title: '推荐给你',
      label: '推荐给你',
      desc: 'Recommended for you · 基于你 star 或贡献过的仓库',
      section: '发现内容',
      nativeGroup: 'Recommendations',
      icon: 'markGithub',
      aliases: [
        'recommended for you',
        'recommendation',
        '推荐给你',
        '推荐',
        'for you',
        'starred',
        'contributed',
        RECOMMENDATION_TYPE,
      ],
    },
    {
      key: RECOMMENDATION_FOLLOWED,
      title: '你关注的人在看的',
      label: '你关注的人在看的',
      desc: 'Popular among people you follow · 你关注的人正在关注的仓库',
      section: '发现内容',
      nativeGroup: 'Recommendations',
      icon: 'markGithub',
      aliases: [
        'popular among people you follow',
        'popular projects among people you follow',
        '关注的人在看的',
        'followed',
        RECOMMENDATION_FOLLOWED,
      ],
    },
    {
      key: 'TRENDING_REPOSITORY',
      title: '趋势榜',
      label: '趋势榜',
      desc: 'Trending repositories',
      section: '发现内容',
      nativeGroup: 'Recommendations',
      icon: 'star',
      aliases: ['trending repositories', 'trending', '趋势榜', '热门', 'TRENDING_REPOSITORY'],
    },
  ];

  function uniqueTexts(values) {
    const seen = new Set();
    const out = [];
    for (const value of values) {
      if (typeof value !== 'string') continue;
      const trimmed = value.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
    }
    return out;
  }

  function relationSearchTerms(actorRelation, repoRelation, targetRelation, spec) {
    const terms = [];
    if (actorRelation) terms.push(...(RELATION_ALIASES.actor[actorRelation] || []));
    if (repoRelation) terms.push(...(RELATION_ALIASES.repo[repoRelation] || []));
    if (targetRelation) terms.push(...(RELATION_ALIASES.target[targetRelation] || []));

    if (spec && spec.phrases) {
      if (actorRelation === 'self') {
        const selfAliases = ['我', '自己'];
        const verbAliases = uniqueTexts([spec.title, ...(spec.aliases || [])].slice(0, 4));
        const repoAliases = repoRelation === 'mine'
          ? ['我的仓库', '自己仓库', '自有仓库']
          : repoRelation === 'other'
            ? ['其他仓库', '他人仓库']
            : [];
        for (const actorAlias of selfAliases) {
          for (const verb of verbAliases) {
            terms.push(`${actorAlias} ${verb}`);
            terms.push(`${verb} ${actorAlias}`);
            if (repoAliases.length) {
              for (const repoAlias of repoAliases) {
                terms.push(`${actorAlias} ${verb} ${repoAlias}`);
                terms.push(`${repoAlias} ${actorAlias} ${verb}`);
              }
            }
          }
        }
        terms.push('我操作', '自己操作', 'self action');
      } else if (actorRelation === 'other') {
        const actorAliases = ['别人', '他人', '其他用户'];
        const verbAliases = uniqueTexts([spec.title, ...(spec.aliases || [])].slice(0, 4));
        const repoAliases = repoRelation === 'mine'
          ? ['我的仓库', '自己仓库', '自有仓库', '你的仓库']
          : repoRelation === 'other'
            ? ['其他仓库', '他人仓库', '别人的仓库']
            : [];
        for (const actorAlias of actorAliases) {
          for (const verb of verbAliases) {
            terms.push(`${actorAlias} ${verb}`);
            terms.push(`${verb} ${actorAlias}`);
            if (repoAliases.length) {
              for (const repoAlias of repoAliases) {
                terms.push(`${actorAlias} ${verb} ${repoAlias}`);
                terms.push(`${repoAlias} ${verb} ${actorAlias}`);
                terms.push(`${repoAlias} 被 ${verb}`);
              }
            }
          }
        }
      }
    }
    return terms;
  }

  function followSearchTerms(actorRelation, targetRelation) {
    const terms = [];
    const actorTerms = actorRelation ? (RELATION_ALIASES.actor[actorRelation] || []) : [];
    const targetTerms = targetRelation ? (RELATION_ALIASES.target[targetRelation] || []) : [];
    terms.push(...actorTerms, ...targetTerms);
    if (actorRelation === 'self') {
      terms.push('我关注别人', '我关注', '我关注了别人', 'self follow', 'i follow');
    } else if (actorRelation === 'other' && targetRelation === 'me') {
      terms.push('别人关注我', '他人关注我', '有人关注我', '关注我', 'following me');
    } else if (actorRelation === 'other' && targetRelation === 'other') {
      terms.push('别人关注别人', '他人关注别人', '别人关注其他用户', 'following others');
    } else {
      terms.push('目标未识别', '关注目标未识别', '未知关注目标', 'unknown follow target');
    }
    return terms;
  }

  const EVENT_ACTIONS = [];
  const CARD_TYPES = [];

  function groupedVariant(action, variant) {
    const def = {
      type: variant.type,
      actionKey: action.key,
      parentKey: action.key,
      parentTitle: action.title,
      parentDesc: action.desc,
      parentAliases: action.aliases || [],
      baseType: action.key,
      label: variant.label,
      shortLabel: variant.shortLabel || variant.label,
      desc: variant.desc || action.desc,
      section: action.section,
      nativeGroup: action.nativeGroup,
      icon: action.icon,
      grouped: true,
      actorRelation: variant.actorRelation || null,
      repoRelation: variant.repoRelation || null,
      targetRelation: variant.targetRelation || null,
      aliases: uniqueTexts(variant.aliases || []),
    };
    const terms = [
      def.type,
      def.baseType,
      def.actionKey,
      def.label,
      def.shortLabel,
      def.desc,
      def.parentTitle,
      def.parentDesc,
      ...(def.parentAliases || []),
      ...(def.aliases || []),
      def.section,
      def.nativeGroup,
      ...relationSearchTerms(def.actorRelation, def.repoRelation, def.targetRelation, action),
    ];
    if (action.key === 'FOLLOW') {
      terms.push(...followSearchTerms(def.actorRelation, def.targetRelation));
    }
    def.searchTerms = uniqueTexts(terms);
    return def;
  }

  function addAction(action, variants) {
    const actionRecord = {
      key: action.key,
      title: action.title,
      desc: action.desc,
      section: action.section,
      nativeGroup: action.nativeGroup,
      icon: action.icon,
      aliases: uniqueTexts(action.aliases || []),
      split: variants.length > 1 ? action.split || 'variants' : null,
      children: variants.map((variant) => variant.type),
    };
    EVENT_ACTIONS.push(actionRecord);
    CARD_TYPES.push(...variants);
  }

  function repoActionVariants(action) {
    return [
      groupedVariant(action, {
        type: `${action.key}:OTHER_MINE`,
        label: action.phrases.otherMine,
        shortLabel: '别人 · 我的仓库',
        desc: '别人操作我的仓库',
        actorRelation: 'other',
        repoRelation: 'mine',
        aliases: ['别人操作我的仓库', '我的仓库被操作'],
      }),
      groupedVariant(action, {
        type: `${action.key}:OTHER_OTHER`,
        label: action.phrases.otherOther,
        shortLabel: '别人 · 其他仓库',
        desc: '别人操作其他仓库',
        actorRelation: 'other',
        repoRelation: 'other',
        aliases: ['别人操作其他仓库', '他人操作其他仓库'],
      }),
      groupedVariant(action, {
        type: `${action.key}:SELF`,
        label: action.phrases.self,
        shortLabel: '我操作',
        desc: '我发起的操作，可用「只看我仓库」叠加区分',
        actorRelation: 'self',
        repoRelation: 'any',
        aliases: ['我操作', '自己操作', '我发起'],
      }),
    ];
  }

  for (const section of CARD_SECTION_ORDER) {
    for (const entryKey of SECTION_ENTRY_ORDER[section]) {
      const repoSpec = REPO_ACTION_SPECS.find((spec) => spec.key === entryKey);
      if (repoSpec) {
        addAction({ ...repoSpec, split: 'repo' }, repoActionVariants(repoSpec));
        continue;
      }
      if (entryKey === FOLLOW_ACTION_SPEC.key) {
        const action = FOLLOW_ACTION_SPEC;
        addAction({ ...action, split: 'follow' }, [
          groupedVariant(action, {
            type: 'FOLLOW:OTHER_ME',
            label: '别人关注我',
            shortLabel: '别人关注我',
            desc: '其他用户关注了你',
            actorRelation: 'other',
            targetRelation: 'me',
            aliases: ['他人关注我', '有人关注我', 'following me'],
          }),
          groupedVariant(action, {
            type: 'FOLLOW:OTHER_OTHER',
            label: '别人关注别人',
            shortLabel: '别人关注别人',
            desc: '其他用户关注了另一位用户',
            actorRelation: 'other',
            targetRelation: 'other',
            aliases: ['他人关注别人', '别人关注其他用户', 'following others'],
          }),
          groupedVariant(action, {
            type: 'FOLLOW:SELF',
            label: '我关注别人',
            shortLabel: '我关注别人',
            desc: '你关注了其他用户',
            actorRelation: 'self',
            targetRelation: 'any',
            aliases: ['我关注', '我关注了别人', 'self follow'],
          }),
          groupedVariant(action, {
            type: 'FOLLOW:UNKNOWN_TARGET',
            label: '关注（目标未识别）',
            shortLabel: '目标未识别',
            desc: '无法识别被关注的目标用户',
            actorRelation: null,
            targetRelation: 'unknown',
            aliases: ['目标未识别', '未知关注目标', 'unknown target'],
          }),
        ]);
        continue;
      }
      if (entryKey === CREATED_ACTION_SPEC.key) {
        const action = CREATED_ACTION_SPEC;
        addAction({ ...action, split: 'created' }, [
          groupedVariant(action, {
            type: 'CREATED_REPOSITORY:OTHER',
            label: '别人创建仓库',
            shortLabel: '别人创建',
            desc: '别人创建了仓库',
            actorRelation: 'other',
            repoRelation: 'any',
            aliases: ['别人创建仓库', '他人创建仓库'],
          }),
          groupedVariant(action, {
            type: 'CREATED_REPOSITORY:SELF',
            label: '我创建仓库',
            shortLabel: '我创建',
            desc: '我创建了仓库',
            actorRelation: 'self',
            repoRelation: 'any',
            aliases: ['我创建仓库', '自己创建仓库'],
          }),
        ]);
        continue;
      }
      const unsplit = UNSPLIT_ACTION_SPECS.find((spec) => spec.key === entryKey);
      if (unsplit) {
        const actionRecord = {
          key: unsplit.key,
          title: unsplit.title,
          desc: unsplit.desc,
          section: unsplit.section,
          nativeGroup: unsplit.nativeGroup,
          icon: unsplit.icon,
          aliases: uniqueTexts(unsplit.aliases || []),
          split: null,
          children: [unsplit.key],
        };
        EVENT_ACTIONS.push(actionRecord);
        CARD_TYPES.push({
          type: unsplit.key,
          actionKey: unsplit.key,
          parentKey: unsplit.key,
          parentTitle: unsplit.title,
          parentDesc: unsplit.desc,
          parentAliases: actionRecord.aliases,
          baseType: unsplit.key,
          label: unsplit.label,
          shortLabel: unsplit.label,
          desc: unsplit.desc,
          section: unsplit.section,
          nativeGroup: unsplit.nativeGroup,
          icon: unsplit.icon,
          grouped: false,
          actorRelation: null,
          repoRelation: null,
          targetRelation: null,
          aliases: uniqueTexts(unsplit.aliases || []),
          searchTerms: uniqueTexts([
            unsplit.key,
            unsplit.label,
            unsplit.desc,
            ...actionRecord.aliases,
            unsplit.section,
            unsplit.nativeGroup,
            '事件类型',
            '类型',
            'event type',
          ]),
        });
      }
    }
  }

  const NATIVE_GROUP_DEFS = NATIVE_GROUP_BASE.map((group) => ({
    ...group,
    types: group.mode === 'local'
      ? CARD_TYPES.filter((card) => card.nativeGroup === group.name).map((card) => card.type)
      : [],
  }));

  const CARD_TYPE_MAP = new Map(CARD_TYPES.map((card) => [card.type, card]));
  const ACTION_MAP = new Map(EVENT_ACTIONS.map((action) => [action.key, action]));

  // GitHub 原生 Feed 过滤面板 octicon 路径（16x16 viewBox）。
  const OCTICON_PATHS = {
    markGithub: 'M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656',
    megaphone: 'M3.25 9a.75.75 0 0 1 .75.75c0 2.142.456 3.828.733 4.653a.122.122 0 0 0 .05.064.212.212 0 0 0 .117.033h1.31c.085 0 .18-.042.258-.152a.45.45 0 0 0 .075-.366A16.743 16.743 0 0 1 6 9.75a.75.75 0 0 1 1.5 0c0 1.588.25 2.926.494 3.85.293 1.113-.504 2.4-1.783 2.4H4.9c-.686 0-1.35-.41-1.589-1.12A16.4 16.4 0 0 1 2.5 9.75.75.75 0 0 1 3.25 9Z',
    personAdd: 'M7.9 8.548h-.001a5.528 5.528 0 0 1 3.1 4.659.75.75 0 1 1-1.498.086A4.01 4.01 0 0 0 5.5 9.5a4.01 4.01 0 0 0-4.001 3.793.75.75 0 1 1-1.498-.085 5.527 5.527 0 0 1 3.1-4.66 3.5 3.5 0 1 1 4.799 0ZM13.25 0a.75.75 0 0 1 .75.75V2h1.25a.75.75 0 0 1 0 1.5H14v1.25a.75.75 0 0 1-1.5 0V3.5h-1.25a.75.75 0 0 1 0-1.5h1.25V.75a.75.75 0 0 1 .75-.75ZM5.5 4a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 4Z',
    repo: 'M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z',
    star: 'M8 .25a.75.75 0 0 1 .673.418l1.882 3.815 4.21.612a.75.75 0 0 1 .416 1.279l-3.046 2.97.719 4.192a.751.751 0 0 1-1.088.791L8 12.347l-3.766 1.98a.75.75 0 0 1-1.088-.79l.72-4.194L.818 6.374a.75.75 0 0 1 .416-1.28l4.21-.611L7.327.668A.75.75 0 0 1 8 .25Zm0 2.445L6.615 5.5a.75.75 0 0 1-.564.41l-3.097.45 2.24 2.184a.75.75 0 1 1 .216.664l-.528 3.084 2.769-1.456a.75.75 0 0 1 .698 0l2.77 1.456-.53-3.084a.75.75 0 0 1 .216-.664l2.24-2.183-3.096-.45a.75.75 0 0 1-.564-.41L8 2.694Z',
    tag: 'M1 7.775V2.75C1 1.784 1.784 1 2.75 1h5.025c.464 0 .91.184 1.238.513l6.25 6.25a1.75 1.75 0 0 1 0 2.474l-5.026 5.026a1.75 1.75 0 0 1-2.474 0l-6.25-6.25A1.752 1.752 0 0 1 1 7.775Zm1.5 0c0 .066.026.13.073.177l6.25 6.25a.25.25 0 0 0 .354 0l5.025-5.025a.25.25 0 0 0 0-.354l-6.25-6.25a.25.25 0 0 0-.177-.073H2.75a.25.25 0 0 0-.25.25ZM6 5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
    person: 'M10.561 8.073a6.005 6.005 0 0 1 3.432 5.142.75.75 0 1 1-1.498.07 4.5 4.5 0 0 0-8.99 0 .75.75 0 1 1-1.498-.07 6.004 6.004 0 0 1 3.431-5.142 3.999 3.999 0 1 1 5.123 0ZM10.5 5a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
    people: 'M2 5.5a3.5 3.5 0 1 1 5.898 2.549 5.508 5.508 0 0 1 3.034 4.084.75.75 0 1 1-1.482.235 4 4 0 0 0-7.9 0 .75.75 0 0 1-1.482-.236A5.507 5.507 0 0 1 3.102 8.05 3.493 3.493 0 0 1 2 5.5ZM11 4a3.001 3.001 0 0 1 2.22 5.018 5.01 5.01 0 0 1 2.56 3.012.749.749 0 0 1-.885.954.752.752 0 0 1-.549-.514 3.507 3.507 0 0 0-2.522-2.372.75.75 0 0 1-.574-.73v-.352a.75.75 0 0 1 .416-.672A1.5 1.5 0 0 0 11 5.5.75.75 0 0 1 11 4Zm-5.5-.5a2 2 0 1 0-.001 3.999A2 2 0 0 0 5.5 3.5Z',
    personFill: 'M4.243 4.757a3.757 3.757 0 1 1 5.851 3.119 6.006 6.006 0 0 1 3.9 5.339.75.75 0 0 1-.715.784H2.721a.75.75 0 0 1-.714-.784 6.006 6.006 0 0 1 3.9-5.34 3.753 3.753 0 0 1-1.664-3.118Z',
    organization: 'M1.75 16A1.75 1.75 0 0 1 0 14.25V1.75C0 .784.784 0 1.75 0h8.5C11.216 0 12 .784 12 1.75v12.5c0 .085-.006.168-.018.25h2.268a.25.25 0 0 0 .25-.25V8.285a.25.25 0 0 0-.111-.208l-1.055-.703a.749.749 0 1 1 .832-1.248l1.055.703c.487.325.779.871.779 1.456v5.965A1.75 1.75 0 0 1 14.25 16h-3.5a.766.766 0 0 1-.197-.026c-.099.017-.2.026-.303.026h-3a.75.75 0 0 1-.75-.75V14h-1v1.25a.75.75 0 0 1-.75.75Zm-.25-1.75c0 .138.112.25.25.25H4v-1.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 .75.75v1.25h2.25a.25.25 0 0 0 .25-.25V1.75a.25.25 0 0 0-.25-.25h-8.5a.25.25 0 0 0-.25.25ZM3.75 6h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1 0-1.5ZM3 3.75A.75.75 0 0 0 3 3h.5a.75.75 0 0 0 0 1.5h-.5A.75.75 0 0 0 3 3.75Zm4 3A.75.75 0 0 1 7.75 6h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1-.75-.75ZM7.75 3h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1 0-1.5ZM3 9.75A.75.75 0 0 1 3.75 9h.5a.75.75 0 0 1 0 1.5h-.5a.75.75 0 0 1-.75-.75ZM7.75 9h.5a.75.75 0 0 1 0 1.5h-.5A.75.75 0 0 1 7 9.75Z',
  };

  function groupDef(name) {
    return NATIVE_GROUP_DEFS.find((group) => group.name === name) || null;
  }

  function typeDef(type) {
    return CARD_TYPE_MAP.get(type) || null;
  }

  function actionDef(key) {
    return ACTION_MAP.get(key) || null;
  }

  // 原始 card_type + 推荐关系来源 -> 一级事件键/动作键。
  // REPOSITORY_RECOMMENDATION 先按 resource_relationship 拆成两个不拆分的关系细类；
  // 其余动作返回动作键，再由 resolveTypeKey 按 actor/repo/target 关系解析为细类。
  function resolveEventKey(cardType, relationship) {
    if (!cardType) return null;
    if (cardType === RECOMMENDATION_TYPE) {
      return String(relationship || '').toUpperCase() === 'FOLLOWED'
        ? RECOMMENDATION_FOLLOWED
        : RECOMMENDATION_FOR_YOU;
    }
    return cardType;
  }

  // 结构化关系轴 -> 细类键。未知类型与不拆分类型保持原键。
  function resolveTypeKey(actionKey, relations) {
    if (!actionKey) return null;
    const direct = typeDef(actionKey);
    if (direct) return direct.type;
    const action = actionDef(actionKey);
    if (!action || !action.split) return actionKey;

    const relation = relations || {};
    const actorRelation = relation.actorRole === 'self'
      ? 'self'
      : (relation.actorRole ? 'other' : null);

    if (action.split === 'follow') {
      if (actorRelation === 'self') return `${action.key}:SELF`;
      if (actorRelation === 'other' && relation.targetRole === 'self') return `${action.key}:OTHER_ME`;
      if (actorRelation === 'other' && relation.targetRole === 'other') return `${action.key}:OTHER_OTHER`;
      return `${action.key}:UNKNOWN_TARGET`;
    }

    if (action.split === 'created') {
      return actorRelation === 'self' ? `${action.key}:SELF` : `${action.key}:OTHER`;
    }

    if (actorRelation === 'self') return `${action.key}:SELF`;
    if (relation.inMyRepos === true) return `${action.key}:OTHER_MINE`;
    return `${action.key}:OTHER_OTHER`;
  }

  // 旧设置键 -> 该旧键派生出的全部细类；仅用于旧键关闭时扇出迁移。
  function legacyTypesForBase(baseKey) {
    if (!baseKey || typeDef(baseKey)) return [];
    if (baseKey === RECOMMENDATION_TYPE) {
      return [RECOMMENDATION_FOR_YOU, RECOMMENDATION_FOLLOWED];
    }
    const action = actionDef(baseKey);
    if (!action || !action.split) return [];
    return action.children.slice();
  }

  function isLocalGroup(name) {
    const group = groupDef(name);
    return !!group && group.mode === 'local';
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

  // 面板的分层事件目录：每个事件动作是一个可折叠组（不拆分动作只有一个子项）。
  function cardTypeGroupsBySection(section) {
    const entries = SECTION_ENTRY_ORDER[section] || [];
    const groups = [];
    for (const key of entries) {
      const action = actionDef(key);
      if (!action) continue;
      const children = action.children.map((type) => typeDef(type)).filter(Boolean);
      if (children.length === 0) continue;
      groups.push({
        key: action.key,
        title: action.title,
        desc: action.desc,
        icon: action.icon,
        section: action.section,
        nativeGroup: action.nativeGroup,
        split: !!action.split,
        searchTerms: [action.title, action.desc, ...(action.aliases || [])],
        children,
      });
    }
    return groups;
  }

  function sectionDef(section) {
    return CARD_SECTION_DEFS[section] || null;
  }

  function sectionForType(type) {
    const card = typeDef(type);
    return card ? card.section : null;
  }

  return {
    NATIVE_GROUP_DEFS,
    CARD_SECTION_ORDER,
    CARD_SECTION_DEFS,
    CARD_TYPES,
    EVENT_ACTIONS,
    OCTICON_PATHS,
    RELATION_ALIASES,
    typeDef,
    actionDef,
    resolveEventKey,
    resolveTypeKey,
    legacyTypesForBase,
    isLocalGroup,
    groupForType,
    cardTypesBySection,
    cardTypeGroupsBySection,
    sectionDef,
    sectionForType,
  };
})();
