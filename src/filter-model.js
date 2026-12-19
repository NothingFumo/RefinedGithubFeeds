// RefinedGithubFeeds - 过滤维度模型（FilterModel）
// 深层 module：维度目录、状态归一化/合并、本地裁决、快捷动作、面板行映射集中在这里。
// settings.js 只做 storage adapter；content/panel 只渲染这里给出的描述。
'use strict';

const FilterModel = (() => {
  const ROLE_MODES = ['all', 'self', 'orgs', 'users'];
  const ROLE_SUMMARY_LABELS = { self: '只看自己', orgs: '只看组织', users: '只看其他用户' };
  const FACET_LIMIT = 24;

  function normalizeCardTypes(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = { ...raw };
    // 旧版 REPOSITORY_RECOMMENDATION 布尔键映射到两个推荐细分键，仅兼容读取。
    if (Object.prototype.hasOwnProperty.call(out, 'REPOSITORY_RECOMMENDATION')) {
      const legacy = out.REPOSITORY_RECOMMENDATION;
      delete out.REPOSITORY_RECOMMENDATION;
      if (legacy === false) {
        if (!Object.prototype.hasOwnProperty.call(out, 'REPOSITORY_RECOMMENDATION:FOR_YOU')) {
          out['REPOSITORY_RECOMMENDATION:FOR_YOU'] = false;
        }
        if (!Object.prototype.hasOwnProperty.call(out, 'REPOSITORY_RECOMMENDATION:FOLLOWED')) {
          out['REPOSITORY_RECOMMENDATION:FOLLOWED'] = false;
        }
      }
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

  // 隐藏摘要：全部当前生效的本地过滤条件，顺序与筛选面板一致。
  function hiddenConditions(state) {
    const settings = state || normalize({});
    if (settings.enabled === false) return [];
    const conditions = [];
    const push = (dim, value, label) => {
      conditions.push({ key: `${dim}:${value}`, dim, value, label });
    };

    const roleMode = settings.scope && settings.scope.roleMode;
    if (roleMode !== 'all' && ROLE_SUMMARY_LABELS[roleMode]) {
      push('roleMode', roleMode, '角色范围 · ' + ROLE_SUMMARY_LABELS[roleMode]);
    }
    if (settings.scope && settings.scope.onlyMyRepos) {
      push('onlyMyRepos', true, '只看我仓库');
    }
    for (const section of Taxonomy.CARD_SECTION_ORDER) {
      if (settings.sections[section] === false) {
        push('section', section, '展示大类 · ' + section);
      }
    }

    const knownTypes = new Set();
    for (const card of Taxonomy.CARD_TYPES) {
      knownTypes.add(card.type);
      if (settings.cardTypes[card.type] === false) {
        push('type', card.type, '事件类型 · ' + card.label);
      }
    }
    for (const [type, value] of Object.entries(settings.cardTypes)) {
      if (knownTypes.has(type) || value !== false) continue;
      push('type', type, '事件类型 · ' + type);
    }
    for (const actor of settings.blockedActors) {
      push('actor', actor, '发起者 · @' + actor);
    }
    for (const repo of settings.blockedRepos) {
      push('repo', repo, '仓库 · ' + repo);
    }
    return conditions;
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

  // 面板只消费这个 descriptors；所有维度语义都在这里。
  function panelGroups(state, snapshot) {
    const settings = state || normalize({});
    const facets = snapshot || {};
    const groups = [];

    const roleOptions = [
      ['all', '全部角色', 'people', '显示所有发起者的动态'],
      ['self', '只看我自己的动态', 'personFill', '仅显示你本人发起的动态'],
      ['orgs', '只看组织的动态', 'organization', '仅显示组织账号发起的动态'],
      ['users', '只看其他用户的动态', 'person', '仅显示其他普通用户发起的动态'],
    ];
    const roleRows = roleOptions.map(([mode, label, iconKey, desc]) => ({
      key: 'rgf-role-' + mode,
      name: 'rgf-role-' + mode,
      iconKey,
      label,
      desc,
      checked: settings.scope.roleMode === mode,
      inputType: 'radio',
      inputName: 'rgf-role-mode',
      dataset: { roleMode: mode },
      selection: { dim: 'roleMode', value: mode },
    }));
    roleRows.push({
      key: 'rgf-my-repos',
      name: 'rgf-my-repos',
      iconKey: 'repo',
      label: '只看我仓库的动态',
      desc: '仅显示与你仓库相关的动态',
      checked: !!settings.scope.onlyMyRepos,
      inputType: 'checkbox',
      dataset: { scope: 'onlyMyRepos' },
      selection: { dim: 'onlyMyRepos', value: true },
    });
    groups.push({
      id: 'role',
      title: '角色范围',
      note: '本地过滤，与 GitHub 原生分组叠加',
      rows: roleRows,
    });

    groups.push({
      id: 'sections',
      title: '事件大类',
      note: '整组本地隐藏，可与类型开关、角色范围叠加',
      rows: Taxonomy.CARD_SECTION_ORDER.map((name) => {
        const def = Taxonomy.sectionDef(name);
        return {
          key: 'rgf-section-' + name,
          name: 'rgf-section-' + name,
          iconKey: def.icon,
          label: name,
          desc: def.desc,
          checked: settings.sections[name] !== false,
          inputType: 'checkbox',
          dataset: { section: name },
          selection: { dim: 'section', value: name },
        };
      }),
    });

    for (const { section: title, types } of Taxonomy.cardTypesBySection()) {
      groups.push({
        id: 'types-' + title,
        title,
        rows: types.map((card) => ({
          key: card.type,
          name: card.type,
          iconKey: card.icon,
          label: card.label,
          desc: card.desc,
          checked: settings.cardTypes[card.type] !== false,
          inputType: 'checkbox',
          dataset: { eventKey: card.type },
          selection: { dim: 'cardType', value: card.type },
        })),
      });
    }

    const actorValues = desiredFacetValues('actor', facets.actors, settings.blockedActors);
    groups.push({
      id: 'actors',
      title: '发起者',
      note: '取消勾选即隐藏该发起者的动态',
      rows: actorValues.map((value) => ({
        key: 'rgf-actor-' + value,
        name: 'rgf-actor-' + value,
        iconKey: 'person',
        label: '@' + value,
        desc: undefined,
        checked: !listHas(value, settings.blockedActors),
        inputType: 'checkbox',
        dataset: { actor: value },
        selection: { dim: 'actor', value },
      })),
    });

    const repoValues = desiredFacetValues('repo', facets.repos, settings.blockedRepos);
    groups.push({
      id: 'repos',
      title: '仓库',
      note: '取消勾选即隐藏该仓库的动态',
      rows: repoValues.map((value) => ({
        key: 'rgf-repo-' + value,
        name: 'rgf-repo-' + value,
        iconKey: 'repo',
        label: value,
        desc: undefined,
        checked: !listHas(value, settings.blockedRepos),
        inputType: 'checkbox',
        dataset: { repo: value },
        selection: { dim: 'repo', value },
      })),
    });

    return groups;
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
    hiddenConditions,
    panelGroups,
  };
})();
