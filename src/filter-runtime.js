// RefinedGithubFeeds - 过滤运行时（FilterRuntime）
// 深层 module：可构造的运行时 + 显式 settings/page/observer adapter + 纯条目投影 + 不可变快照。
// 生产 singleton 由 content/panel 使用；测试通过 create() 注入内存 adapter。
'use strict';

const FilterRuntime = (() => {
  const OWN_SELECTOR = '#rgf-toolbar, #rgf-drawer-backdrop, #rgf-drawer, #rgf-palette, #rgf-toolbar-overflow, #rgf-toast, .rgf-quick-btn';

  // ---- 生产 DOM 观察 adapter（工厂外；测试注入自己的 observe） ----
  function isOwnMutation(mutation) {
    const target = mutation.target;
    if (target instanceof Element && target.closest(OWN_SELECTOR)) return true;
    if (mutation.removedNodes.length > 0) return false;
    if (mutation.addedNodes.length > 0) {
      return [...mutation.addedNodes].every((node) => node instanceof Element
        && (node.id === 'rgf-toolbar'
          || node.id === 'rgf-drawer-backdrop'
          || node.id === 'rgf-drawer'
          || node.id === 'rgf-palette'
          || node.id === 'rgf-toolbar-overflow'
          || node.id === 'rgf-toast'
          || node.matches('.rgf-quick-btn')));
    }
    return false;
  }

  function observePage(onChange) {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
      return () => {};
    }
    const observer = new MutationObserver((mutations) => {
      if (mutations.every(isOwnMutation)) return;
      onChange();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    return () => observer.disconnect();
  }

  // ---- 纯投影：状态 + 条目信号 -> results / counts；不访问 DOM 或 storage ----
  function evaluateItems({
    state,
    handles,
    me,
    suspended,
    previousMainExcluded,
    readItem,
    buildItem,
    decide,
  }) {
    const enabled = state.enabled !== false;
    if (!enabled) {
      return {
        enabled: false,
        results: handles.map((handle) => ({
          handle,
          item: null,
          topLevel: true,
          hidden: false,
          wouldHide: false,
        })),
        mainExcluded: null,
        parsed: null,
        hiddenCount: 0,
      };
    }

    const parsed = handles.map((handle) => ({ handle, item: buildItem(readItem(handle), me) }));
    // 分组发布的正文预览卡（card_sub_position > 0）继承其顶层条目裁决；
    // previousMainExcluded 跨批次保留，兼容主卡与预览卡被分页拆开。
    let mainExcluded = previousMainExcluded;
    const results = parsed.map(({ handle, item }) => {
      const isSub = (item.cardSubPosition ?? 0) > 0;
      let excluded;
      if (isSub && mainExcluded !== null) {
        excluded = mainExcluded;
      } else {
        excluded = decide(item, state);
        if (!isSub) mainExcluded = excluded;
      }
      return {
        handle,
        item,
        topLevel: !isSub,
        hidden: excluded && !suspended,
        wouldHide: excluded,
      };
    });
    const hiddenCount = suspended
      ? results.filter((result) => result.topLevel && result.wouldHide).length
      : results.filter((result) => result.topLevel && result.hidden).length;

    return {
      enabled: true,
      results,
      mainExcluded,
      parsed,
      hiddenCount,
    };
  }

  function collectFacetValues(parsed, key) {
    const seen = new Set();
    const out = [];
    for (const { item } of parsed) {
      // 子卡不单独成为筛选对象，其维度值属于顶层条目。
      if ((item.cardSubPosition ?? 0) > 0) continue;
      const value = item[key];
      if (!value) continue;
      const lower = String(value).toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      out.push(value);
    }
    return out;
  }

  function collectUnrecognized(parsed, isKnownType) {
    const counts = new Map();
    for (const { item } of parsed) {
      if ((item.cardSubPosition ?? 0) > 0) continue;
      if (isKnownType(item.eventKey)) continue;
      const key = item.eventKey || '(none)';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()].map(([key, count]) => ({ key, count }));
  }

  function freezeSnapshot(fields) {
    return Object.freeze({
      ...fields,
      results: Object.freeze((fields.results || []).map((result) => Object.freeze(result))),
      actors: Object.freeze([...(fields.actors || [])]),
      repos: Object.freeze([...(fields.repos || [])]),
      unrecognized: Object.freeze((fields.unrecognized || []).map((entry) => Object.freeze(entry))),
    });
  }

  function create(options = {}) {
    const settings = options.settings || (typeof Settings !== 'undefined' ? Settings : null);
    const page = options.page || (typeof FeedSurface !== 'undefined' ? FeedSurface : null);
    const model = options.model || (typeof FilterModel !== 'undefined' ? FilterModel : null);
    const taxonomy = options.taxonomy || (typeof Taxonomy !== 'undefined' ? Taxonomy : null);
    const shared = options.shared || (typeof Shared !== 'undefined' ? Shared : null);
    const observe = options.observe || (typeof document !== 'undefined' ? observePage : (() => () => {}));
    const schedule = options.schedule || ((fn, ms) => setTimeout(fn, ms));
    const cancel = options.cancel || ((timer) => clearTimeout(timer));
    const log = options.log || ((message) => console.info(message));
    const buildItem = options.buildItem || ((signals, me) => shared.buildItem(signals, me));
    const decide = options.decide || ((item, state) => model.decide(item, state));
    const isKnownType = options.isKnownType || ((type) => !!(taxonomy && taxonomy.typeDef(type)));

    let started = false;
    let snapshot = null;
    let suspended = false;
    let lastMainExcluded = null;
    let lastFeedRoot = null;
    let lastUnrecognizedSignature = null;
    let observedFacets = { actors: [], repos: [] };
    let refreshTimer = null;
    let stopObserve = null;
    const listeners = new Set();

    function logUnrecognized(list) {
      const signature = list.map(({ key, count }) => `${key}×${count}`).join('|');
      if (signature === lastUnrecognizedSignature) return;
      lastUnrecognizedSignature = signature;
      if (list.length === 0) return;
      const total = list.reduce((sum, entry) => sum + entry.count, 0);
      const details = list.map(({ key, count }) => `${key}×${count}`).join('、');
      log(`[RefinedGithubFeeds] 本页未识别事件类型 ${total} 条：${details}`);
    }

    function buildSnapshot() {
      const state = settings.get();
      const feed = page.findFeed();
      const enabled = state.enabled !== false;

      if (!feed) {
        return freezeSnapshot({
          feedFound: false,
          enabled,
          suspended,
          state,
          results: [],
          actors: observedFacets.actors,
          repos: observedFacets.repos,
          unrecognized: [],
          hiddenCount: 0,
        });
      }

      if (feed !== lastFeedRoot) {
        lastFeedRoot = feed;
        lastMainExcluded = null;
        lastUnrecognizedSignature = null;
      }

      const handles = page.items(feed);
      const me = page.currentUser();
      const projection = evaluateItems({
        state,
        handles,
        me,
        suspended,
        previousMainExcluded: lastMainExcluded,
        readItem: (handle) => page.readItem(handle),
        buildItem,
        decide,
      });
      lastMainExcluded = projection.mainExcluded;

      if (!projection.enabled) {
        return freezeSnapshot({
          feedFound: true,
          enabled: false,
          suspended,
          state,
          results: projection.results,
          actors: observedFacets.actors,
          repos: observedFacets.repos,
          unrecognized: [],
          hiddenCount: 0,
        });
      }

      const actors = collectFacetValues(projection.parsed, 'actor');
      const repos = collectFacetValues(projection.parsed, 'repo');
      observedFacets = { actors, repos };
      const unrecognized = collectUnrecognized(projection.parsed, isKnownType);
      logUnrecognized(unrecognized);

      return freezeSnapshot({
        feedFound: true,
        enabled: true,
        suspended,
        state,
        results: projection.results,
        actors,
        repos,
        unrecognized,
        hiddenCount: projection.hiddenCount,
      });
    }

    function publish() {
      snapshot = buildSnapshot();
      for (const listener of [...listeners]) {
        try {
          listener(snapshot);
        } catch (error) {
          console.error('[RefinedGithubFeeds] runtime subscriber failed', error);
        }
      }
    }

    function refresh() {
      publish();
    }

    function scheduleRefresh() {
      if (refreshTimer !== null) cancel(refreshTimer);
      refreshTimer = schedule(() => {
        refreshTimer = null;
        refresh();
      }, 100);
    }

    async function start() {
      if (started) return;
      started = true;
      stopObserve = observe(scheduleRefresh);
      await settings.read();
      // subscribe 会立即回调当前缓存，触发首次 publish。
      // 任意设置变更（包括 popup / storage 同步）都结束临时撤销，使新条件立即生效。
      settings.subscribe(() => {
        suspended = false;
        refresh();
      });
    }

    function subscribe(listener) {
      listeners.add(listener);
      if (snapshot) {
        try {
          listener(snapshot);
        } catch (error) {
          console.error('[RefinedGithubFeeds] runtime subscriber failed', error);
        }
      }
      return () => listeners.delete(listener);
    }

    function toggleSuspended() {
      suspended = !suspended;
      refresh();
    }

    async function setEnabled(enabled) {
      await settings.patch({ enabled: !!enabled });
    }

    async function setSelection(dim, value, checked) {
      const patch = model.applySelection(settings.get(), { dim, value, checked });
      if (!patch || Object.keys(patch).length === 0) return;
      // 用户显式修改过滤条件时结束临时撤销，让本次修改立即可见并持久化。
      suspended = false;
      await settings.patch(patch);
    }

    function countNewlyHidden(beforeState, afterState) {
      if (!snapshot || !snapshot.feedFound || !snapshot.enabled) return 0;
      let count = 0;
      for (const result of snapshot.results) {
        if (!result.topLevel || !result.item) continue;
        if (!decide(result.item, beforeState) && decide(result.item, afterState)) {
          count += 1;
        }
      }
      return count;
    }

    async function toggleQuick(dim, value) {
      const before = settings.get();
      const patch = model.applyQuick(before, dim, value);
      if (!patch || Object.keys(patch).length === 0) return null;
      const after = model.merge(before, patch);
      const hidden = model.isQuickHidden(dim, value, after);
      const newlyHidden = hidden ? countNewlyHidden(before, after) : 0;
      suspended = false;
      await settings.patch(patch);
      return {
        dim,
        value,
        hidden,
        newlyHidden,
        targetLabel: model.quickActionTargetLabel(dim, value),
      };
    }

    async function undoQuickAction(dim, value) {
      const patch = model.undoQuick(settings.get(), dim, value);
      if (!patch || Object.keys(patch).length === 0) return;
      suspended = false;
      await settings.patch(patch);
    }

    async function clearConditions() {
      const before = settings.get();
      const next = model.clearConditions(before);
      suspended = false;
      if (JSON.stringify(before) === JSON.stringify(next)) {
        refresh();
        return next;
      }
      await settings.replace(next);
      return next;
    }

    return {
      start,
      subscribe,
      toggleSuspended,
      setEnabled,
      setSelection,
      toggleQuick,
      undoQuickAction,
      clearConditions,
      stop() {
        if (stopObserve) stopObserve();
        stopObserve = null;
      },
    };
  }

  const singleton = create({
    settings: typeof Settings !== 'undefined' ? Settings : null,
    page: typeof FeedSurface !== 'undefined' ? FeedSurface : null,
  });

  return {
    create,
    start: (...args) => singleton.start(...args),
    subscribe: (...args) => singleton.subscribe(...args),
    toggleSuspended: (...args) => singleton.toggleSuspended(...args),
    setEnabled: (...args) => singleton.setEnabled(...args),
    setSelection: (...args) => singleton.setSelection(...args),
    toggleQuick: (...args) => singleton.toggleQuick(...args),
    undoQuickAction: (...args) => singleton.undoQuickAction(...args),
    clearConditions: (...args) => singleton.clearConditions(...args),
  };
})();
