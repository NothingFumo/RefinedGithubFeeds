// RefinedGithubFeeds - /feed 内容脚本视图 adapter：本地显示、角标与快捷按钮
// 状态与裁决来自 FilterRuntime；按钮语义来自 FilterModel；页面结构来自 FeedSurface。
'use strict';

(() => {
  const BADGE_ID = 'rgf-badge';
  const BTN_CLASS = 'rgf-quick-btn';

  let latestSnapshot = null;
  let styleInjected = false;

  function getBadge() {
    let badge = document.getElementById(BADGE_ID);
    if (badge) return badge;

    badge = document.createElement('div');
    badge.id = BADGE_ID;
    badge.className = 'rgf-badge';
    const feed = FeedSurface.findFeed();
    const host = FeedSurface.badgeHost(feed);
    if (host && feed) host.insertBefore(badge, feed);
    else if (host) host.prepend(badge);
    else document.querySelector('main')?.prepend(badge);
    return badge;
  }

  function updateBadge(snapshot) {
    const badge = getBadge();
    const enabled = snapshot.enabled;
    const text = !enabled
      ? 'RefinedGithubFeeds 已停用（点击启用）'
      : snapshot.suspended
        ? `已临时撤销过滤 · 隐藏计数 ${snapshot.hiddenCount}（点击恢复）`
        : snapshot.hiddenCount > 0
          ? `已隐藏 ${snapshot.hiddenCount} 条动态，点击临时撤销`
          : '暂无隐藏动态';
    // 文本未变化时不写 DOM，避免触发自身 MutationObserver 造成死循环。
    if (badge.textContent === text) return;
    badge.textContent = text;
    badge.classList.toggle('rgf-badge--off', !enabled);
  }

  // ---- 悬停快捷按钮 ----
  function ensureButtonStyle() {
    if (styleInjected) return;
    styleInjected = true;
    const css = `
.${BTN_CLASS} {
  position: absolute; top: 8px; right: 8px; display: none; gap: 4px; z-index: 30;
  flex-wrap: wrap; justify-content: flex-end; max-width: calc(100% - 16px);
}
${FeedSurface.itemSelector}:hover .${BTN_CLASS} { display: flex; }
.${BTN_CLASS} button {
  font-size: 11px; padding: 2px 6px; border-radius: 6px; cursor: pointer;
  border: 1px solid var(--color-border-default, #d1d9e0);
  background: var(--color-canvas-subtle, #f6f8fa);
  color: var(--color-fg-muted, #59636e);
}
.${BTN_CLASS} button:hover { color: var(--color-accent-fg, #0969da); border-color: currentColor; }
.${BTN_CLASS} button[aria-pressed="true"] {
  color: var(--color-accent-fg, #0969da);
  border-color: var(--color-accent-emphasis, #0969da);
}
`;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function attachQuickButtons(el, item, state) {
    ensureButtonStyle();
    const actions = FilterModel.quickActions(item, state);
    if (actions.length === 0) return;

    const signature = actions.map((action) => `${action.dim}:${action.value}`).join('|');
    let wrap = el.querySelector(':scope > .' + BTN_CLASS);
    if (!wrap || wrap.dataset.rgfSignature !== signature) {
      if (wrap) wrap.remove();
      wrap = document.createElement('div');
      wrap.className = BTN_CLASS;
      wrap.dataset.rgfSignature = signature;
      el.style.position = 'relative';
      for (const action of actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.rgfDim = action.dim;
        btn.dataset.rgfValue = action.value;
        wrap.appendChild(btn);
      }
      el.prepend(wrap);
    }

    for (const col of wrap.querySelectorAll('button[data-rgf-dim]')) {
      const action = actions.find((entry) => entry.dim === col.dataset.rgfDim
        && entry.value === col.dataset.rgfValue);
      if (!action) continue;
      if (col.textContent !== action.label) col.textContent = action.label;
      col.setAttribute('aria-pressed', action.pressed ? 'true' : 'false');
      if (col.title !== action.title) col.title = action.title;
    }
  }

  // ---- 渲染快照 ----
  function render(snapshot) {
    latestSnapshot = snapshot;
    if (!snapshot.feedFound) return;

    for (const result of snapshot.results) {
      const el = result.el;
      if (result.hidden) el.style.setProperty('display', 'none', 'important');
      else el.style.removeProperty('display');
      if (snapshot.enabled && result.topLevel) {
        attachQuickButtons(el, result.item, snapshot.state);
      }
    }
    updateBadge(snapshot);
  }

  // ---- 交互：window 捕获阶段事件委托，兼容 GitHub 克隆/重建 DOM ----
  async function handleBadgeClick() {
    if (latestSnapshot && latestSnapshot.enabled === false) {
      await FilterRuntime.setEnabled(true);
      return;
    }
    FilterRuntime.toggleSuspended();
  }

  function handleUiClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const quickBtn = target.closest('.' + BTN_CLASS + ' button[data-rgf-dim]');
    if (quickBtn) {
      event.stopPropagation();
      event.preventDefault();
      FilterRuntime.toggleQuick(quickBtn.dataset.rgfDim, quickBtn.dataset.rgfValue).catch((error) => {
        console.error('[RefinedGithubFeeds] quick toggle failed', error);
      });
      return;
    }

    if (target.closest('#' + BADGE_ID)) {
      event.stopPropagation();
      event.preventDefault();
      handleBadgeClick().catch((error) => {
        console.error('[RefinedGithubFeeds] badge toggle failed', error);
      });
    }
  }

  window.addEventListener('click', handleUiClick, true);
  FilterRuntime.subscribe(render);
  FilterRuntime.start().catch((error) => {
    console.error('[RefinedGithubFeeds] init failed', error);
  });
})();
