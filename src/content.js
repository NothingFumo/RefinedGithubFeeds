// RefinedGithubFeeds - /feed 内容脚本：本地过滤、角标、快捷按钮
// 原生 Filter 完全交给 GitHub；这里只做本地隐藏与多维度细化。
'use strict';

const BADGE_ID = 'rgf-badge';
const BTN_CLASS = 'rgf-quick-btn';

let state = null;
let suspended = false;       // 临时撤销：本页生效，刷新即失效
let lastMainExcluded = null; // 分组发布体继承主卡裁决
let lastFeedRoot = null;

// 本页识别到的维度值与隐藏摘要：Filter 面板注入区块直接读取，保持实时对应。
const FeedFacets = {
  actors: [],
  repos: [],
  hiddenCount: 0,
  suspended: false,
  enabled: true,
};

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

function notifyPanel() {
  if (typeof syncPanelFacets === 'function') syncPanelFacets();
  if (typeof syncPanelSummary === 'function') syncPanelSummary();
}

function collectFacetValues(parsed, key) {
  const seen = new Set();
  const out = [];
  for (const { item } of parsed) {
    // 分组发布体没有自己的发起者标记，正文里的 hovercard 可能是无关机器人。
    if (key === 'actor' && (item.cardSubPosition ?? 0) > 0) continue;
    const value = item[key];
    if (!value) continue;
    const lower = String(value).toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(value);
  }
  return out;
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
    FeedFacets.hiddenCount = 0;
    FeedFacets.suspended = suspended;
    FeedFacets.enabled = false;
    updateBadge(0);
    notifyPanel();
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

  FeedFacets.actors = collectFacetValues(parsed, 'actor');
  FeedFacets.repos = collectFacetValues(parsed, 'repo');
  FeedFacets.hiddenCount = badgeCount;
  FeedFacets.suspended = suspended;
  FeedFacets.enabled = true;

  updateBadge(badgeCount);
  notifyPanel();
}

// ---- 悬停快捷按钮 ----
let styleInjected = false;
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

function quickActionsFor(item) {
  const actions = [];
  if (item.cardType && typeDef(item.cardType)) actions.push({ dim: 'type', value: item.cardType });
  const isSub = (item.cardSubPosition ?? 0) > 0;
  if (!isSub && item.actor) actions.push({ dim: 'actor', value: item.actor });
  if (item.repo) actions.push({ dim: 'repo', value: item.repo });
  return actions;
}

function quickDimHidden(dim, value, current) {
  const settings = current || {};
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
    const def = typeDef(value);
    return `隐藏/恢复 ${def ? def.label : value} 类型的动态，并同步 Filter 面板`;
  }
  if (dim === 'actor') return `隐藏/恢复 @${value} 发起的动态，并同步 Filter 面板`;
  if (dim === 'repo') return `隐藏/恢复 ${value} 仓库的动态，并同步 Filter 面板`;
  return '';
}

async function toggleQuickDim(dim, value) {
  const current = Settings.get();
  if (dim === 'type') {
    const hidden = (current.cardTypes || {})[value] === false;
    // hidden=true 表示当前已隐藏，恢复时写回 true（面板按 !== false 判断显示）。
    await Settings.patch({
      cardTypes: { ...current.cardTypes, [value]: hidden },
    });
    return;
  }
  const key = dim === 'actor' ? 'blockedActors' : 'blockedRepos';
  const list = current[key] || [];
  const blocked = listHas(value, list);
  const needle = String(value).toLowerCase();
  const next = blocked
    ? list.filter((entry) => String(entry).toLowerCase() !== needle)
    : [...list, value];
  await Settings.patch({ [key]: next });
}

function attachQuickButtons(el, item) {
  ensureButtonStyle();
  const actions = quickActionsFor(item);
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
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        event.preventDefault();
        toggleQuickDim(action.dim, action.value).catch((error) => {
          console.error('[RefinedGithubFeeds] quick toggle failed', error);
        });
      });
      wrap.appendChild(btn);
    }
    el.prepend(wrap);
  }

  const current = state || Settings.get();
  for (const btn of wrap.querySelectorAll('button[data-rgf-dim]')) {
    const dim = btn.dataset.rgfDim;
    const value = btn.dataset.rgfValue;
    const hidden = quickDimHidden(dim, value, current);
    const label = quickButtonLabel(dim, value, hidden);
    if (btn.textContent !== label) btn.textContent = label;
    btn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
    const title = quickButtonTitle(dim, value);
    if (btn.title !== title) btn.title = title;
  }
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
