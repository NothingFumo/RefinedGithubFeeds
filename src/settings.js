// RefinedGithubFeeds - 设置模块
// 一个 interface：read / get / patch / subscribe。键名、默认值、合并与单飞写入都在这里。
'use strict';

const SETTINGS_DEFAULTS = {
  enabled: true,
  scope: { roleMode: 'all', onlyMyRepos: false },
  cardTypes: {},
};

const SETTINGS_STORAGE_KEYS = {
  enabled: 'rgf.enabled',
  scope: 'rgf.scope',
  cardTypes: 'rgf.cardTypes',
};

const ROLE_MODES = ['all', 'self', 'orgs', 'users'];

function normalizeSettings(raw) {
  const source = raw || {};
  const scope = source[SETTINGS_STORAGE_KEYS.scope] || {};
  const cardTypes = source[SETTINGS_STORAGE_KEYS.cardTypes];
  return {
    enabled: source[SETTINGS_STORAGE_KEYS.enabled] !== false,
    scope: {
      roleMode: ROLE_MODES.includes(scope.roleMode) ? scope.roleMode : SETTINGS_DEFAULTS.scope.roleMode,
      onlyMyRepos: !!scope.onlyMyRepos,
    },
    cardTypes: cardTypes && typeof cardTypes === 'object' && !Array.isArray(cardTypes)
      ? { ...cardTypes }
      : {},
  };
}

function serializeSettings(state) {
  return {
    [SETTINGS_STORAGE_KEYS.enabled]: state.enabled,
    [SETTINGS_STORAGE_KEYS.scope]: state.scope,
    [SETTINGS_STORAGE_KEYS.cardTypes]: state.cardTypes,
  };
}

function mergeSettings(state, patch) {
  const next = patch || {};
  return {
    enabled: next.enabled === undefined ? state.enabled : !!next.enabled,
    scope: { ...state.scope, ...(next.scope || {}) },
    cardTypes: { ...state.cardTypes, ...(next.cardTypes || {}) },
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
