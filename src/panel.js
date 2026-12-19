// RefinedGithubFeeds - 原生筛选面板注入区块
// 只注入角色范围、事件大类、细粒度类型与发起者/仓库屏蔽；原生分组保持不动。
'use strict';

const BLOCK_CLASS = 'rgf-filter-block';
const BLOCK_SELECTOR = '.' + BLOCK_CLASS;
const FACET_LIMIT = 24;

let injecting = false;

// 完全仿原生面板行：图标 + 标题（+ 可选描述）；不挂 data-action，避免被 Catalyst 接管。
function makeNativeRow({ name, iconKey, checked, label, desc, input }) {
  const rowEl = document.createElement('label');
  rowEl.className = 'd-flex pl-0 my-2 tmp-px-3 flex-column flex-items-start text-normal SelectMenu-item js-navigation-item';
  rowEl.dataset.selected = checked ? 'true' : 'false';
  rowEl.dataset.name = name;

  const head = document.createElement('div');
  head.className = 'd-flex flex-items-center';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('data-component', 'Octicon');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('width', '16');
  svg.setAttribute('data-view-component', 'true');
  svg.setAttribute('class', 'octicon octicon-' + iconKey + ' feed-filter-item-icon color-fg-muted mx-2 tmp-mx-2');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', OCTICON_PATHS[iconKey] || OCTICON_PATHS.person);
  svg.appendChild(path);

  const h5 = document.createElement('h5');
  h5.className = 'd-flex flex-items-center';
  h5.textContent = label;

  head.append(input, svg, h5);
  rowEl.appendChild(head);

  if (desc) {
    const descWrap = document.createElement('div');
    descWrap.className = 'd-flex flex-column';
    const span = document.createElement('span');
    span.className = 'small color-fg-muted mt-1';
    span.style.marginLeft = '21px';
    span.textContent = desc;
    descWrap.appendChild(span);
    rowEl.appendChild(descWrap);
  }
  return rowEl;
}

function makeHeader(title, note) {
  const head = document.createElement('div');
  head.className = 'tmp-px-3 mt-2';
  const h5 = document.createElement('h5');
  h5.className = 'd-flex flex-items-center';
  h5.textContent = title;
  head.appendChild(h5);
  if (note) {
    const p = document.createElement('p');
    p.className = 'small color-fg-muted mt-1';
    p.textContent = note;
    head.appendChild(p);
  }
  return head;
}

function makeList() {
  const list = document.createElement('div');
  list.className = 'SelectMenu-list SelectMenu-list--borderless';
  list.setAttribute('role', 'menu');
  return list;
}

function buildRoleSection(section, state) {
  section.appendChild(makeHeader('角色范围', '本地过滤，与 GitHub 原生分组叠加'));

  const list = makeList();

  const roleOptions = [
    ['all', '全部角色', 'people', '显示所有发起者的动态'],
    ['self', '只看我自己的动态', 'personFill', '仅显示你本人发起的动态'],
    ['orgs', '只看组织的动态', 'organization', '仅显示组织账号发起的动态'],
    ['users', '只看其他用户的动态', 'person', '仅显示其他普通用户发起的动态'],
  ];
  const roleMode = state.scope.roleMode;

  for (const [mode, label, iconKey, desc] of roleOptions) {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'rgf-role-mode';
    input.checked = roleMode === mode;
    input.dataset.roleMode = mode;
    input.addEventListener('change', async () => {
      if (!input.checked) return;
      await Settings.patch({ scope: { roleMode: mode } });
    });
    list.appendChild(makeNativeRow({
      name: 'rgf-role-' + mode,
      iconKey,
      checked: input.checked,
      label,
      desc,
      input,
    }));
  }

  const myRepoInput = document.createElement('input');
  myRepoInput.type = 'checkbox';
  myRepoInput.checked = !!state.scope.onlyMyRepos;
  myRepoInput.dataset.scope = 'onlyMyRepos';
  myRepoInput.addEventListener('change', async () => {
    await Settings.patch({ scope: { onlyMyRepos: myRepoInput.checked } });
  });
  list.appendChild(makeNativeRow({
    name: 'rgf-my-repos',
    iconKey: 'repo',
    checked: myRepoInput.checked,
    label: '只看我仓库的动态',
    desc: '仅显示与你仓库相关的动态',
    input: myRepoInput,
  }));

  section.appendChild(list);
}

function buildSectionSection(section, state) {
  section.appendChild(makeHeader('事件大类', '整组本地隐藏，可与类型开关、角色范围叠加'));

  const list = makeList();
  for (const name of CARD_SECTION_ORDER) {
    const def = sectionDef(name) || { icon: 'repo', desc: '' };
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = (state.sections || {})[name] !== false;
    input.dataset.section = name;
    input.addEventListener('change', async () => {
      await Settings.patch({ sections: { [name]: input.checked } });
    });
    list.appendChild(makeNativeRow({
      name: 'rgf-section-' + name,
      iconKey: def.icon,
      checked: input.checked,
      label: name,
      desc: def.desc,
      input,
    }));
  }
  section.appendChild(list);
}

