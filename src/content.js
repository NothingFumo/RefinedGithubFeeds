// RefinedGithubFeeds - /feed 内容脚本视图 adapter：本地显示、角标、隐藏摘要、toast 与快捷按钮
// 状态与裁决来自 FilterRuntime；按钮/摘要语义来自 FilterModel；页面结构来自 FeedSurface。
'use strict';

(() => {
  const BADGE_ID = 'rgf-badge';
  const TOAST_ID = 'rgf-toast';
  const POPOVER_ID = 'rgf-hidden-popover';
  const BTN_CLASS = 'rgf-quick-btn';
  const TOAST_DURATION = 6000;

  let latestSnapshot = null;
  let styleInjected = false;

  let popover = null;
  let popoverHover = false;
  let popoverFocus = false;

  let toast = null;
  let toastAction = null;
  let toastTimer = null;
  let toastRemaining = TOAST_DURATION;
  let toastStartedAt = 0;
  let toastPaused = false;
  let toastStateJson = null;

  function getBadge() {
    let badge = document.getElementById(BADGE_ID);
    if (badge) {
      if (badge.getAttribute('tabindex') !== '0') badge.setAttribute('tabindex', '0');
      if (badge.getAttribute('role') !== 'button') badge.setAttribute('role', 'button');
      return badge;
    }

    badge = document.createElement('div');
    badge.id = BADGE_ID;
    badge.className = 'rgf-badge';
    badge.setAttribute('tabindex', '0');
    badge.setAttribute('role', 'button');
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
    if (badge.textContent !== text) badge.textContent = text;
    badge.classList.toggle('rgf-badge--off', !enabled);
  }

  // ---- 隐藏摘要弹出层（悬停或聚焦角标） ----
  function getPopover() {
    if (popover && popover.isConnected) return popover;
    popover = document.createElement('div');
    popover.id = POPOVER_ID;
    popover.className = 'rgf-hidden-popover';
    popover.setAttribute('role', 'tooltip');
    popover.hidden = true;
    document.body.appendChild(popover);
    return popover;
  }

  function renderPopover(snapshot) {
    const el = getPopover();
    el.textContent = '';

    const title = document.createElement('div');
    title.className = 'rgf-hidden-popover-title';
    title.textContent = snapshot.suspended
      ? `临时撤销中 · 将隐藏 ${snapshot.hiddenCount} 条`
      : '当前生效的隐藏条件';
    el.appendChild(title);

    const list = document.createElement('ul');
    list.className = 'rgf-hidden-popover-list';
    const conditions = snapshot.enabled ? FilterModel.hiddenConditions(snapshot.state) : [];
    if (conditions.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'rgf-hidden-popover-empty';
      empty.textContent = '暂无隐藏条件';
      list.appendChild(empty);
    } else {
      for (const condition of conditions) {
        const item = document.createElement('li');
        item.textContent = condition.label;
        list.appendChild(item);
      }
    }
    el.appendChild(list);
  }

  function positionPopover() {
    if (!popover || popover.hidden) return;
    const badge = document.getElementById(BADGE_ID);
    if (!badge) {
      popover.hidden = true;
      return;
    }
    const rect = badge.getBoundingClientRect();
    popover.style.left = '8px';
    popover.style.top = '8px';
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    let left = rect.left;
    const maxLeft = window.innerWidth - width - 8;
    if (left > maxLeft) left = Math.max(8, maxLeft);
    let top = rect.bottom + 6;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
    popover.style.left = Math.round(left) + 'px';
    popover.style.top = Math.round(top) + 'px';
  }

  function showBadgePopover() {
    if (!latestSnapshot || !latestSnapshot.enabled) return;
    const el = getPopover();
    renderPopover(latestSnapshot);
    el.hidden = false;
    positionPopover();
  }

  function hideBadgePopover() {
    if (popover) popover.hidden = true;
  }

  function updateBadgePopover(snapshot) {
    if (popover && !popover.hidden) {
      renderPopover(snapshot);
      positionPopover();
    }
  }

  // ---- 即时提示（toast） ----
  function dismissToast() {
    if (!toast) return;
    clearTimeout(toastTimer);
    toastTimer = null;
    toast.remove();
    toast = null;
    toastAction = null;
    toastStateJson = null;
    toastPaused = false;
    toastRemaining = TOAST_DURATION;
  }

  function startToastTimer() {
    clearTimeout(toastTimer);
    toastStartedAt = Date.now();
    toastTimer = setTimeout(dismissToast, toastRemaining);
  }

  function pauseToast() {
    if (!toast || toastPaused) return;
    clearTimeout(toastTimer);
    toastTimer = null;
    toastRemaining = Math.max(0, toastRemaining - (Date.now() - toastStartedAt));
    toastPaused = true;
  }

  function resumeToast() {
    if (!toast || !toastPaused) return;
    toastPaused = false;
    if (toastRemaining <= 0) dismissToast();
    else startToastTimer();
  }

  function showToast(result) {
    if (!result || !result.hidden) return;
    dismissToast();

    const el = document.createElement('div');
    el.id = TOAST_ID;
    el.className = 'rgf-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');

    const text = document.createElement('span');
    text.className = 'rgf-toast-text';
    text.textContent = `已隐藏：${result.targetLabel}（本次 ${result.newlyHidden} 条）`;

    const undo = document.createElement('button');
    undo.type = 'button';
    undo.className = 'rgf-toast-btn';
    undo.dataset.rgfToast = 'undo';
    undo.textContent = '撤销';

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'rgf-toast-close';
    close.dataset.rgfToast = 'close';
    close.setAttribute('aria-label', '关闭提示');
    close.textContent = '×';

    el.append(text, undo, close);
    document.body.appendChild(el);

    toast = el;
    toastAction = { dim: result.dim, value: result.value };
    toastStateJson = latestSnapshot ? JSON.stringify(latestSnapshot.state) : '';
    toastRemaining = TOAST_DURATION;
    toastPaused = false;
    startToastTimer();

    el.addEventListener('mouseenter', pauseToast);
    el.addEventListener('mouseleave', resumeToast);
    el.addEventListener('focusin', pauseToast);
    el.addEventListener('focusout', (event) => {
      const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
      if (related && toast && toast.contains(related)) return;
      resumeToast();
    });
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

    // 过滤状态变化（面板修改、其他动作、启用状态）使旧 toast 失效。
    if (toast && toastStateJson !== null && toastStateJson !== JSON.stringify(snapshot.state)) {
      dismissToast();
    }

    if (!snapshot.feedFound) {
      updateBadgePopover(snapshot);
      return;
    }

    for (const result of snapshot.results) {
      const el = result.el;
      if (result.hidden) el.style.setProperty('display', 'none', 'important');
      else el.style.removeProperty('display');
      if (snapshot.enabled && result.topLevel) {
        attachQuickButtons(el, result.item, snapshot.state);
      }
    }
    updateBadge(snapshot);
    if (!snapshot.enabled) hideBadgePopover();
    else updateBadgePopover(snapshot);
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

    const toastControl = target.closest('#' + TOAST_ID + ' [data-rgf-toast]');
    if (toastControl) {
      event.stopPropagation();
      event.preventDefault();
      if (toastControl.dataset.rgfToast === 'undo') {
        const action = toastAction;
        dismissToast();
        if (action) {
          FilterRuntime.undoQuickAction(action.dim, action.value).catch((error) => {
            console.error('[RefinedGithubFeeds] toast undo failed', error);
          });
        }
      } else {
        dismissToast();
      }
      return;
    }

    const quickBtn = target.closest('.' + BTN_CLASS + ' button[data-rgf-dim]');
    if (quickBtn) {
      event.stopPropagation();
      event.preventDefault();
      FilterRuntime.toggleQuick(quickBtn.dataset.rgfDim, quickBtn.dataset.rgfValue)
        .then((result) => {
          if (result && result.hidden) showToast(result);
        })
        .catch((error) => {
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

  // ---- 角标悬停/聚焦摘要与键盘交互 ----
  document.addEventListener('mouseover', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('#' + BADGE_ID)) {
      popoverHover = true;
      showBadgePopover();
    }
  }, true);
  document.addEventListener('mouseout', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const badge = target?.closest('#' + BADGE_ID);
    if (!badge) return;
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (related && badge.contains(related)) return;
    popoverHover = false;
    if (!popoverFocus) hideBadgePopover();
  }, true);
  document.addEventListener('focusin', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('#' + BADGE_ID)) {
      popoverFocus = true;
      showBadgePopover();
    }
  }, true);
  document.addEventListener('focusout', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const badge = target?.closest('#' + BADGE_ID);
    if (!badge) return;
    const related = event.relatedTarget instanceof Node ? event.relatedTarget : null;
    if (related && badge.contains(related)) return;
    popoverFocus = false;
    if (!popoverHover) hideBadgePopover();
  }, true);
  window.addEventListener('scroll', () => {
    if (popover && !popover.hidden) positionPopover();
  }, true);
  window.addEventListener('resize', () => {
    if (popover && !popover.hidden) positionPopover();
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (toast || (popover && !popover.hidden))) {
      event.preventDefault();
      dismissToast();
      hideBadgePopover();
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if ((event.key === 'Enter' || event.key === ' ') && target?.closest('#' + BADGE_ID)) {
      event.preventDefault();
      handleBadgeClick().catch((error) => {
        console.error('[RefinedGithubFeeds] badge keyboard toggle failed', error);
      });
    }
  }, true);

  window.addEventListener('click', handleUiClick, true);
  FilterRuntime.subscribe(render);
  FilterRuntime.start().catch((error) => {
    console.error('[RefinedGithubFeeds] init failed', error);
  });
})();
