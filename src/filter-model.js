// RefinedGithubFeeds - 过滤维度模型（FilterModel）
// 深层 module：维度目录、状态归一化/合并、本地裁决、快捷动作、面板行映射与分类检索集中在这里。
// settings.js 只做 storage adapter；content/panel 只渲染这里给出的描述与检索结果。
'use strict';

const FilterModel = (() => {
  const ROLE_MODES = ['all', 'self', 'orgs', 'users'];
  const ROLE_SUMMARY_LABELS = { self: '只看自己', orgs: '只看组织', users: '只看其他用户' };
  const FACET_LIMIT = 24;

  const GROUP_SEARCH_TERMS = {
    role: ['角色范围', '角色', '发起者角色', 'role', 'scope'],
    sections: ['事件大类', '展示大类', '展示分组', '事件分组', '类型大类', 'section'],
    actors: ['发起者', '用户', '屏蔽发起者', '发起者屏蔽', '用户屏蔽', 'blocked actor', 'actor'],
    repos: ['仓库', '仓库屏蔽', '屏蔽仓库', 'repo', 'repository', 'blocked repo'],
  };
  const TYPE_GROUP_SEARCH_TERMS = ['事件类型', '类型', '分类', '事件类别', 'event type', 'filter type'];

  function normalizeCardTypes(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    const entries = Object.entries(raw).filter(([, value]) => typeof value === 'boolean');

    // 先写入仍然存在的细类键，确保显式新键优先于旧键扇出迁移。
    for (const [key, value] of entries) {
      if (Taxonomy.typeDef(key)) out[key] = value;
    }

    // 旧版单键（含 REPOSITORY_RECOMMENDATION 与已拆分事件类型）：
    // false 扇出到该旧键派生出的全部细类并删除旧键；true/其他值只清理旧键。
    for (const [key, value] of entries) {
      if (Taxonomy.typeDef(key)) continue;
      const legacyTypes = Taxonomy.legacyTypesForBase(key);
      if (legacyTypes.length > 0) {
        if (value === false) {
          for (const child of legacyTypes) {
            if (!Object.prototype.hasOwnProperty.call(out, child)) out[child] = false;
          }
        }
        continue;
      }
      // 未知 card_type 的布尔设置原样保留，供未识别诊断与隐藏摘要显示。
      out[key] = value;
    }
    return out;
  }

  function normalizeStringList(value) {
    if (!Array.isArray(value)) return [];
    const seen = new Set();
    const out = [];
    for (const item of value) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
    }
    return out;
  }

  function normalize(raw) {
    const source = raw || {};
    const scope = source.scope && typeof source.scope === 'object' && !Array.isArray(source.scope)
      ? source.scope
      : {};
    const sections = {};
    if (source.sections && typeof source.sections === 'object' && !Array.isArray(source.sections)) {
      for (const [key, value] of Object.entries(source.sections)) {
        if (typeof value === 'boolean') sections[key] = value;
      }
    }
    return {
      enabled: source.enabled !== false,
      scope: {
        roleMode: ROLE_MODES.includes(scope.roleMode) ? scope.roleMode : 'all',
        onlyMyRepos: !!scope.onlyMyRepos,
      },
      sections,
      cardTypes: normalizeCardTypes(source.cardTypes),
      blockedActors: normalizeStringList(source.blockedActors),
      blockedRepos: normalizeStringList(source.blockedRepos),
    };
  }

  function merge(state, patch) {
    const next = patch || {};
    const current = state || normalize({});
    return {
      enabled: next.enabled === undefined ? current.enabled : !!next.enabled,
      scope: { ...current.scope, ...(next.scope || {}) },
      sections: { ...current.sections, ...(next.sections || {}) },
      cardTypes: normalizeCardTypes({ ...current.cardTypes, ...(next.cardTypes || {}) }),
      blockedActors: Array.isArray(next.blockedActors)
        ? normalizeStringList(next.blockedActors)
        : current.blockedActors,
      blockedRepos: Array.isArray(next.blockedRepos)
        ? normalizeStringList(next.blockedRepos)
        : current.blockedRepos,
    };
  }

  // 大小写不敏感地判断 value 是否在屏蔽列表中（登录名、仓库名均不区分大小写）。
  function listHas(value, list) {
    if (!value || !Array.isArray(list) || list.length === 0) return false;
    const needle = String(value).toLowerCase();
    return list.some((entry) => String(entry).toLowerCase() === needle);
  }

  // 纯裁决：state -> 是否排除。suspended / enabled 由 runtime 处理。
  function decide(item, state) {
    const settings = state || {};
    const cardTypes = settings.cardTypes || {};
    if (item.eventKey && cardTypes[item.eventKey] === false) return true;

    if (item.eventKey) {
      const section = Taxonomy.sectionForType(item.eventKey);
      const sections = settings.sections || {};
      if (section && sections[section] === false) return true;
    }

    if (listHas(item.actor, settings.blockedActors)) return true;
    if (listHas(item.repo, settings.blockedRepos)) return true;

    const scope = settings.scope || {};
    const roleMode = scope.roleMode || 'all';
    if (roleMode !== 'all' && item.actorRole) {
      if (roleMode === 'self' && item.actorRole !== 'self') return true;
      if (roleMode === 'orgs' && item.actorRole !== 'org') return true;
      if (roleMode === 'users' && item.actorRole !== 'user') return true;
    }

    if (scope.onlyMyRepos && item.repo && item.inMyRepos === false) return true;
    return false;
  }

  function isQuickHidden(dim, value, state) {
    const settings = state || {};
    if (dim === 'type') return (settings.cardTypes || {})[value] === false;
    if (dim === 'actor') return listHas(value, settings.blockedActors);
    if (dim === 'repo') return listHas(value, settings.blockedRepos);
    return false;
  }

  function quickButtonLabel(dim, value, hidden) {
    if (dim === 'type') return hidden ? '恢复此类动态' : '隐藏此类动态';
    if (dim === 'actor') return hidden ? `恢复 @${value}` : `隐藏 @${value}`;
    if (dim === 'repo') return hidden ? '恢复此仓库' : '隐藏此仓库';
    return '';
  }

  function quickButtonTitle(dim, value) {
    if (dim === 'type') {
      const def = Taxonomy.typeDef(value);
      return `隐藏/恢复 ${def ? def.label : value} 类型的动态，并同步 Filter 面板`;
    }
    if (dim === 'actor') return `隐藏/恢复 @${value} 发起的动态，并同步 Filter 面板`;
    if (dim === 'repo') return `隐藏/恢复 ${value} 仓库的动态，并同步 Filter 面板`;
    return '';
  }

  function quickActionTargetLabel(dim, value) {
    if (dim === 'type') {
      const def = Taxonomy.typeDef(value);
      return def ? def.label : value;
    }
    if (dim === 'actor') return '@' + value;
    if (dim === 'repo') return value;
    return value;
  }

  function quickActions(item, state) {
    const settings = state || normalize({});
    const actions = [];
    if (item.eventKey && Taxonomy.typeDef(item.eventKey)) {
      actions.push({ dim: 'type', value: item.eventKey });
    }
    if (item.actor) actions.push({ dim: 'actor', value: item.actor });
    if (item.repo) actions.push({ dim: 'repo', value: item.repo });
    return actions.map((action) => {
      const hidden = isQuickHidden(action.dim, action.value, settings);
      return {
        dim: action.dim,
        value: action.value,
        hidden,
        label: quickButtonLabel(action.dim, action.value, hidden),
        title: quickButtonTitle(action.dim, action.value),
        pressed: hidden,
      };
    });
  }

  // 面板控件和快捷按钮共用的状态切换：selection = { dim, value, checked }。
  function applySelection(state, selection) {
    const current = state || normalize({});
    const dim = selection.dim;
    const value = selection.value;
    const checked = !!selection.checked;

    if (dim === 'roleMode') return { scope: { roleMode: value } };
    if (dim === 'onlyMyRepos') return { scope: { onlyMyRepos: checked } };
    if (dim === 'section') return { sections: { [value]: checked } };
    if (dim === 'cardType') return { cardTypes: { [value]: checked } };

    if (dim === 'actor' || dim === 'repo') {
      const key = dim === 'actor' ? 'blockedActors' : 'blockedRepos';
      const list = current[key] || [];
      const needle = String(value).toLowerCase();
      const next = checked
        ? list.filter((entry) => String(entry).toLowerCase() !== needle)
        : (listHas(value, list) ? list : [...list, value]);
      return { [key]: next };
    }

    return {};
  }

  function applyQuick(state, dim, value) {
    const current = state || normalize({});
    const hidden = isQuickHidden(dim, value, current);
    if (dim === 'type') {
      // hidden=true 表示当前已隐藏，恢复时写回 true（面板按 !== false 判断显示）。
      return applySelection(current, { dim: 'cardType', value, checked: hidden });
    }
    if (dim === 'actor') return applySelection(current, { dim: 'actor', value, checked: hidden });
    if (dim === 'repo') return applySelection(current, { dim: 'repo', value, checked: hidden });
    return {};
  }

  // 快捷隐藏 toast 的“撤销”只恢复该隐藏条件，不触碰其他维度。
  function undoQuick(state, dim, value) {
    const targetDim = dim === 'type' ? 'cardType' : dim;
    return applySelection(state, { dim: targetDim, value, checked: true });
  }

  // 当前生效条件：隐藏条件在前、聚焦范围在后；每条都带方向标签与可移除选择。
  function activeConditions(state) {
    const settings = state || normalize({});
    if (settings.enabled === false) return [];
    const conditions = [];
    const push = ({ dim, value, label, kind, displayLabel, removeSelection }) => {
      conditions.push({
        key: `${dim}:${value}`,
        dim,
        value,
        label,
        kind,
        directionLabel: kind === 'hide' ? '隐藏' : '只看',
        displayLabel: displayLabel || `${kind === 'hide' ? '隐藏' : '只看'}：${label}`,
        removeSelection,
      });
    };

    for (const section of Taxonomy.CARD_SECTION_ORDER) {
      if (settings.sections[section] === false) {
        push({
          dim: 'section',
          value: section,
          label: '事件大类 · ' + section,
          kind: 'hide',
          removeSelection: { dim: 'section', value: section, checked: true },
        });
      }
    }

    const knownTypes = new Set();
    for (const card of Taxonomy.CARD_TYPES) {
      knownTypes.add(card.type);
      if (settings.cardTypes[card.type] === false) {
        push({
          dim: 'type',
          value: card.type,
          label: '事件类型 · ' + card.label,
          kind: 'hide',
          removeSelection: { dim: 'cardType', value: card.type, checked: true },
        });
      }
    }
    for (const [type, value] of Object.entries(settings.cardTypes)) {
      if (knownTypes.has(type) || value !== false) continue;
      push({
        dim: 'type',
        value: type,
        label: '事件类型 · ' + type,
        kind: 'hide',
        removeSelection: { dim: 'cardType', value: type, checked: true },
      });
    }
    for (const actor of settings.blockedActors) {
      push({
        dim: 'actor',
        value: actor,
        label: '发起者 · @' + actor,
        kind: 'hide',
        removeSelection: { dim: 'actor', value: actor, checked: true },
      });
    }
    for (const repo of settings.blockedRepos) {
      push({
        dim: 'repo',
        value: repo,
        label: '仓库 · ' + repo,
        kind: 'hide',
        removeSelection: { dim: 'repo', value: repo, checked: true },
      });
    }

    const roleMode = settings.scope && settings.scope.roleMode;
    if (roleMode !== 'all' && ROLE_SUMMARY_LABELS[roleMode]) {
      const label = '角色范围 · ' + ROLE_SUMMARY_LABELS[roleMode];
      push({
        dim: 'roleMode',
        value: roleMode,
        label,
        kind: 'scope',
        displayLabel: '只看：' + label,
        removeSelection: { dim: 'roleMode', value: 'all', checked: true },
      });
    }
    if (settings.scope && settings.scope.onlyMyRepos) {
      push({
        dim: 'onlyMyRepos',
        value: true,
        label: '只看我仓库',
        kind: 'scope',
        displayLabel: '只看：我的仓库',
        removeSelection: { dim: 'onlyMyRepos', value: true, checked: false },
      });
    }
    return conditions;
  }

  // 清空全部本地过滤条件，保留总开关 enabled 不变。
  function clearConditions(state) {
    const current = state || normalize({});
    return normalize({
      ...current,
      scope: { roleMode: 'all', onlyMyRepos: false },
      sections: {},
      cardTypes: {},
      blockedActors: [],
      blockedRepos: [],
    });
  }

  // 状态 + 快照 -> 所有视图共享的摘要；disabled/suspended/retained 规则只在这里维护。
  function summary(state, snapshot) {
    const settings = state || normalize({});
    const enabled = settings.enabled !== false;
    const savedConditions = activeConditions({ ...settings, enabled: true });
    const active = enabled ? savedConditions : [];
    const info = snapshot || {};
    const hiddenCount = Number.isFinite(info.hiddenCount) ? info.hiddenCount : 0;
    const suspended = !!info.suspended;
    const unknownCount = (info.unrecognized || [])
      .reduce((sum, entry) => sum + (Number.isFinite(entry.count) ? entry.count : 0), 0);

    let toolbarStatus = '暂无隐藏';
    if (!enabled) toolbarStatus = '已停用';
    else if (suspended) toolbarStatus = `临时显示中 · 将隐藏 ${hiddenCount} 条`;
    else if (hiddenCount > 0) toolbarStatus = `已隐藏 ${hiddenCount} 条`;

    let toolbarMeta = '';
    if (!enabled) {
      if (savedConditions.length > 0) toolbarMeta = `已保存 ${savedConditions.length} 项条件`;
    } else if (unknownCount > 0) {
      toolbarMeta = `未识别 ${unknownCount} 条`;
    }

    let drawerSummary = '暂无隐藏动态';
    if (!enabled) {
      drawerSummary = savedConditions.length > 0
        ? `本地过滤已停用 · 已保存 ${savedConditions.length} 项条件`
        : '本地过滤已停用';
    } else if (suspended) {
      drawerSummary = `临时显示全部 · 将隐藏 ${hiddenCount} 条`;
    } else if (hiddenCount > 0) {
      drawerSummary = `已隐藏 ${hiddenCount} 条动态`;
    }

    const diagnostics = unknownCount > 0
      ? `未识别 ${unknownCount} 条事件类型（不参与本地过滤）`
      : '';

    let popupTitle = '暂无生效条件';
    if (!enabled) {
      popupTitle = savedConditions.length > 0
        ? `本地过滤已停用 · 已保存 ${savedConditions.length} 项条件`
        : '本地过滤已停用';
    } else if (savedConditions.length > 0) {
      popupTitle = `当前生效 ${savedConditions.length} 项条件`;
    }

    return {
      enabled,
      suspended,
      hiddenCount,
      unknownCount,
      toolbar: {
        status: toolbarStatus,
        meta: toolbarMeta,
        conditions: active,
      },
      drawer: {
        summary: drawerSummary,
        diagnostics,
        canClear: savedConditions.length > 0,
      },
      popup: {
        title: popupTitle,
        conditions: savedConditions,
        canClear: savedConditions.length > 0,
      },
    };
  }

  // ---- 分类检索：所有检索词都从 Taxonomy 结构化字段与维度语义派生 ----
  function normalizeSearchText(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFKC')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function flattenSearchTerms(values, out) {
    for (const value of values || []) {
      if (Array.isArray(value)) flattenSearchTerms(value, out);
      else if (value !== null && value !== undefined && value !== '') out.push(value);
    }
    return out;
  }

  function makeSearch(terms) {
    const seen = new Set();
    const normalized = [];
    for (const raw of flattenSearchTerms(terms, [])) {
      const text = normalizeSearchText(raw);
      if (!text || seen.has(text)) continue;
      seen.add(text);
      normalized.push(text);
    }
    return {
      terms: normalized,
      haystack: normalized.join(' '),
      compactSpaced: normalized.map((term) => term.replace(/\s+/g, '')).join(' '),
      compactAll: normalized.map((term) => term.replace(/\s+/g, '')).join(''),
    };
  }

  function searchMatches(search, query) {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return true;
    if (!search || !search.haystack) return false;
    const tokens = normalizedQuery.split(' ').filter(Boolean);
    return tokens.every((token) => {
      if (search.haystack.includes(token)) return true;
      const compactToken = token.replace(/\s+/g, '');
      if (!compactToken) return false;
      return search.compactSpaced.includes(compactToken) || search.compactAll.includes(compactToken);
    });
  }

  function desiredFacetValues(kind, discovered, blocked) {
    const out = [];
    const seen = new Set();
    const add = (value) => {
      if (typeof value !== 'string' || !value) return false;
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      out.push(value);
      return true;
    };
    let discoveredAdded = 0;
    for (const value of Array.isArray(discovered) ? discovered : []) {
      if (discoveredAdded >= FACET_LIMIT) break;
      if (add(value)) discoveredAdded += 1;
    }
    // 已屏蔽的项始终保留，即使它已不在当前页的识别结果里，也能在面板里恢复。
    for (const value of Array.isArray(blocked) ? blocked : []) add(value);
    return out;
  }

  function stateSearchTerms(checked) {
    return checked
      ? ['显示', '开启', 'on']
      : ['已隐藏', '隐藏', '关闭', 'off'];
  }

  function makeDescendantRow({
    key,
    label,
    resultLabel,
    desc,
    checked,
    selection,
    searchTerms,
  }) {
    return {
      kind: 'row',
      key,
      label,
      resultLabel: resultLabel || label,
      desc,
      checked,
      selection,
      search: makeSearch(searchTerms),
    };
  }

  // 面板只消费这个 descriptors；所有维度语义与检索索引都在这里。
  function panelGroups(state, snapshot) {
    const settings = state || normalize({});
    const facets = snapshot || {};
    const groups = [];

    const roleOptions = [
      ['all', '全部角色', '显示所有发起者的动态'],
      ['self', '只看我自己的动态', '仅显示你本人发起的动态'],
      ['orgs', '只看组织的动态', '仅显示组织账号发起的动态'],
      ['users', '只看其他用户的动态', '仅显示其他普通用户发起的动态'],
    ];
    const roleRows = roleOptions.map(([mode, label, desc]) => {
      const checked = settings.scope.roleMode === mode;
      return makeDescendantRow({
        key: 'rgf-role-' + mode,
        label,
        desc,
        checked,
        selection: { dim: 'roleMode', value: mode },
        searchTerms: [
          label,
          desc,
          mode,
          'roleMode',
          ...(mode !== 'all' && checked ? ['生效', '启用', '只看'] : []),
          ...GROUP_SEARCH_TERMS.role,
        ],
      });
    });
    const onlyMyReposChecked = !!settings.scope.onlyMyRepos;
    roleRows.push(makeDescendantRow({
      key: 'rgf-my-repos',
      label: '只看我仓库的动态',
      desc: '仅显示与你仓库相关的动态',
      checked: onlyMyReposChecked,
      selection: { dim: 'onlyMyRepos', value: true },
      searchTerms: [
        '只看我仓库的动态',
        '仅显示与你仓库相关的动态',
        '只看我仓库',
        '我仓库',
        'onlyMyRepos',
        '建立作用域',
        ...(onlyMyReposChecked ? ['生效', '启用', '只看'] : []),
        ...GROUP_SEARCH_TERMS.role,
        ...GROUP_SEARCH_TERMS.repos,
      ],
    }));
    groups.push({
      id: 'role',
      zone: 'scope',
      kind: 'flat',
      title: '角色范围',
      note: '单选角色范围，可与只看我仓库、隐藏条件叠加',
      rows: roleRows,
    });

    const sectionRows = Taxonomy.CARD_SECTION_ORDER.map((name) => {
      const def = Taxonomy.sectionDef(name);
      const checked = settings.sections[name] !== false;
      return makeDescendantRow({
        key: 'rgf-section-' + name,
        label: name,
        desc: def.desc,
        checked,
        selection: { dim: 'section', value: name },
        searchTerms: [
          name,
          def.desc,
          'section',
          ...stateSearchTerms(checked),
          ...GROUP_SEARCH_TERMS.sections,
        ],
      });
    });
    groups.push({
      id: 'sections',
      zone: 'hide',
      kind: 'flat',
      title: '事件大类',
      note: '整组本地隐藏，可与类型开关、聚焦范围叠加',
      rows: sectionRows,
    });

    for (const sectionTitle of Taxonomy.CARD_SECTION_ORDER) {
      const nodes = [];
      for (const actionInfo of Taxonomy.cardTypeGroupsBySection(sectionTitle)) {
        const childRows = actionInfo.children.map((card) => {
          const checked = settings.cardTypes[card.type] !== false;
          return makeDescendantRow({
            key: card.type,
            label: actionInfo.split ? card.shortLabel : card.label,
            resultLabel: card.label,
            desc: actionInfo.split ? undefined : card.desc,
            checked,
            selection: { dim: 'cardType', value: card.type },
            searchTerms: [
              ...(card.searchTerms || []),
              card.label,
              card.shortLabel,
              card.desc,
              ...(actionInfo.searchTerms || []),
              sectionTitle,
              ...TYPE_GROUP_SEARCH_TERMS,
              ...stateSearchTerms(checked),
            ],
          });
        });
        if (actionInfo.split) {
          nodes.push({
            kind: 'typeGroup',
            key: 'type-group:' + actionInfo.key,
            parentKey: actionInfo.key,
            title: actionInfo.title,
            desc: actionInfo.desc,
            total: childRows.length,
            hiddenCount: childRows.filter((row) => !row.checked).length,
            children: childRows,
          });
        } else {
          for (const row of childRows) nodes.push(row);
        }
      }
      groups.push({
        id: 'types-' + sectionTitle,
        zone: 'hide',
        kind: 'types',
        title: sectionTitle,
        rows: nodes,
      });
    }

    const actorValues = desiredFacetValues('actor', facets.actors, settings.blockedActors);
    groups.push({
      id: 'actors',
      zone: 'hide',
      kind: 'flat',
      title: '发起者',
      note: '取消勾选即隐藏该发起者的动态',
      rows: actorValues.map((value) => {
        const checked = !listHas(value, settings.blockedActors);
        return makeDescendantRow({
          key: 'rgf-actor-' + value,
          label: '@' + value,
          desc: undefined,
          checked,
          selection: { dim: 'actor', value },
          searchTerms: [
            '@' + value,
            value,
            'actor',
            ...stateSearchTerms(checked),
            ...GROUP_SEARCH_TERMS.actors,
          ],
        });
      }),
    });

    const repoValues = desiredFacetValues('repo', facets.repos, settings.blockedRepos);
    groups.push({
      id: 'repos',
      zone: 'hide',
      kind: 'flat',
      title: '仓库',
      note: '取消勾选即隐藏该仓库的动态',
      rows: repoValues.map((value) => {
        const checked = !listHas(value, settings.blockedRepos);
        return makeDescendantRow({
          key: 'rgf-repo-' + value,
          label: value,
          desc: undefined,
          checked,
          selection: { dim: 'repo', value },
          searchTerms: [
            value,
            'repo',
            ...stateSearchTerms(checked),
            ...GROUP_SEARCH_TERMS.repos,
          ],
        });
      }),
    });

    return groups;
  }

  // 分类检索视图：panel 只渲染可见性、匹配数与自动展开；匹配规则不进入 panel。
  function panelView(state, snapshot, query) {
    const rawQuery = typeof query === 'string' ? query : '';
    const active = normalizeSearchText(rawQuery).length > 0;
    let matchCount = 0;

    const groups = panelGroups(state, snapshot).map((group) => {
      let groupVisible = !active;
      const rows = group.rows.map((node) => {
        if (node.kind === 'typeGroup') {
          let anyVisible = !active;
          const children = node.children.map((child) => {
            const visible = !active || searchMatches(child.search, rawQuery);
            if (active && visible) {
              matchCount += 1;
              anyVisible = true;
            }
            return { ...child, visible };
          });
          if (active && anyVisible) groupVisible = true;
          return { ...node, children, visible: active ? anyVisible : true };
        }
        const visible = !active || searchMatches(node.search, rawQuery);
        if (active && visible) {
          matchCount += 1;
          groupVisible = true;
        }
        return { ...node, visible };
      });
      return { ...group, rows, visible: active ? groupVisible : true };
    });

    return {
      query: rawQuery,
      queryKey: normalizeSearchText(rawQuery),
      active,
      matchCount,
      groups,
    };
  }

  return {
    normalize,
    merge,
    decide,
    isQuickHidden,
    quickActionTargetLabel,
    quickActions,
    applyQuick,
    undoQuick,
    applySelection,
    summary,
    clearConditions,
    panelGroups,
    panelView,
  };
})();
