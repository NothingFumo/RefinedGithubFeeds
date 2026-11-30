// RefinedGithubFeeds - 原生筛选面板注入区块
// 只注入角色范围与细粒度类型；原生分组保持不动，由 GitHub 负责服务端过滤。
'use strict';

const BLOCK_CLASS = 'rgf-filter-block';
const BLOCK_SELECTOR = '.' + BLOCK_CLASS;

let injecting = false;

// 完全仿原生面板行：图标 + 标题 + 描述；不挂 data-action，避免被 Catalyst 接管。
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

  const descWrap = document.createElement('div');
  descWrap.className = 'd-flex flex-column';
  const span = document.createElement('span');
  span.className = 'small color-fg-muted mt-1';
  span.style.marginLeft = '21px';
  span.textContent = desc;
  descWrap.appendChild(span);

  rowEl.append(head, descWrap);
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

function buildRoleSection(section, state) {
  section.appendChild(makeHeader('角色范围', '本地过滤，与 GitHub 原生分组叠加'));

  const list = document.createElement('div');
  list.className = 'SelectMenu-list SelectMenu-list--borderless';
  list.setAttribute('role', 'menu');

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

function buildTypeSections(section, state) {
  for (const { section: title, types } of cardTypesBySection()) {
    section.appendChild(makeHeader(title));

    const list = document.createElement('div');
    list.className = 'SelectMenu-list SelectMenu-list--borderless';
    list.setAttribute('role', 'menu');

    for (const card of types) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = state.cardTypes[card.type] !== false;
      input.dataset.cardType = card.type;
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

function buildBlock(state) {
  const block = document.createElement('div');
  block.className = `${BLOCK_CLASS} tmp-px-3 mt-2`;

  const section = document.createElement('div');
  section.className = 'rgf-subfilters';

  buildRoleSection(section, state);
  buildTypeSections(section, state);

  block.appendChild(section);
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
  for (const input of block.querySelectorAll('input[data-card-type]')) {
    input.checked = state.cardTypes[input.dataset.cardType] !== false;
    updateRow(input);
  }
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
