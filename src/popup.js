// RefinedGithubFeeds - popup 逻辑：总开关
'use strict';

const $ = (id) => document.getElementById(id);

async function init() {
  await Settings.read();
  $('enabled').checked = Settings.get().enabled;
}

$('enabled').addEventListener('change', async (event) => {
  await Settings.patch({ enabled: event.target.checked });
});

init();
