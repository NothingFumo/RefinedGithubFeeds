// RefinedGithubFeeds - popup 逻辑：总开关、条件摘要、清空本地条件、打开 feed
'use strict';

const $ = (id) => document.getElementById(id);

function render(state) {
  const enabled = state.enabled;
  $('enabled').checked = enabled;

  const retained = FilterModel.activeConditions({ ...state, enabled: true });
  const title = $('status-title');
  if (!enabled) {
    title.textContent = retained.length > 0
      ? `本地过滤已停用 · 已保存 ${retained.length} 项条件`
      : '本地过滤已停用';
  } else if (retained.length > 0) {
    title.textContent = `当前生效 ${retained.length} 项条件`;
  } else {
    title.textContent = '暂无生效条件';
  }

  const list = $('conditions');
  list.textContent = '';
  list.hidden = retained.length === 0;
  $('empty').hidden = retained.length > 0;
  list.classList.toggle('is-disabled', !enabled);
  for (const condition of retained) {
    const item = document.createElement('li');
    const kind = document.createElement('span');
    kind.className = 'condition-kind' + (condition.kind === 'scope' ? ' scope' : '');
    kind.textContent = condition.directionLabel;
    const text = document.createElement('span');
    text.textContent = condition.label;
    item.append(kind, text);
    list.appendChild(item);
  }

  $('clear').disabled = retained.length === 0;
}

async function init() {
  await Settings.read();
  Settings.subscribe(render);
}

$('enabled').addEventListener('change', async (event) => {
  await Settings.patch({ enabled: event.target.checked });
});

$('clear').addEventListener('click', async () => {
  const next = FilterModel.clearConditions(Settings.get());
  await Settings.replace(next);
});

$('open-feed').addEventListener('click', () => {
  const url = 'https://github.com/feed';
  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, '_blank', 'noopener');
  }
});

init().catch((error) => {
  console.error('[RefinedGithubFeeds] popup init failed', error);
  $('status-title').textContent = '加载失败';
});
