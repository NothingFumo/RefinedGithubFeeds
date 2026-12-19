// RefinedGithubFeeds - /feed 内容脚本视图 adapter：本地显示、快捷按钮、快捷菜单与 toast
// 状态与裁决来自 FilterRuntime；按钮/摘要语义来自 FilterModel；页面结构来自 FeedSurface。
'use strict';

(() => {
  const TOAST_ID = 'rgf-toast';
  const BTN_CLASS = 'rgf-quick-btn';
  const TOAST_DURATION = 6000;

  let latestSnapshot = null;
  let styleInjected = false;

  let toast = null;
  let toastAction = null;
  let toastTimer = null;
  let toastRemaining = TOAST_DURATION;
  let toastStartedAt = 0;
  let toastPaused = false;
  let toastStateJson = null;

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

  // ---- 悬停 / 聚焦快捷按钮 + 更多菜单 ----
  function ensureButtonStyle() {
    if (styleInjected) return;
    styleInjected = true;
    const css = `
.${BTN_CLASS} {
  position: absolute; top: 8px; right: 8px; display: flex; align-items: center; gap: 4px;
  z-index: 30; flex-wrap: wrap; justify-content: flex-end; max-width: calc(100% - 16px);
  opacity: 0; pointer-events: none;
}
.js-feed-item-component:hover > .${BTN_CLASS},
.js-feed-item-component:focus-within > .${BTN_CLASS},
.${BTN_CLASS}--open { opacity: 1; pointer-events: auto; }
@media (hover: none), (pointer: coarse) {
  .${BTN_CLASS} { opacity: 1; pointer-events: auto; }
}
.${BTN_CLASS} button {
  font-size: 11px; padding: 2px 7px; border-radius: 6px; cursor: pointer;
  border: 1px solid var(--color-border-default, #d1d9e0);
  background: var(--color-canvas-subtle, #f6f8fa);
  color: var(--color-fg-muted, #59636e);
}
.${BTN_CLASS} button:hover { color: var(--color-accent-fg, #0969da); border-color: currentColor; }
.${BTN_CLASS} button:focus-visible { outline: 2px solid var(--color-accent-emphasis, #0969da); outline-offset: 1px; }
.${BTN_CLASS} button[aria-pressed="true"] {
  color: var(--color-accent-fg, #0969da);
  border-color: var(--color-accent-emphasis, #0969da);
}
.${BTN_CLASS} .rgf-quick-more { padding: 1px 6px; font-weight: 600; letter-spacing: 1px; }
.rgf-quick-menu {
  position: absolute; top: calc(100% + 4px); right: 0; min-width: 176px;
  display: flex; flex-direction: column; padding: 4px; z-index: 40;
  border: 1px solid var(--color-border-default, #d1d9e0); border-radius: 8px;
  background: var(--color-canvas-overlay, #ffffff);
  box-shadow: 0 8px 24px rgba(31, 35, 40, 0.15);
}
.rgf-quick-menu[hidden] { display: none !important; }
.${BTN_CLASS} .rgf-quick-menu-item {
  width: 100%; text-align: left; white-space: nowrap;
  font-size: 12px; padding: 5px 8px; border: 0; border-radius: 5px; cursor: pointer;
  background: transparent; color: var(--color-fg-default, #1f2328);
}
.${BTN_CLASS} .rgf-quick-menu-item:hover { background: var(--color-canvas-subtle, #f6f8fa); color: var(--color-fg-default, #1f2328); }
.rgf-quick-menu-sep { height: 1px; margin: 4px 2px; background: var(--color-border-muted, #d8dee4); }
`;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
  }

  function closeQuickMenus(exceptWrap = null) {
    for (const wrap of document.querySelectorAll('.' + BTN_CLASS + '--open')) {
      if (wrap === exceptWrap) continue;
      wrap.classList.remove(BTN_CLASS + '--open');
      const menu = wrap.querySelector('[data-rgf-quick-menu]');
      if (menu) menu.hidden = true;
      const more = wrap.querySelector('[data-rgf-quick-more]');
      if (more) more.setAttribute('aria-expanded', 'false');
    }
  }

  function removeQuickButtons(el) {
    const wrap = el.querySelector(':scope > .' + BTN_CLASS);
    if (!wrap) return;
    if (wrap.classList.contains(BTN_CLASS + '--open')) closeQuickMenus();
    wrap.remove();
  }

  function createQuickWrap(el, actions) {
    const wrap = document.createElement('div');
    wrap.className = BTN_CLASS;
    wrap.dataset.rgfSignature = actions.map((action) => `${action.dim}:${action.value}`).join('|');
    el.style.position = 'relative';

    const primary = actions.find((action) => action.dim === 'type');
    if (primary) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rgf-quick-primary';
      btn.dataset.rgfDim = primary.dim;
      btn.dataset.rgfValue = primary.value;
      wrap.appendChild(btn);
    }

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'rgf-quick-more';
    more.dataset.rgfQuickMore = 'true';
    more.textContent = '⋯';
    more.setAttribute('aria-haspopup', 'true');
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-label', '更多过滤操作');
    more.title = '更多过滤操作';
    wrap.appendChild(more);

    const menu = document.createElement('div');
    menu.className = 'rgf-quick-menu';
    menu.dataset.rgfQuickMenu = 'true';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;

    const secondary = actions.filter((action) => action.dim !== 'type');
    for (const action of secondary) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rgf-quick-menu-item';
      btn.setAttribute('role', 'menuitemradio');
      btn.dataset.rgfDim = action.dim;
      btn.dataset.rgfValue = action.value;
      menu.appendChild(btn);
    }
    if (secondary.length > 0) {
      const sep = document.createElement('div');
      sep.className = 'rgf-quick-menu-sep';
      menu.appendChild(sep);
    }
    const view = document.createElement('button');
    view.type = 'button';
    view.className = 'rgf-quick-menu-item';
    view.setAttribute('role', 'menuitem');
    view.dataset.rgfMenuAction = 'view-conditions';
    view.textContent = '查看当前条件';
    menu.appendChild(view);

    wrap.append(menu);
    el.prepend(wrap);
    return wrap;
  }

  function attachQuickButtons(el, item, state) {
    ensureButtonStyle();
    const actions = FilterModel.quickActions(item, state);
    if (actions.length === 0) {
      removeQuickButtons(el);
      return;
    }

    const signature = actions.map((action) => `${action.dim}:${action.value}`).join('|');
    let wrap = el.querySelector(':scope > .' + BTN_CLASS);
    if (!wrap || wrap.dataset.rgfSignature !== signature) {
      if (wrap) {
        closeQuickMenus();
        wrap.remove();
      }
      wrap = createQuickWrap(el, actions);
    }

    for (const btn of wrap.querySelectorAll('button[data-rgf-dim]')) {
      const action = actions.find((entry) => entry.dim === btn.dataset.rgfDim
        && entry.value === btn.dataset.rgfValue);
      if (!action) continue;
      if (btn.textContent !== action.label) btn.textContent = action.label;
      btn.setAttribute('aria-pressed', action.pressed ? 'true' : 'false');
      if (btn.title !== action.title) btn.title = action.title;
    }
  }

  // ---- 渲染快照 ----
  function render(snapshot) {
    latestSnapshot = snapshot;

    // 过滤状态变化（工具条、抽屉、命令面板、快捷动作、启用状态）使旧 toast 失效。
    if (toast && toastStateJson !== null && toastStateJson !== JSON.stringify(snapshot.state)) {
      dismissToast();
    }

    if (!snapshot.feedFound) {
      closeQuickMenus();
      return;
    }

    if (!snapshot.enabled) closeQuickMenus();
    for (const result of snapshot.results) {
      const el = result.handle;
      if (result.hidden) el.style.setProperty('display', 'none', 'important');
      else el.style.removeProperty('display');
      if (snapshot.enabled && result.topLevel) {
        attachQuickButtons(el, result.item, snapshot.state);
      } else {
        removeQuickButtons(el);
      }
    }
  }

  // ---- 交互：window 捕获阶段事件委托，兼容 GitHub 克隆/重建 DOM ----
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

    const moreBtn = target.closest('[data-rgf-quick-more]');
    if (moreBtn) {
      event.stopPropagation();
      event.preventDefault();
      const wrap = moreBtn.closest('.' + BTN_CLASS);
      const menu = wrap ? wrap.querySelector('[data-rgf-quick-menu]') : null;
      if (!wrap || !menu) return;
      const willOpen = menu.hidden;
      closeQuickMenus(wrap);
      menu.hidden = !willOpen;
      wrap.classList.toggle(BTN_CLASS + '--open', willOpen);
      moreBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      return;
    }

    const viewConditions = target.closest('[data-rgf-menu-action="view-conditions"]');
    if (viewConditions) {
      event.stopPropagation();
      event.preventDefault();
      closeQuickMenus();
      document.dispatchEvent(new CustomEvent('rgf:open-drawer'));
      return;
    }

    const quickBtn = target.closest('.' + BTN_CLASS + ' button[data-rgf-dim]');
    if (quickBtn) {
      event.stopPropagation();
      event.preventDefault();
      closeQuickMenus();
      FilterRuntime.toggleQuick(quickBtn.dataset.rgfDim, quickBtn.dataset.rgfValue)
        .then((result) => {
          if (result && result.hidden) showToast(result);
        })
        .catch((error) => {
          console.error('[RefinedGithubFeeds] quick toggle failed', error);
        });
      return;
    }

    // 点击页面其他位置时关闭已展开的卡片菜单。
    closeQuickMenus();
  }

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const hasOpenMenu = !!document.querySelector('.' + BTN_CLASS + '--open');
    if (!toast && !hasOpenMenu) return;
    event.preventDefault();
    dismissToast();
    closeQuickMenus();
  }, true);

  window.addEventListener('click', handleUiClick, true);
  FilterRuntime.subscribe(render);
  FilterRuntime.start().catch((error) => {
    console.error('[RefinedGithubFeeds] init failed', error);
  });
})();
