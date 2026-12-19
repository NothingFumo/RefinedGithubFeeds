// RefinedGithubFeeds - 过滤运行时（FilterRuntime）
// 深层 module：唯一 Settings 订阅、DOM 扫描、条目裁决结果、隐藏计数、facets 与诊断。
// 对外发布不可变快照；content/panel 是只读视图 adapter，不再互调全局函数。
'use strict';

const FilterRuntime = (() => {
  const OWN_SELECTOR = '#rgf-toolbar, #rgf-drawer-backdrop, #rgf-drawer, #rgf-palette, #rgf-toolbar-overflow, #rgf-toast, .rgf-quick-btn';

  let started = false;
  let snapshot = null;
  let suspended = false;
  let lastMainExcluded = null;
  let lastFeedRoot = null;
  let lastUnrecognizedSignature = null;
  let observedFacets = { actors: [], repos: [] };
  let refreshTimer = null;
  const listeners = new Set();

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

  function collectUnrecognized(parsed) {
    const counts = new Map();
    for (const { item } of parsed) {
      if ((item.cardSubPosition ?? 0) > 0) continue;
      if (Taxonomy.typeDef(item.eventKey)) continue;
      const key = item.eventKey || '(none)';
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts.entries()].map(([key, count]) => ({ key, count }));
  }

  function logUnrecognized(list) {
    const signature = list.map(({ key, count }) => `${key}×${count}`).join('|');
    if (signature === lastUnrecognizedSignature) return;
    lastUnrecognizedSignature = signature;
    if (list.length === 0) return;
    const total = list.reduce((sum, entry) => sum + entry.count, 0);
    const details = list.map(({ key, count }) => `${key}×${count}`).join('、');
    console.info(`[RefinedGithubFeeds] 本页未识别事件类型 ${total} 条：${details}`);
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

  function buildSnapshot() {
    const state = Settings.get();
    const feed = FeedSurface.findFeed();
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

    const items = FeedSurface.items(feed);
    if (!enabled) {
      lastMainExcluded = null;
      const results = items.map((el) => ({
        el,
        item: null,
        topLevel: true,
        hidden: false,
        wouldHide: false,
      }));
      return freezeSnapshot({
        feedFound: true,
        enabled: false,
        suspended,
        state,
        results,
        actors: observedFacets.actors,
        repos: observedFacets.repos,
        unrecognized: [],
        hiddenCount: 0,
      });
    }

    const me = FeedSurface.currentUser();
    const parsed = items.map((el) => ({ el, item: Shared.buildItem(FeedSurface.readItem(el), me) }));

    // 分组发布的正文预览卡（card_sub_position > 0）是子卡，裁决继承其顶层条目；
    // lastMainExcluded 跨批次保留，兼容主卡与预览卡被分页拆开。
    let mainExcluded = lastMainExcluded;
    const results = parsed.map(({ el, item }) => {
      const isSub = (item.cardSubPosition ?? 0) > 0;
      let excluded;
      if (isSub && mainExcluded !== null) {
        excluded = mainExcluded;
      } else {
        excluded = Shared.decide(item, state);
        if (!isSub) mainExcluded = excluded;
      }
      return {
        el,
        item,
        topLevel: !isSub,
        hidden: excluded && !suspended,
        wouldHide: excluded,
      };
    });
    lastMainExcluded = mainExcluded;

    // 隐藏计数只按顶层条目统计：分组卡与子卡合计 1 条，预览体不额外计数。
    const hiddenCount = results.filter((r) => r.topLevel && r.hidden).length;
    const badgeCount = suspended
      ? results.filter((r) => r.topLevel && r.wouldHide).length
      : hiddenCount;

    const actors = collectFacetValues(parsed, 'actor');
    const repos = collectFacetValues(parsed, 'repo');
    observedFacets = { actors, repos };
    const unrecognized = collectUnrecognized(parsed);
    logUnrecognized(unrecognized);

    return freezeSnapshot({
      feedFound: true,
      enabled: true,
      suspended,
      state,
      results,
      actors,
      repos,
      unrecognized,
      hiddenCount: badgeCount,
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

  function observePage() {
    const observer = new MutationObserver((mutations) => {
      if (mutations.every(isOwnMutation)) return;
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refresh, 100);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  async function start() {
    if (started) return;
    started = true;
    observePage();
    await Settings.read();
    // subscribe 会立即回调当前缓存，触发首次 publish。
    // 任意设置变更（包括 popup / storage 同步）都结束临时撤销，使新条件立即生效。
    Settings.subscribe(() => {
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
    await Settings.patch({ enabled: !!enabled });
  }

  async function setSelection(dim, value, checked) {
    const patch = FilterModel.applySelection(Settings.get(), { dim, value, checked });
    if (!patch || Object.keys(patch).length === 0) return;
    // 用户显式修改过滤条件时结束临时撤销，让本次修改立即可见并持久化。
    suspended = false;
    await Settings.patch(patch);
  }

  function countNewlyHidden(beforeState, afterState) {
    if (!snapshot || !snapshot.feedFound || !snapshot.enabled) return 0;
    let count = 0;
    for (const result of snapshot.results) {
      if (!result.topLevel || !result.item) continue;
      if (!Shared.decide(result.item, beforeState) && Shared.decide(result.item, afterState)) {
        count += 1;
      }
    }
    return count;
  }

  async function toggleQuick(dim, value) {
    const before = Settings.get();
    const patch = FilterModel.applyQuick(before, dim, value);
    if (!patch || Object.keys(patch).length === 0) return null;
    const after = FilterModel.merge(before, patch);
    const hidden = FilterModel.isQuickHidden(dim, value, after);
    const newlyHidden = hidden ? countNewlyHidden(before, after) : 0;
    suspended = false;
    await Settings.patch(patch);
    return {
      dim,
      value,
      hidden,
      newlyHidden,
      targetLabel: FilterModel.quickActionTargetLabel(dim, value),
    };
  }

  async function undoQuickAction(dim, value) {
    const patch = FilterModel.undoQuick(Settings.get(), dim, value);
    if (!patch || Object.keys(patch).length === 0) return;
    suspended = false;
    await Settings.patch(patch);
  }

  async function clearConditions() {
    const before = Settings.get();
    const next = FilterModel.clearConditions(before);
    suspended = false;
    if (JSON.stringify(before) === JSON.stringify(next)) {
      refresh();
      return next;
    }
    await Settings.replace(next);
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
  };
})();