function buildTypeSections(section, state) {
  for (const { section: title, types } of cardTypesBySection()) {
    section.appendChild(makeHeader(title));

    const list = makeList();

    for (const card of types) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = state.cardTypes[card.type] !== false;
      input.dataset.eventKey = card.type;
      input.addEventListener('change', async () => {
        await Settings.patch({
          cardTypes: { ...Settings.get().cardTypes, [card.type]: input.checked },
        });
      });
      list.appendChild(makeNativeRow({
        name: card.type,
        iconKey: card.icon,
        checked: input.checked,
        label: card.label,
        desc: card.desc,
        input,
      }));
    }

    section.appendChild(list);
  }
}

function facetStateKey(kind) {
  return kind === 'actor' ? 'blockedActors' : 'blockedRepos';
}

function facetIcon(kind) {
  return kind === 'actor' ? 'person' : 'repo';
}

function facetLabel(kind, value) {
  return kind === 'actor' ? '@' + value : value;
}

function facetsForKind(kind) {
  const facets = typeof FeedFacets !== 'undefined' ? FeedFacets : null;
  if (!facets) return [];
  return (kind === 'actor' ? facets.actors : facets.repos) || [];
}

function desiredFacetValues(kind, state) {
  const blocked = state[facetStateKey(kind)] || [];
  const discovered = facetsForKind(kind);
  const out = [];
  const seen = new Set();
  const add = (value) => {
    if (typeof value !== 'string' || !value) return false;
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    out.push(value);
    return true;
  };
  let discoveredAdded = 0;
  for (const value of discovered) {
    if (discoveredAdded >= FACET_LIMIT) break;
    if (add(value)) discoveredAdded += 1;
  }
  // 已屏蔽的项始终保留，即使它已不在当前页的识别结果里，也能在面板里恢复。
  for (const value of blocked) add(value);
  return out;
}

function createFacetRow(kind, value, blocked) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = !blocked;
  if (kind === 'actor') input.dataset.actor = value;
  else input.dataset.repo = value;
  input.addEventListener('change', async () => {
    const current = Settings.get();
    const key = facetStateKey(kind);
    const list = current[key] || [];
    const needle = String(value).toLowerCase();
    const next = input.checked
      ? list.filter((entry) => String(entry).toLowerCase() !== needle)
      : (listHas(value, list) ? list : [...list, value]);
    await Settings.patch({ [key]: next });
  });
  return makeNativeRow({
    name: 'rgf-' + kind + '-' + value,
    iconKey: facetIcon(kind),
    checked: input.checked,
    label: facetLabel(kind, value),
    input,
  });
}

function syncFacetRows(block, kind, state) {
  const list = block.querySelector('[data-rgf-facet-list="' + kind + '"]');
  if (!list) return;
  const blocked = state[facetStateKey(kind)] || [];
  const desired = desiredFacetValues(kind, state);
  const signature = desired
    .map((value) => (listHas(value, blocked) ? '0' : '1') + ':' + value.toLowerCase())
    .join('|');
  if (list.dataset.rgfSignature === signature) return;
  list.dataset.rgfSignature = signature;

  const selector = kind === 'actor' ? 'input[data-actor]' : 'input[data-repo]';
  const existing = new Map();
  for (const input of list.querySelectorAll(selector)) {
    existing.set(input.dataset[kind].toLowerCase(), input);
  }

  const desiredKeys = new Set(desired.map((value) => value.toLowerCase()));
  for (const [key, input] of existing) {
    if (desiredKeys.has(key)) continue;
    const row = input.closest('label');
    if (row) row.remove();
    existing.delete(key);
  }

  for (const value of desired) {
    const key = value.toLowerCase();
    let input = existing.get(key);
    if (!input) {
      const row = createFacetRow(kind, value, listHas(value, blocked));
      list.appendChild(row);
      input = row.querySelector('input');
      existing.set(key, input);
    } else {
      input.checked = !listHas(value, blocked);
      updateRow(input);
    }
  }
}

function buildFacetSection(section, title, note, kind) {
  section.appendChild(makeHeader(title, note));
  const list = makeList();
  list.classList.add('rgf-facet-list');
  list.dataset.rgfFacetList = kind;
  section.appendChild(list);
}

function panelSummaryText() {
  const facets = typeof FeedFacets !== 'undefined' ? FeedFacets : null;
  if (!facets) return '暂无隐藏动态';
  if (!facets.enabled) return '扩展已停用 · 全部条目显示';
  const base = facets.suspended
    ? `已临时撤销过滤 · 将隐藏 ${facets.hiddenCount} 条`
    : facets.hiddenCount > 0
      ? `本地已隐藏 ${facets.hiddenCount} 条动态`
      : '暂无隐藏动态';
  const unknownTotal = (facets.unrecognized || [])
    .reduce((sum, entry) => sum + (entry.count || 0), 0);
  return unknownTotal > 0 ? `${base} · 未识别 ${unknownTotal} 条` : base;
}

