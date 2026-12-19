// RefinedGithubFeeds - 本地过滤交互视图 adapter
// feed 顶部工具条 + 独立过滤抽屉 + 分类命令面板 + 条件溢出弹层。
// 维度描述与分类检索来自 FilterModel，状态快照来自 FilterRuntime，原生标记来自 FeedSurface。
'use strict';

(() => {
  const TOOLBAR_ID = 'rgf-toolbar';
  const DRAWER_ID = 'rgf-drawer';
  const DRAWER_BACKDROP_ID = 'rgf-drawer-backdrop';
  const PALETTE_ID = 'rgf-palette';
  const OVERFLOW_ID = 'rgf-toolbar-overflow';
  const CHIP_LIMIT = 6;

  let latestSnapshot = null;
  let drawerOpen = false;
  let paletteOpen = false;
  let paletteQuery = '';
  let paletteSignature = '';
  let overflowOpen = false;

  let drawerReturnFocus = null;
  // 手动展开状态只留在当前页面生命周期内；抽屉关闭重开仍保留。
  const expandedGroups = new Set();

  function makeEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function unknownTotal(snapshot) {
    return (snapshot.unrecognized || []).reduce((sum, entry) => sum + entry.count, 0);
  }

  function retainedConditions(snapshot) {
    const state = snapshot.state || FilterModel.normalize({});
    return snapshot.enabled
      ? FilterModel.activeConditions(state)
      : FilterModel.activeConditions({ ...state, enabled: true });
  }

  function toolbarStatusText(snapshot) {
    if (!snapshot.enabled) return '已停用';
    if (snapshot.suspended) return `临时显示中 · 将隐藏 ${snapshot.hiddenCount} 条`;
    if (snapshot.hiddenCount > 0) return `已隐藏 ${snapshot.hiddenCount} 条`;
    return '暂无隐藏';
  }

  function toolbarMetaText(snapshot) {
    const unknown = unknownTotal(snapshot);
    if (!snapshot.enabled) {
      const retained = retainedConditions(snapshot).length;
      return retained > 0 ? `已保存 ${retained} 项条件` : '';
    }
    return unknown > 0 ? `未识别 ${unknown} 条` : '';
  }

  function drawerSummaryText(snapshot) {
    if (!snapshot.enabled) {
      const retained = retainedConditions(snapshot).length;
      return retained > 0 ? `本地过滤已停用 · 已保存 ${retained} 项条件` : '本地过滤已停用';
    }
    if (snapshot.suspended) return `临时显示全部 · 将隐藏 ${snapshot.hiddenCount} 条`;
    if (snapshot.hiddenCount > 0) return `已隐藏 ${snapshot.hiddenCount} 条动态`;
    return '暂无隐藏动态';
  }

  function removeCondition(condition) {
    const selection = condition && condition.removeSelection;
    if (!selection) return;
    FilterRuntime.setSelection(selection.dim, selection.value, selection.checked)
      .catch((error) => {
        console.error('[RefinedGithubFeeds] remove condition failed', error);
      });
  }

  function createConditionChip(condition) {
    const chip = makeEl('span', `rgf-chip rgf-chip--${condition.kind}`);
    chip.dataset.rgfChipKey = condition.key;
    chip.title = condition.displayLabel;

    const text = makeEl('span', 'rgf-chip-text', condition.displayLabel);
    const remove = makeEl('button', 'rgf-chip-remove', '×');
    remove.type = 'button';
    remove.dataset.rgfRemoveCondition = condition.key;
    remove.setAttribute('aria-label', `移除条件：${condition.displayLabel}`);
    remove.title = '移除';
    remove.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      removeCondition(condition);
    });

    chip.append(text, remove);
    return chip;
  }

  function renderConditionChips(container, conditions, limit) {
    container.textContent = '';
    if (conditions.length === 0) {
      container.hidden = true;
      return;
    }
    container.hidden = false;
    const visible = limit && conditions.length > limit ? conditions.slice(0, limit) : conditions;
    for (const condition of visible) container.appendChild(createConditionChip(condition));

    if (limit && conditions.length > limit) {
      const more = makeEl('button', 'rgf-chip rgf-chip--more', `+${conditions.length - limit}`);
      more.type = 'button';
      more.dataset.rgfToolbarOverflowTrigger = 'true';
      more.setAttribute('aria-haspopup', 'true');
      more.setAttribute('aria-expanded', overflowOpen ? 'true' : 'false');
      more.setAttribute('aria-label', `查看其余 ${conditions.length - limit} 项生效条件`);
      more.title = `还有 ${conditions.length - limit} 项条件`;
      more.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        toggleOverflow();
      });
      container.appendChild(more);
    }
  }

  // ---- 条件溢出弹层 ----
  function ensureOverflowPopover() {
    let el = document.getElementById(OVERFLOW_ID);
    if (el) return el;
    el = makeEl('div', 'rgf-toolbar-overflow');
    el.id = OVERFLOW_ID;
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', '全部生效条件');
    const title = makeEl('div', 'rgf-overflow-title', '全部生效条件');
    const list = makeEl('div', 'rgf-chip-list rgf-overflow-list');
    list.dataset.rgfOverflowList = 'true';
    el.append(title, list);
    document.body.appendChild(el);
    return el;
  }

  function positionOverflow() {
    const el = document.getElementById(OVERFLOW_ID);
    const toolbar = document.getElementById(TOOLBAR_ID);
    if (!el || el.hidden || !toolbar) return;
    const rect = toolbar.getBoundingClientRect();
    const width = Math.min(Math.max(320, rect.width), window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const top = Math.min(rect.bottom + 6, window.innerHeight - 160);
    el.style.width = Math.round(width) + 'px';
    el.style.left = Math.round(left) + 'px';
    el.style.top = Math.round(Math.max(8, top)) + 'px';
  }

  function renderOverflow(snapshot) {
    const el = document.getElementById(OVERFLOW_ID);
    if (!el) return;
    const list = el.querySelector('[data-rgf-overflow-list]');
    const conditions = snapshot.enabled ? FilterModel.activeConditions(snapshot.state) : [];
    renderConditionChips(list, conditions, 0);
    el.hidden = conditions.length === 0;
  }

  function closeOverflow() {
    if (!overflowOpen) return;
    overflowOpen = false;
    const el = document.getElementById(OVERFLOW_ID);
    if (el) el.hidden = true;
    const trigger = document.querySelector('[data-rgf-toolbar-overflow-trigger]');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
  }

  function openOverflow() {
    if (!latestSnapshot || !latestSnapshot.enabled) return;
    const conditions = FilterModel.activeConditions(latestSnapshot.state);
    if (conditions.length <= CHIP_LIMIT) return;
    overflowOpen = true;
    const el = ensureOverflowPopover();
    renderOverflow(latestSnapshot);
    el.hidden = false;
    positionOverflow();
    const trigger = document.querySelector('[data-rgf-toolbar-overflow-trigger]');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
  }

  function toggleOverflow() {
    if (overflowOpen) closeOverflow();
    else openOverflow();
  }

  // ---- 工具条 ----
  function createToolbar() {
    const toolbar = makeEl('div', 'rgf-toolbar');
    toolbar.id = TOOLBAR_ID;
    toolbar.setAttribute('role', 'region');
    toolbar.setAttribute('aria-label', '本地过滤工具条');

    const main = makeEl('div', 'rgf-toolbar-main');
    const statusGroup = makeEl('div', 'rgf-toolbar-status-group');
    const title = makeEl('span', 'rgf-toolbar-title', '本地过滤');
    const status = makeEl('span', 'rgf-toolbar-status');
    status.dataset.rgfToolbarStatus = 'true';
    const meta = makeEl('span', 'rgf-toolbar-meta');
    meta.dataset.rgfToolbarMeta = 'true';
    statusGroup.append(title, status, meta);

    const search = makeEl('div', 'rgf-toolbar-search');
    search.dataset.rgfToolbarSearch = 'true';
    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'form-control input-sm rgf-toolbar-search-input';
    input.placeholder = '搜索/添加条件…';
    input.setAttribute('aria-label', '搜索分类与过滤条件');
    input.setAttribute('aria-controls', PALETTE_ID);
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');
    input.dataset.rgfPaletteInput = 'true';
    const clear = makeEl('button', 'rgf-btn rgf-btn--ghost rgf-toolbar-search-clear', '×');
    clear.type = 'button';
    clear.dataset.rgfPaletteClear = 'true';
    clear.setAttribute('aria-label', '清空搜索');
    clear.title = '清空搜索';
    clear.hidden = true;
    search.append(input, clear);

    const actions = makeEl('div', 'rgf-toolbar-actions');
    const temp = makeEl('button', 'rgf-btn', '临时显示全部');
    temp.type = 'button';
    temp.dataset.rgfToolbarTemp = 'true';
    const enable = makeEl('button', 'rgf-btn rgf-btn--primary', '启用');
    enable.type = 'button';
    enable.dataset.rgfToolbarEnable = 'true';
    enable.hidden = true;
    const open = makeEl('button', 'rgf-btn', '调整筛选');
    open.type = 'button';
    open.dataset.rgfToolbarOpen = 'true';
    actions.append(temp, enable, open);

    main.append(statusGroup, search, actions);
    const chips = makeEl('div', 'rgf-toolbar-chips');
    chips.dataset.rgfToolbarChips = 'true';
    chips.hidden = true;
    toolbar.append(main, chips);

    input.addEventListener('focus', () => {
      if (!latestSnapshot || !latestSnapshot.enabled) return;
      if (!paletteOpen) openPalette();
    });
    input.addEventListener('input', () => {
      paletteQuery = input.value;
      clear.hidden = paletteQuery.length === 0;
      if (!latestSnapshot || !latestSnapshot.enabled) return;
      if (!paletteOpen) openPalette();
      else renderPalette(latestSnapshot);
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    clear.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      clearPaletteQuery();
      input.focus();
    });
    temp.addEventListener('click', () => {
      if (!latestSnapshot || !latestSnapshot.enabled) return;
      FilterRuntime.toggleSuspended();
    });
    enable.addEventListener('click', () => {
      FilterRuntime.setEnabled(true).catch((error) => {
        console.error('[RefinedGithubFeeds] enable failed', error);
      });
    });
    open.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openDrawer();
    });

    return toolbar;
  }

  function ensureToolbar(feed) {
    const host = FeedSurface.toolbarHost(feed);
    let toolbar = document.getElementById(TOOLBAR_ID);
    if (!toolbar || toolbar.parentNode !== host) {
      if (toolbar) toolbar.remove();
      toolbar = createToolbar();
      host.insertBefore(toolbar, feed);
    }
    return toolbar;
  }

  function syncToolbar(toolbar, snapshot) {
    const status = toolbar.querySelector('[data-rgf-toolbar-status]');
    const meta = toolbar.querySelector('[data-rgf-toolbar-meta]');
    const input = toolbar.querySelector('[data-rgf-palette-input]');
    const clear = toolbar.querySelector('[data-rgf-palette-clear]');
    const temp = toolbar.querySelector('[data-rgf-toolbar-temp]');
    const enable = toolbar.querySelector('[data-rgf-toolbar-enable]');
    const chips = toolbar.querySelector('[data-rgf-toolbar-chips]');

    const statusText = toolbarStatusText(snapshot);
    if (status && status.textContent !== statusText) status.textContent = statusText;
    const metaText = toolbarMetaText(snapshot);
    if (meta && meta.textContent !== metaText) meta.textContent = metaText;
    if (meta) meta.hidden = metaText === '';

    if (input) {
      input.disabled = !snapshot.enabled;
      if (input.value !== paletteQuery) input.value = paletteQuery;
      if (!snapshot.enabled && paletteOpen) closePalette({ clear: true });
    }
    if (clear) clear.hidden = paletteQuery.length === 0;

    if (temp) {
      temp.hidden = !snapshot.enabled;
      temp.disabled = !snapshot.enabled || (snapshot.hiddenCount === 0 && !snapshot.suspended);
      const label = snapshot.suspended ? '恢复过滤' : '临时显示全部';
      if (temp.textContent !== label) temp.textContent = label;
      temp.setAttribute('aria-pressed', snapshot.suspended ? 'true' : 'false');
    }
    if (enable) enable.hidden = snapshot.enabled;

    const conditions = snapshot.enabled ? FilterModel.activeConditions(snapshot.state) : [];
    if (overflowOpen && conditions.length <= CHIP_LIMIT) closeOverflow();
    if (chips) renderConditionChips(chips, conditions, CHIP_LIMIT);
    if (overflowOpen) renderOverflow(snapshot);
  }

  // ---- 独立过滤抽屉 ----
  function ensureDrawer() {
    let drawer = document.getElementById(DRAWER_ID);
    let backdrop = document.getElementById(DRAWER_BACKDROP_ID);
    if (drawer && backdrop) return { drawer, backdrop };

    backdrop = makeEl('div', 'rgf-drawer-backdrop');
    backdrop.id = DRAWER_BACKDROP_ID;
    backdrop.hidden = true;
    backdrop.addEventListener('click', closeDrawer);

    drawer = makeEl('aside', 'rgf-drawer');
    drawer.id = DRAWER_ID;
    drawer.hidden = true;
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-labelledby', 'rgf-drawer-title');

    const header = makeEl('header', 'rgf-drawer-header');
    const heading = makeEl('div', 'rgf-drawer-heading');
    const h2 = makeEl('h2', 'rgf-drawer-title', '本地过滤');
    h2.id = 'rgf-drawer-title';
    const summary = makeEl('p', 'rgf-drawer-summary');
    summary.dataset.rgfDrawerSummary = 'true';
    heading.append(h2, summary);
    const close = makeEl('button', 'rgf-icon-btn', '×');
    close.type = 'button';
    close.dataset.rgfDrawerClose = 'true';
    close.setAttribute('aria-label', '关闭本地过滤面板');
    close.addEventListener('click', closeDrawer);
    header.append(heading, close);

    const body = makeEl('div', 'rgf-drawer-body');

    const hideSection = makeEl('section', 'rgf-drawer-section');
    hideSection.dataset.rgfDrawerSection = 'hide';
    const hideHead = makeEl('div', 'rgf-drawer-section-head');
    hideHead.append(
      makeEl('h3', 'rgf-drawer-section-title', '隐藏条件'),
      makeEl('p', 'rgf-drawer-section-note', '取消勾选即隐藏对应事件、事件大类、发起者或仓库'),
    );
    const hideZone = makeEl('div', 'rgf-drawer-zone');
    hideZone.dataset.rgfDrawerZone = 'hide';
    hideSection.append(hideHead, hideZone);

    const scopeSection = makeEl('section', 'rgf-drawer-section');
    scopeSection.dataset.rgfDrawerSection = 'scope';
    const scopeHead = makeEl('div', 'rgf-drawer-section-head');
    scopeHead.append(
      makeEl('h3', 'rgf-drawer-section-title', '聚焦范围'),
      makeEl('p', 'rgf-drawer-section-note', '只保留匹配角色或仓库的动态，可与隐藏条件叠加'),
    );
    const scopeZone = makeEl('div', 'rgf-drawer-zone');
    scopeZone.dataset.rgfDrawerZone = 'scope';
    scopeSection.append(scopeHead, scopeZone);

    body.append(hideSection, scopeSection);

    const footer = makeEl('footer', 'rgf-drawer-footer');
    const diag = makeEl('p', 'rgf-drawer-diag');
    diag.dataset.rgfDrawerDiag = 'true';
    diag.hidden = true;
    const clear = makeEl('button', 'rgf-btn', '清空本地条件');
    clear.type = 'button';
    clear.dataset.rgfDrawerClear = 'true';
    clear.addEventListener('click', () => {
      FilterRuntime.clearConditions().catch((error) => {
        console.error('[RefinedGithubFeeds] clear conditions failed', error);
      });
    });
    footer.append(diag, clear);

    drawer.append(header, body, footer);
    drawer.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return;
      const focusables = [...drawer.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), summary, a[href]',
      )].filter((el) => el.getClientRects().length > 0);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    document.body.append(backdrop, drawer);
    return { drawer, backdrop };
  }

  function openDrawer() {
    if (!latestSnapshot || !latestSnapshot.feedFound) return;
    drawerReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closePalette({ clear: true });
    closeOverflow();
    drawerOpen = true;
    const { drawer, backdrop } = ensureDrawer();
    backdrop.hidden = false;
    drawer.hidden = false;
    syncDrawer(latestSnapshot);
    const close = drawer.querySelector('[data-rgf-drawer-close]');
    if (close) close.focus();
  }

  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    const drawer = document.getElementById(DRAWER_ID);
    const backdrop = document.getElementById(DRAWER_BACKDROP_ID);
    if (drawer) drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    if (drawerReturnFocus && drawerReturnFocus.isConnected
      && drawerReturnFocus !== document.body && drawerReturnFocus !== document.documentElement) {
      drawerReturnFocus.focus();
    } else {
      document.querySelector('[data-rgf-toolbar-open]')?.focus();
    }
  }

  function createInput(row) {
    const input = document.createElement('input');
    input.type = row.inputType;
    if (row.inputType === 'radio' && row.inputName) input.name = row.inputName;
    input.checked = row.checked;
    Object.assign(input.dataset, row.dataset);
    input.addEventListener('change', () => {
      if (row.inputType === 'radio' && !input.checked) return;
      FilterRuntime.setSelection(row.selection.dim, row.selection.value, input.checked)
        .catch((error) => {
          console.error('[RefinedGithubFeeds] drawer selection failed', error);
        });
    });
    return input;
  }

  function createRow(row) {
    const input = createInput(row);
    const iconPath = Taxonomy.OCTICON_PATHS[row.iconKey] || Taxonomy.OCTICON_PATHS.person;
    const rowEl = FeedSurface.createNativeRow({
      name: row.name,
      iconKey: row.iconKey,
      iconPath,
      checked: row.checked,
      label: row.label,
      desc: row.desc,
      input,
    });
    rowEl.dataset.rgfNode = row.name;
    return rowEl;
  }

  function updateRow(rowEl, row) {
    const input = rowEl.querySelector('input');
    if (input && input.checked !== row.checked) input.checked = row.checked;
    FeedSurface.updateRowSelection(rowEl, row.checked);
    rowEl.hidden = row.visible === false;
  }

  function syncRows(list, rows) {
    const desiredNames = new Set(rows.map((row) => row.name));
    const existing = new Map();
    for (const rowEl of [...list.children]) {
      const name = rowEl.dataset?.rgfNode || rowEl.dataset?.name;
      if (!name || !desiredNames.has(name)) {
        rowEl.remove();
        continue;
      }
      existing.set(name, rowEl);
    }
    rows.forEach((row, index) => {
      let rowEl = existing.get(row.name);
      if (!rowEl) {
        rowEl = createRow(row);
        existing.set(row.name, rowEl);
      } else {
        updateRow(rowEl, row);
      }
      const current = list.children[index];
      if (current !== rowEl) list.insertBefore(rowEl, current || null);
    });
  }

  function typeGroupMetaText(node) {
    return node.hiddenCount > 0 ? `已隐藏 ${node.hiddenCount}/${node.total}` : `${node.total} 个细类`;
  }

  function createTypeGroupElement(node) {
    const iconPath = Taxonomy.OCTICON_PATHS[node.iconKey] || Taxonomy.OCTICON_PATHS.person;
    const group = FeedSurface.createTypeGroup({
      key: node.parentKey,
      title: node.title,
      iconKey: node.iconKey,
      iconPath,
      metaText: typeGroupMetaText(node),
      open: expandedGroups.has(node.parentKey),
    });
    group.details.dataset.rgfNode = node.key;
    group.details.dataset.rgfTypeGroup = node.parentKey;
    group.summary.addEventListener('click', () => {
      if (!group.details.open) expandedGroups.add(node.parentKey);
      else expandedGroups.delete(node.parentKey);
    });
    return group;
  }

  function syncTypeNodes(list, nodes) {
    const desired = new Set(nodes.map((node) => (node.kind === 'typeGroup' ? node.key : node.name)));
    const existing = new Map();
    for (const el of [...list.children]) {
      const key = el.dataset?.rgfNode;
      if (!key || !desired.has(key)) {
        el.remove();
        continue;
      }
      existing.set(key, el);
    }
    nodes.forEach((node, index) => {
      let el;
      if (node.kind === 'typeGroup') {
        el = existing.get(node.key);
        let group;
        if (!el) {
          group = createTypeGroupElement(node);
          el = group.details;
        } else {
          group = {
            details: el,
            metaEl: el.querySelector('.rgf-type-group-meta'),
            list: el.querySelector('[data-rgf-subgroup]'),
          };
        }
        const metaText = typeGroupMetaText(node);
        if (group.metaEl && group.metaEl.textContent !== metaText) group.metaEl.textContent = metaText;
        if (group.list) syncRows(group.list, node.children);
        existing.set(node.key, el);
      } else {
        el = existing.get(node.name);
        if (!el) {
          el = createRow(node);
          existing.set(node.name, el);
        } else {
          updateRow(el, node);
        }
      }
      const current = list.children[index];
      if (current !== el) list.insertBefore(el, current || null);
    });
  }

  function groupStructureSignature(groups) {
    return groups.map((group) => {
      if (group.kind !== 'types') return `F|${group.id}|${group.title}|${group.note || ''}`;
      const nodes = group.rows.map((node) => {
        if (node.kind !== 'typeGroup') return `R:${node.name}`;
        return `G:${node.name}:${node.children.map((child) => child.name).join(',')}`;
      }).join(',');
      return `T|${group.id}|${group.title}|${group.note || ''}|${nodes}`;
    }).join('||');
  }

  function syncDrawerHide(container, hideGroups) {
    const signature = groupStructureSignature(hideGroups);
    if (container.dataset.rgfGroupSignature !== signature) {
      container.dataset.rgfGroupSignature = signature;
      container.textContent = '';
      for (const group of hideGroups) {
        const header = FeedSurface.createPanelHeader(group.title, group.note);
        header.dataset.rgfGroupHeader = group.id;
        const list = FeedSurface.createMenuList();
        list.dataset.rgfGroup = group.id;
        container.append(header, list);
      }
    }

    const headers = new Map(
      [...container.querySelectorAll('[data-rgf-group-header]')]
        .map((header) => [header.dataset.rgfGroupHeader, header]),
    );
    const lists = new Map(
      [...container.querySelectorAll('[data-rgf-group]')]
        .map((list) => [list.dataset.rgfGroup, list]),
    );
    for (const group of hideGroups) {
      const header = headers.get(group.id);
      const list = lists.get(group.id);
      if (!list) continue;
      if (group.kind === 'types') {
        syncTypeNodes(list, group.rows);
        if (header) header.hidden = false;
        list.hidden = false;
      } else {
        syncRows(list, group.rows);
        const show = group.rows.length > 0;
        if (header) header.hidden = !show;
        list.hidden = !show;
      }
    }
  }

  function syncDrawerScope(container, scopeGroups) {
    const rows = scopeGroups.flatMap((group) => group.rows);
    let list = container.querySelector('[data-rgf-group="scope"]');
    if (!list) {
      list = FeedSurface.createMenuList();
      list.dataset.rgfGroup = 'scope';
      container.appendChild(list);
    }
    syncRows(list, rows);
  }

  function syncDrawer(snapshot) {
    if (!drawerOpen) return;
    const drawer = document.getElementById(DRAWER_ID);
    if (!drawer) return;
    const summary = drawer.querySelector('[data-rgf-drawer-summary]');
    if (summary) summary.textContent = drawerSummaryText(snapshot);

    const diag = drawer.querySelector('[data-rgf-drawer-diag]');
    if (diag) {
      const unknown = unknownTotal(snapshot);
      diag.hidden = unknown === 0;
      diag.textContent = unknown > 0 ? `未识别 ${unknown} 条事件类型（不参与本地过滤）` : '';
    }

    const clear = drawer.querySelector('[data-rgf-drawer-clear]');
    if (clear) clear.disabled = retainedConditions(snapshot).length === 0;

    const groups = FilterModel.panelGroups(snapshot.state, snapshot);
    const hideZone = drawer.querySelector('[data-rgf-drawer-zone="hide"]');
    const scopeZone = drawer.querySelector('[data-rgf-drawer-zone="scope"]');
    if (hideZone) syncDrawerHide(hideZone, groups.filter((group) => group.zone === 'hide'));
    if (scopeZone) syncDrawerScope(scopeZone, groups.filter((group) => group.zone === 'scope'));
  }

  // ---- 分类命令面板（工具条检索） ----
  function ensurePalette() {
    let palette = document.getElementById(PALETTE_ID);
    if (palette) return palette;
    palette = makeEl('div', 'rgf-palette');
    palette.id = PALETTE_ID;
    palette.hidden = true;
    palette.setAttribute('role', 'region');
    palette.setAttribute('aria-label', '分类检索结果');
    const head = makeEl('div', 'rgf-palette-head');
    head.dataset.rgfPaletteHead = 'true';
    const results = makeEl('div', 'rgf-palette-results');
    results.dataset.rgfPaletteResults = 'true';
    palette.append(head, results);
    document.body.appendChild(palette);
    return palette;
  }

  function positionPalette() {
    const palette = document.getElementById(PALETTE_ID);
    const toolbar = document.getElementById(TOOLBAR_ID);
    if (!palette || palette.hidden || !toolbar) return;
    const anchor = toolbar.querySelector('[data-rgf-toolbar-search]') || toolbar;
    const rect = anchor.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 340), window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const top = Math.min(rect.bottom + 4, window.innerHeight - 120);
    palette.style.width = Math.round(width) + 'px';
    palette.style.left = Math.round(left) + 'px';
    palette.style.top = Math.round(Math.max(8, top)) + 'px';
    palette.style.maxHeight = Math.max(160, window.innerHeight - top - 12) + 'px';
  }

  function closePalette({ clear = true, blur = false } = {}) {
    const wasOpen = paletteOpen;
    paletteOpen = false;
    paletteSignature = '';
    if (clear) paletteQuery = '';
    const input = document.querySelector('[data-rgf-palette-input]');
    const clearBtn = document.querySelector('[data-rgf-palette-clear]');
    if (input) {
      input.setAttribute('aria-expanded', 'false');
      if (clear && input.value !== '') input.value = '';
      if (blur) input.blur();
    }
    if (clearBtn) clearBtn.hidden = paletteQuery.length === 0;
    const palette = document.getElementById(PALETTE_ID);
    if (palette) {
      palette.hidden = true;
      const results = palette.querySelector('[data-rgf-palette-results]');
      if (results) results.textContent = '';
    }
    if (wasOpen && document.activeElement instanceof Element && document.activeElement.closest('#' + PALETTE_ID)) {
      document.activeElement.blur();
    }
  }

  function clearPaletteQuery() {
    paletteQuery = '';
    const input = document.querySelector('[data-rgf-palette-input]');
    const clearBtn = document.querySelector('[data-rgf-palette-clear]');
    if (input) input.value = '';
    if (clearBtn) clearBtn.hidden = true;
    if (paletteOpen && latestSnapshot) renderPalette(latestSnapshot);
  }

  function openPalette() {
    if (!latestSnapshot || !latestSnapshot.feedFound || !latestSnapshot.enabled || drawerOpen) return;
    paletteOpen = true;
    const palette = ensurePalette();
    palette.hidden = false;
    const input = document.querySelector('[data-rgf-palette-input]');
    if (input) input.setAttribute('aria-expanded', 'true');
    renderPalette(latestSnapshot);
    positionPalette();
  }

  function collectPaletteSections(view) {
    const sections = [];
    let current = null;
    const add = (title, row) => {
      if (!current || current.title !== title) {
        current = { title, rows: [] };
        sections.push(current);
      }
      current.rows.push(row);
    };
    for (const group of view.groups) {
      if (!group.visible) continue;
      for (const node of group.rows) {
        if (node.kind === 'typeGroup') {
          if (!node.visible) continue;
          for (const child of node.children) {
            if (child.visible) add(node.title, child);
          }
        } else if (node.visible) {
          add(group.title, node);
        }
      }
    }
    return sections;
  }

  function renderPalette(snapshot) {
    if (!paletteOpen || !snapshot) return;
    const palette = ensurePalette();
    const head = palette.querySelector('[data-rgf-palette-head]');
    const results = palette.querySelector('[data-rgf-palette-results]');
    const view = FilterModel.panelView(snapshot.state, snapshot, paletteQuery);

    if (!view.active) {
      paletteSignature = '';
      head.textContent = '分类检索';
      results.textContent = '';
      const hint = makeEl('p', 'rgf-palette-empty', '输入分类、关系、维度、@发起者或仓库名');
      hint.dataset.rgfPaletteEmpty = 'true';
      results.appendChild(hint);
      return;
    }

    head.textContent = view.matchCount > 0 ? `${view.matchCount} 个匹配 · 点击切换条件` : '无匹配结果';
    if (view.matchCount === 0) {
      paletteSignature = '';
      results.textContent = '';
      const empty = makeEl('p', 'rgf-palette-empty', '没有匹配的过滤条件');
      empty.dataset.rgfPaletteEmpty = 'true';
      results.appendChild(empty);
      return;
    }

    const sections = collectPaletteSections(view);
    const signature = `${view.queryKey}|${sections.map((section) => (
      `${section.title}:${section.rows.map((row) => row.name).join(',')}`
    )).join(';')}`;

    if (signature !== paletteSignature) {
      paletteSignature = signature;
      results.textContent = '';
      const existing = new Map();
      for (const section of sections) {
        const wrapper = makeEl('div', 'rgf-palette-group');
        wrapper.dataset.rgfPaletteGroup = section.title;
        const title = makeEl('div', 'rgf-palette-group-title', section.title);
        wrapper.appendChild(title);
        for (const row of section.rows) {
          const label = makeEl('label', 'rgf-palette-row');
          label.dataset.rgfPaletteRow = row.name;
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.checked = row.checked;
          input.addEventListener('change', () => {
            FilterRuntime.setSelection(row.selection.dim, row.selection.value, input.checked)
              .catch((error) => {
                console.error('[RefinedGithubFeeds] palette toggle failed', error);
              });
          });
          const text = makeEl('span', 'rgf-palette-row-label', row.resultLabel || row.label);
          label.append(input, text);
          wrapper.appendChild(label);
          existing.set(row.name, { input, row });
        }
        results.appendChild(wrapper);
      }
      palette._rgfRows = existing;
    } else {
      const existing = palette._rgfRows || new Map();
      for (const section of sections) {
        for (const row of section.rows) {
          const entry = existing.get(row.name);
          if (entry && entry.input.checked !== row.checked) entry.input.checked = row.checked;
        }
      }
    }
    positionPalette();
  }

  function syncPalette(snapshot) {
    if (!paletteOpen) return;
    renderPalette(snapshot);
  }

  // ---- 渲染入口与全局事件 ----
  function renderView(snapshot) {
    latestSnapshot = snapshot;
    if (!snapshot.feedFound) {
      const toolbar = document.getElementById(TOOLBAR_ID);
      if (toolbar) toolbar.remove();
      closePalette({ clear: true });
      closeOverflow();
      if (drawerOpen) closeDrawer();
      return;
    }
    const feed = FeedSurface.findFeed();
    if (!feed) return;
    const toolbar = ensureToolbar(feed);
    syncToolbar(toolbar, snapshot);
    if (drawerOpen) syncDrawer(snapshot);
    syncPalette(snapshot);
    if (overflowOpen) positionOverflow();
  }

  document.addEventListener('rgf:open-drawer', () => openDrawer());

  document.addEventListener('focusin', (event) => {
    if (!paletteOpen) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target && (target.closest('#' + PALETTE_ID) || target.closest('.rgf-toolbar-search'))) return;
    closePalette();
  }, true);

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (paletteOpen && target
      && !target.closest('#' + PALETTE_ID)
      && !target.closest('.rgf-toolbar-search')) {
      closePalette();
    }
    if (overflowOpen && target
      && !target.closest('#' + OVERFLOW_ID)
      && !target.closest('[data-rgf-toolbar-overflow-trigger]')) {
      closeOverflow();
    }
  }, true);

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (paletteOpen) {
      event.preventDefault();
      event.stopPropagation();
      if (paletteQuery) clearPaletteQuery();
      else closePalette({ blur: true });
      return;
    }
    if (overflowOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeOverflow();
      return;
    }
    if (drawerOpen) {
      event.preventDefault();
      event.stopPropagation();
      closeDrawer();
    }
  }, true);

  window.addEventListener('scroll', () => {
    if (paletteOpen) positionPalette();
    if (overflowOpen) positionOverflow();
  }, true);
  window.addEventListener('resize', () => {
    if (paletteOpen) positionPalette();
    if (overflowOpen) positionOverflow();
  });

  FilterRuntime.subscribe(renderView);
})();
