// RefinedGithubFeeds - popup 逻辑：总开关、条件摘要、清空本地条件、打开 feed
'use strict';

const $ = (id) => document.getElementById(id);

function render(state) {
  const summary = FilterModel.summary(state);
  $('enabled').checked = summary.enabled;

  $('status-title').textContent = summary.popup.title;

  const conditions = summary.popup.conditions;
  const list = $('conditions');
  list.textContent = '';
  list.hidden = conditions.length === 0;
  $('empty').hidden = conditions.length > 0;
  list.classList.toggle('is-disabled', !summary.enabled);
  for (const condition of conditions) {
    const item = document.createElement('li');
    const kind = document.createElement('span');
    kind.className = 'condition-kind' + (condition.kind === 'scope' ? ' scope' : '');
    kind.textContent = condition.directionLabel;
    const text = document.createElement('span');
    text.textContent = condition.label;
    item.append(kind, text);
    list.appendChild(item);
  }

  $('clear').disabled = !summary.popup.canClear;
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
