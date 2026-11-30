// RefinedGithubFeeds - /feed 内容脚本：本地过滤、角标、快捷按钮
// 原生 Filter 完全交给 GitHub；这里只做本地隐藏与角色/类型细化。
'use strict';

const BADGE_ID = 'rgf-badge';
const BTN_CLASS = 'rgf-quick-btn';

let state = null;
let suspended = false;       // 临时撤销：本页生效，刷新即失效
let lastMainExcluded = null; // 分组发布体继承主卡裁决
let lastFeedRoot = null;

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

function updateBadge(hiddenCount) {
  const badge = getBadge();
  const enabled = !state || state.enabled;
  const text = !enabled
    ? 'RefinedGithubFeeds 已停用（点击启用）'
    : suspended
      ? `已临时撤销过滤 · 隐藏计数 ${hiddenCount}（点击恢复）`
      : hiddenCount > 0
        ? `已隐藏 ${hiddenCount} 条动态，点击临时撤销`
        : '暂无隐藏动态';
  // 文本未变化时不写 DOM，避免触发自身 MutationObserver 造成死循环。
  if (badge.textContent === text) return;
  badge.textContent = text;
  badge.classList.toggle('rgf-badge--off', !enabled);
}

// ---- 过滤主流程 ----
function applyFilter() {
  const feed = FeedSurface.findFeed();
  if (!feed) return;
  if (feed !== lastFeedRoot) {
    lastFeedRoot = feed;
    lastMainExcluded = null;
  }

  const items = FeedSurface.items(feed);
  if (!state || state.enabled === false) {
    lastMainExcluded = null;
    for (const el of items) el.style.removeProperty('display');
    updateBadge(0);
    return;
  }

  const me = currentUser();
  const parsed = items.map((el) => ({ el, item: extractItem(el, me) }));

  // 分组发布的正文预览卡（card_sub_position > 0）没有自己的发起者标记，
  // 裁决继承其主卡；lastMainExcluded 跨批次保留，兼容主卡与预览卡被分页拆开。
  let mainExcluded = lastMainExcluded;
  const results = parsed.map(({ el, item }) => {
    let excluded;
    if ((item.cardSubPosition ?? 0) > 0 && mainExcluded !== null) {
      excluded = mainExcluded;
    } else {
      excluded = decide(item, state);
      mainExcluded = excluded;
    }
    return { el, item, hidden: excluded && !suspended, wouldHide: excluded };
  });
  lastMainExcluded = mainExcluded;

  const hiddenCount = results.filter((r) => r.hidden).length;
  const badgeCount = suspended
    ? results.filter((r) => r.wouldHide).length
    : hiddenCount;

  for (const { el, item, hidden } of results) {
    el.style.setProperty('display', hidden ? 'none' : '', 'important');
    attachQuickButtons(el, item);
  }
  updateBadge(badgeCount);
}

// ---- 悬停快捷按钮 ----
let styleInjected = false;
function ensureButtonStyle() {
  if (styleInjected) return;
  styleInjected = true;
  const css = `
.${BTN_CLASS} {
  position: absolute; top: 8px; right: 8px; display: none; gap: 4px; z-index: 30;
}
${FeedSurface.itemSelector}:hover .${BTN_CLASS} { display: flex; }
.${BTN_CLASS} button {
  font-size: 11px; padding: 2px 6px; border-radius: 6px; cursor: pointer;
  border: 1px solid var(--color-border-default, #d1d9e0);
  background: var(--color-canvas-subtle, #f6f8fa);
  color: var(--color-fg-muted, #59636e);
}
.${BTN_CLASS} button:hover { color: var(--color-accent-fg, #0969da); border-color: currentColor; }
`;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}

function attachQuickButtons(el, item) {
  ensureButtonStyle();
  if (el.querySelector(':scope > .' + BTN_CLASS)) return;
  el.style.position = 'relative';
  const wrap = document.createElement('div');
  wrap.className = BTN_CLASS;

  if (item.cardType && typeDef(item.cardType)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '隐藏此类动态';
    btn.addEventListener('click', async (event) => {
      event.stopPropagation();
      event.preventDefault();
      await Settings.patch({
        cardTypes: { ...Settings.get().cardTypes, [item.cardType]: false },
      });
    });
    wrap.appendChild(btn);
  }

  if (wrap.children.length > 0) el.prepend(wrap);
}

// ---- 初始化与监听 ----
async function init() {
  await Settings.read();
  state = Settings.get();
  Settings.subscribe((next) => {
    state = next;
    applyFilter();
  });
  applyFilter();
}

getBadge().addEventListener('click', async () => {
  if (state && state.enabled === false) {
    await Settings.patch({ enabled: true });
    return;
  }
  suspended = !suspended;
  applyFilter();
});

// 去抖：GitHub 渲染与自身 DOM 写入会触发高频 mutation，合并为一次重过滤。
let filterTimer = null;
function scheduleApplyFilter() {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(applyFilter, 100);
}

const observer = new MutationObserver((mutations) => {
  const own = mutations.every((mutation) =>
    mutation.target.closest?.('#' + BADGE_ID + ', .' + BTN_CLASS));
  if (own) return;
  scheduleApplyFilter();
});
observer.observe(document.body, { childList: true, subtree: true });

init().catch((error) => {
  console.error('[RefinedGithubFeeds] init failed', error);
});
