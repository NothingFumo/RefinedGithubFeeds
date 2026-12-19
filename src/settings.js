// RefinedGithubFeeds - 设置持久化 adapter
// 一个 interface：read / get / patch / replace / subscribe；键名与单飞写入都在这里。
// 状态归一化、旧键迁移与合并由 FilterModel 负责。
'use strict';

const Settings = (() => {
  const STORAGE_KEYS = {
    enabled: 'rgf.enabled',
    scope: 'rgf.scope',
    sections: 'rgf.sections',
    cardTypes: 'rgf.cardTypes',
    blockedActors: 'rgf.blockedActors',
    blockedRepos: 'rgf.blockedRepos',
  };

  function fromStorage(raw) {
    const source = raw || {};
    return FilterModel.normalize({
      enabled: source[STORAGE_KEYS.enabled],
      scope: source[STORAGE_KEYS.scope],
      sections: source[STORAGE_KEYS.sections],
      cardTypes: source[STORAGE_KEYS.cardTypes],
      blockedActors: source[STORAGE_KEYS.blockedActors],
      blockedRepos: source[STORAGE_KEYS.blockedRepos],
    });
  }

  function toStorage(state) {
    return {
      [STORAGE_KEYS.enabled]: state.enabled,
      [STORAGE_KEYS.scope]: state.scope,
      [STORAGE_KEYS.sections]: state.sections,
      [STORAGE_KEYS.cardTypes]: state.cardTypes,
      [STORAGE_KEYS.blockedActors]: state.blockedActors,
      [STORAGE_KEYS.blockedRepos]: state.blockedRepos,
    };
  }

  // adapter: { get, set, onChange?, removeLegacy? }。
  // 两个 adapter：chrome.storage.sync 与内存（测试用）。
  function create(adapter) {
    let cache = null;
    let queue = Promise.resolve();
    let lastJson = '';
    let legacyCleaned = false;
    const listeners = new Set();

    async function read() {
      if (cache) return cache;
      const raw = await adapter.get();
      const normalized = fromStorage(raw);
      cache = normalized;
      lastJson = JSON.stringify(cache);

      // 旧版 cardTypes 单键迁移后，把清洗结果写回存储，避免旧键继续残留。
      const rawCardTypes = raw && typeof raw[STORAGE_KEYS.cardTypes] === 'object' && raw[STORAGE_KEYS.cardTypes] !== null
        ? raw[STORAGE_KEYS.cardTypes]
        : {};
      if (JSON.stringify(rawCardTypes) !== JSON.stringify(normalized.cardTypes)) {
        queue = queue
          .then(() => adapter.set(toStorage(normalized)))
          .catch((error) => {
            console.error('[RefinedGithubFeeds] legacy settings cleanup failed', error);
          });
        await queue;
      }

      if (!legacyCleaned && adapter.removeLegacy) {
        legacyCleaned = true;
        Promise.resolve(adapter.removeLegacy()).catch(() => {});
      }
      return cache;
    }

    function get() {
      return cache || FilterModel.normalize({});
    }

    async function patch(partial) {
      await read();
      const next = FilterModel.merge(cache, partial);
      return commit(next);
    }

    // 整态替换：用于清空本地条件等需要真正移除键的场景（patch 只会合并）。
    async function replace(nextState) {
      await read();
      const next = FilterModel.normalize(nextState);
      return commit(next);
    }

    async function commit(next) {
      const json = JSON.stringify(next);
      if (json === lastJson) return next;
      cache = next;
      lastJson = json;
      queue = queue.then(() => adapter.set(toStorage(next)));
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
        const next = fromStorage(await adapter.get());
        const json = JSON.stringify(next);
        if (json === lastJson) return;
        cache = next;
        lastJson = json;
        notify();
      });
    }

    return { read, get, patch, replace, subscribe };
  }

  function chromeAdapter(sync) {
    return {
      async get() {
        return sync.get(Object.values(STORAGE_KEYS));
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

  function memoryAdapter(initial) {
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

  const singleton = (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync)
    ? create(chromeAdapter(chrome.storage.sync))
    : null;

  return {
    create,
    chromeAdapter,
    memoryAdapter,
    read(...args) {
      return singleton.read(...args);
    },
    get(...args) {
      return singleton.get(...args);
    },
    patch(...args) {
      return singleton.patch(...args);
    },
    replace(...args) {
      return singleton.replace(...args);
    },
    subscribe(...args) {
      return singleton.subscribe(...args);
    },
  };
})();
