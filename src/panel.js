// RefinedGithubFeeds - 原生筛选面板注入区块视图 adapter
// 维度描述来自 FilterModel，状态快照来自 FilterRuntime，原生标记来自 FeedSurface。
'use strict';

(() => {
  const BLOCK_CLASS = 'rgf-filter-block';
  const BLOCK_SELECTOR = '.' + BLOCK_CLASS;

  function summaryText(snapshot) {
    if (!snapshot.enabled) return '扩展已停用 · 全部条目显示';
    const base = snapshot.suspended
      ? `已临时撤销过滤 · 将隐藏 ${snapshot.hiddenCount} 条`
      : snapshot.hiddenCount > 0
        ? `本地已隐藏 ${snapshot.hiddenCount} 条动态`
        : '暂无隐藏动态';
    const unknownTotal = (snapshot.unrecognized || [])
      .reduce((sum, entry) => sum + entry.count, 0);
    return unknownTotal > 0 ? `${base} · 未识别 ${unknownTotal} 条` : base;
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
          console.error('[RefinedGithubFeeds] panel selection failed', error);
        });
    });
    return input;
  }

  function createRow(row) {
    const input = createInput(row);
    const iconPath = Taxonomy.OCTICON_PATHS[row.iconKey] || Taxonomy.OCTICON_PATHS.person;
    return FeedSurface.createNativeRow({
      name: row.name,
      iconKey: row.iconKey,
      iconPath,
      checked: row.checked,
      label: row.label,
      desc: row.desc,
      input,
    });
  }

  // 通用行同步：增量创建/删除/更新；新建与更新走同一条渲染路径。
  function syncRows(list, rows) {
    const desiredNames = new Set(rows.map((row) => row.name));
    const existing = new Map();
    for (const rowEl of [...list.children]) {
      const name = rowEl.dataset?.name;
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
        const input = rowEl.querySelector('input');
        if (input.checked !== row.checked) input.checked = row.checked;
        FeedSurface.updateRowSelection(rowEl, row.checked);
      }
      const current = list.children[index];
      if (current !== rowEl) list.insertBefore(rowEl, current || null);
    });
  }

  function createBlockStructure(snapshot) {
    const block = document.createElement('div');
    block.className = `${BLOCK_CLASS} tmp-px-3 mt-2`;

    const summary = document.createElement('p');
    summary.className = 'small color-fg-muted mt-1 rgf-panel-summary';
    summary.dataset.rgfSummary = 'true';
    summary.textContent = summaryText(snapshot);
    block.appendChild(summary);

    const hiddenSummary = document.createElement('p');
    hiddenSummary.className = 'small color-fg-muted mt-1 rgf-hidden-summary';
    hiddenSummary.dataset.rgfHiddenSummary = 'true';
    hiddenSummary.hidden = true;
    block.appendChild(hiddenSummary);

    const section = document.createElement('div');
    section.className = 'rgf-subfilters';
    block.appendChild(section);
    return block;
  }

  function syncPanel(block, snapshot) {
    const summary = block.querySelector('[data-rgf-summary]');
    if (summary) {
      const text = summaryText(snapshot);
      if (summary.textContent !== text) summary.textContent = text;
    }

    const hiddenSummary = block.querySelector('[data-rgf-hidden-summary]');
    if (hiddenSummary) {
      const conditions = snapshot.enabled ? FilterModel.hiddenConditions(snapshot.state) : [];
      if (conditions.length === 0) {
        hiddenSummary.hidden = true;
        hiddenSummary.textContent = '';
      } else {
        hiddenSummary.hidden = false;
        const text = `隐藏条件：${conditions.map((entry) => entry.label).join('、')}`;
        if (hiddenSummary.textContent !== text) hiddenSummary.textContent = text;
      }
    }

    const container = block.querySelector('.rgf-subfilters');
    if (!container) return;
    const groups = FilterModel.panelGroups(snapshot.state, snapshot);
    const signature = groups
      .map((group) => `${group.id}:${group.title}:${group.note || ''}`)
      .join('|');

    if (container.dataset.rgfGroupSignature !== signature) {
      container.textContent = '';
      container.dataset.rgfGroupSignature = signature;
      for (const group of groups) {
        const header = FeedSurface.createPanelHeader(group.title, group.note);
        const list = FeedSurface.createMenuList();
        list.dataset.rgfGroup = group.id;
        container.append(header, list);
      }
    }

    const lists = new Map(
      [...container.querySelectorAll('[data-rgf-group]')].map((list) => [list.dataset.rgfGroup, list]),
    );
    for (const group of groups) {
      const list = lists.get(group.id);
      if (list) syncRows(list, group.rows);
    }
  }

  function buildSeparator() {
    const separator = document.createElement('hr');
    separator.className = 'mb-0 tmp-mx-3';
    separator.dataset.rgfSep = 'true';
    return separator;
  }

  function sweepOrphans(host) {
    for (const orphan of document.querySelectorAll('.' + BLOCK_CLASS)) {
      if (!host.contains(orphan)) orphan.remove();
    }
    for (const orphan of document.querySelectorAll('hr[data-rgf-sep]')) {
      if (!host.contains(orphan)) orphan.remove();
    }
  }

  function renderPanel(snapshot) {
    const panel = FeedSurface.findPanel();
    if (!panel) return;
    const { host } = panel;
    sweepOrphans(host);

    let block = host.querySelector(':scope > ' + BLOCK_SELECTOR);
    if (!block) {
      for (const stale of host.querySelectorAll(':scope > hr[data-rgf-sep]')) stale.remove();
      host.appendChild(buildSeparator());
      block = createBlockStructure(snapshot);
      host.appendChild(block);
    }
    syncPanel(block, snapshot);
  }

  FilterRuntime.subscribe(renderPanel);
})();