function buildBlock(state) {
  const block = document.createElement('div');
  block.className = `${BLOCK_CLASS} tmp-px-3 mt-2`;

  const summary = document.createElement('p');
  summary.className = 'small color-fg-muted mt-1 rgf-panel-summary';
  summary.dataset.rgfSummary = 'true';
  summary.textContent = panelSummaryText();
  block.appendChild(summary);

  const section = document.createElement('div');
  section.className = 'rgf-subfilters';

  buildRoleSection(section, state);
  buildSectionSection(section, state);
  buildTypeSections(section, state);
  buildFacetSection(section, '发起者', '取消勾选即隐藏该发起者的动态', 'actor');
  buildFacetSection(section, '仓库', '取消勾选即隐藏该仓库的动态', 'repo');

  block.appendChild(section);
  syncFacetRows(block, 'actor', state);
  syncFacetRows(block, 'repo', state);
  return block;
}

function buildSeparator() {
  const separator = document.createElement('hr');
  separator.className = 'mb-0 tmp-mx-3';
  separator.dataset.rgfSep = 'true';
  return separator;
}

function currentPanel() {
  const filter = FeedSurface.findFilter();
  const host = FeedSurface.findHost(filter);
  if (!filter || !host) return null;
  return { filter, host };
}

function updateRow(input) {
  const row = input.closest('label');
  if (row) row.dataset.selected = input.checked ? 'true' : 'false';
}

function syncPanelSummary() {
  const panel = currentPanel();
  const block = panel && panel.host.querySelector(':scope > ' + BLOCK_SELECTOR);
  if (!block) return;
  const summary = block.querySelector('[data-rgf-summary]');
  if (!summary) return;
  const text = panelSummaryText();
  if (summary.textContent !== text) summary.textContent = text;
}

function syncPanelFacets() {
  const panel = currentPanel();
  const block = panel && panel.host.querySelector(':scope > ' + BLOCK_SELECTOR);
  if (!block) return;
  const state = Settings.get();
  syncFacetRows(block, 'actor', state);
  syncFacetRows(block, 'repo', state);
  syncPanelSummary();
}

function syncPanelState(state) {
  const panel = currentPanel();
  const block = panel && panel.host.querySelector(':scope > ' + BLOCK_SELECTOR);
  if (!block || !state) return;

  for (const input of block.querySelectorAll('input[data-role-mode]')) {
    input.checked = input.dataset.roleMode === state.scope.roleMode;
    updateRow(input);
  }
  const myRepoInput = block.querySelector('input[data-scope="onlyMyRepos"]');
  if (myRepoInput) {
    myRepoInput.checked = !!state.scope.onlyMyRepos;
    updateRow(myRepoInput);
  }
  for (const input of block.querySelectorAll('input[data-section]')) {
    input.checked = (state.sections || {})[input.dataset.section] !== false;
    updateRow(input);
  }
  for (const input of block.querySelectorAll('input[data-event-key]')) {
    input.checked = state.cardTypes[input.dataset.eventKey] !== false;
    updateRow(input);
  }
  syncFacetRows(block, 'actor', state);
  syncFacetRows(block, 'repo', state);
  syncPanelSummary();
}

function sweepOrphans(host) {
  for (const orphan of document.querySelectorAll('.' + BLOCK_CLASS)) {
    if (!host.contains(orphan)) orphan.remove();
  }
  for (const orphan of document.querySelectorAll('hr[data-rgf-sep]')) {
    if (!host.contains(orphan)) orphan.remove();
  }
}

async function injectPanelBlock() {
  if (injecting) return;
  const panel = currentPanel();
  if (!panel) return;

  injecting = true;
  try {
    await Settings.read();
    const state = Settings.get();
    const { host } = panel;

    sweepOrphans(host);
    if (host.querySelector(':scope > ' + BLOCK_SELECTOR)) {
      syncPanelState(state);
      return;
    }

    for (const stale of host.querySelectorAll(':scope > hr[data-rgf-sep]')) stale.remove();
    host.appendChild(buildSeparator());
    host.appendChild(buildBlock(state));
  } finally {
    injecting = false;
  }
}

// 面板可能晚于页面加载出现（用户打开 Filter 才挂载），观察器兜底。
const panelObserver = new MutationObserver(() => injectPanelBlock());
panelObserver.observe(document.documentElement, { childList: true, subtree: true });

Settings.read().then(() => {
  Settings.subscribe((state) => syncPanelState(state));
  injectPanelBlock();
});
