// RefinedGithubFeeds - 设置模块
// 一个 interface：read / get / patch / subscribe。键名、默认值、合并与单飞写入都在这里。
'use strict';

const SETTINGS_DEFAULTS = {
  enabled: true,
  scope: { roleMode: 'all', onlyMyRepos: false },
  sections: {},
  cardTypes: {},
  blockedActors: [],
  blockedRepos: [],
};

const SETTINGS_STORAGE_KEYS = {
  enabled: 'rgf.enabled',
  scope: 'rgf.scope',
  sections: 'rgf.sections',
  cardTypes: 'rgf.cardTypes',
  blockedActors: 'rgf.blockedActors',
  blockedRepos: 'rgf.blockedRepos',
};

const ROLE_MODES = ['all', 'self', 'orgs', 'users'];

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

function normalizeSettings(raw) {
  const source = raw || {};
  const scope = source[SETTINGS_STORAGE_KEYS.scope] || {};
  const sectionsRaw = source[SETTINGS_STORAGE_KEYS.sections];
  const cardTypes = source[SETTINGS_STORAGE_KEYS.cardTypes];
  const sections = {};
  if (sectionsRaw && typeof sectionsRaw === 'object' && !Array.isArray(sectionsRaw)) {
    for (const [key, value] of Object.entries(sectionsRaw)) {
      if (typeof value === 'boolean') sections[key] = value;
    }
  }
  return {
    enabled: source[SETTINGS_STORAGE_KEYS.enabled] !== false,
    scope: {
      roleMode: ROLE_MODES.includes(scope.roleMode) ? scope.roleMode : SETTINGS_DEFAULTS.scope.roleMode,
      onlyMyRepos: !!scope.onlyMyRepos,
    },
    sections,
    cardTypes: normalizeCardTypes(cardTypes),
    blockedActors: normalizeStringList(source[SETTINGS_STORAGE_KEYS.blockedActors]),
    blockedRepos: normalizeStringList(source[SETTINGS_STORAGE_KEYS.blockedRepos]),
  };
}

function serializeSettings(state) {
  return {
    [SETTINGS_STORAGE_KEYS.enabled]: state.enabled,
    [SETTINGS_STORAGE_KEYS.scope]: state.scope,
    [SETTINGS_STORAGE_KEYS.sections]: state.sections,
    [SETTINGS_STORAGE_KEYS.cardTypes]: normalizeCardTypes(state.cardTypes),
    [SETTINGS_STORAGE_KEYS.blockedActors]: state.blockedActors,
    [SETTINGS_STORAGE_KEYS.blockedRepos]: state.blockedRepos,
  };
}

function mergeSettings(state, patch) {
  const next = patch || {};
  return {
    enabled: next.enabled === undefined ? state.enabled : !!next.enabled,
    scope: { ...state.scope, ...(next.scope || {}) },
    sections: { ...state.sections, ...(next.sections || {}) },
    cardTypes: normalizeCardTypes({ ...state.cardTypes, ...(next.cardTypes || {}) }),
    blockedActors: Array.isArray(next.blockedActors)
      ? normalizeStringList(next.blockedActors)
      : state.blockedActors,
    blockedRepos: Array.isArray(next.blockedRepos)
      ? normalizeStringList(next.blockedRepos)
      : state.blockedRepos,
  };
}

// adapter: { get, set, onChange? }。两个 adapter：chrome.storage.sync 与内存。
function createSettings(adapter) {
  let cache = null;
  let queue = Promise.resolve();
  let lastJson = '';
  let legacyCleaned = false;
  const listeners = new Set();

  async function read() {
    if (cache) return cache;
    cache = normalizeSettings(await adapter.get());
    lastJson = JSON.stringify(cache);
    if (!legacyCleaned && adapter.removeLegacy) {
      legacyCleaned = true;
      Promise.resolve(adapter.removeLegacy()).catch(() => {});
    }
    return cache;
  }

  function get() {
    return cache || normalizeSettings({});
  }

  async function patch(partial) {
    await read();
    const next = mergeSettings(cache, partial);
    const json = JSON.stringify(next);
    cache = next;
    lastJson = json;
    queue = queue.then(() => adapter.set(serializeSettings(next)));
    await queue;
    notify();
    return next;
  }

  function subscribe(listener) {
    listeners.add(listener);
    if (cache) listener(cache);
    return () => listeners.delete(listener);
  }

  function notify() {
    for (const listener of [...listeners]) {
      try {
        listener(cache);
      } catch (error) {
        console.error('[RefinedGithubFeeds] settings subscriber failed', error);
      }
    }
  }

  if (adapter.onChange) {
    adapter.onChange(async () => {
      const next = normalizeSettings(await adapter.get());
      const json = JSON.stringify(next);
      if (json === lastJson) return;
      cache = next;
      lastJson = json;
      notify();
    });
  }

  return { read, get, patch, subscribe };
}

function chromeSettingsAdapter(sync) {
  return {
    async get() {
      return sync.get(Object.values(SETTINGS_STORAGE_KEYS));
    },
    set(values) {
      return sync.set(values);
    },
    removeLegacy() {
      // 旧键：原生分组已改为 pass-through，由 GitHub 服务端负责。
      if (sync.remove) return sync.remove('rgf.nativeGroups');
      return undefined;
    },
    onChange(listener) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'sync') listener(changes);
      });
    },
  };
}

function memorySettingsAdapter(initial) {
  let values = { ...(initial || {}) };
  const listeners = [];
  return {
    async get() {
      return { ...values };
    },
    async set(next) {
      const changes = {};
      for (const [key, value] of Object.entries(next)) {
        changes[key] = { oldValue: values[key], newValue: value };
      }
      values = { ...values, ...next };
      for (const listener of [...listeners]) listener(changes, 'sync');
    },
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

const Settings = (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync)
  ? createSettings(chromeSettingsAdapter(chrome.storage.sync))
  : null;
