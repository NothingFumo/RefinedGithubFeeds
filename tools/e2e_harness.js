// RefinedGithubFeeds - 端到端测试 harness（深层 module）
// 对外只有 setup / run 两个入口；DOM 夹具、chrome 存储桩、等待与结果报告都在实现内。
'use strict';

const E2EHarness = (() => {
  let data = {};
  let logs = [];
  let frame = null;
  let consoleHooked = false;

  const iconNames = {
    MERGED_PULL_REQUEST: 'merged',
    PULL_REQUEST: 'repo',
    ISSUE: 'repo',
    RELEASE: 'tag',
    STARRED_REPOSITORY: 'star',
    ADDED_TO_LIST: 'star',
    ANNOUNCEMENT: 'megaphone',
  };

  const clone = (value) => JSON.parse(JSON.stringify(value));

  function installChrome(initial) {
    data = clone(initial || { 'rgf.enabled': true });
    const listeners = [];
    window.chrome = {
      storage: {
        sync: {
          async get(keys) {
            const list = Array.isArray(keys) ? keys : [keys];
            const out = {};
            for (const key of list) if (key in data) out[key] = clone(data[key]);
            return out;
          },
          async set(obj) {
            const changes = {};
            for (const key of Object.keys(obj)) {
              changes[key] = { oldValue: data[key], newValue: clone(obj[key]) };
            }
            Object.assign(data, clone(obj));
            for (const listener of [...listeners]) {
              try { listener(changes, 'sync'); } catch (error) { console.error('[stub listener]', error); }
            }
          },
          async remove(keys) {
            const changes = {};
            for (const key of (Array.isArray(keys) ? keys : [keys])) {
              changes[key] = { oldValue: data[key], newValue: undefined };
              delete data[key];
            }
            for (const listener of [...listeners]) {
              try { listener(changes, 'sync'); } catch (error) { console.error('[stub listener]', error); }
            }
          },
        },
        onChanged: {
          addListener(fn) { listeners.push(fn); },
        },
      },
    };
  }

  function installConsoleCapture() {
    if (consoleHooked) return;
    consoleHooked = true;
    const origInfo = console.info;
    console.info = (...args) => {
      logs.push(args.map((arg) => String(arg)).join(' '));
      return origInfo.apply(console, args);
    };
  }

  function makeCard(cfg) {
    const article = document.createElement('article');
    article.id = cfg.id;
    article.className = 'js-feed-item-component js-feed-item-view js-feed-item-next-component d-flex flex-column width-full';
    if (cfg.hydro) {
      const card = { card_type: cfg.hydro };
      if (cfg.relationship) card.resource_relationship = cfg.relationship;
      if (typeof cfg.sub === 'number') card.card_sub_position = cfg.sub;
      article.setAttribute('data-hydro-view', JSON.stringify({ payload: { feed_card: card } }));
    }

    const actor = cfg.actor || 'alice';
    const actorType = cfg.actorType || 'user';
    const repo = cfg.noRepo ? null : (cfg.repo || 'alice/web-toolkit');
    const icon = cfg.icon || iconNames[cfg.hydro];
    const targetLink = cfg.target
      ? ` <a data-hovercard-type="user" href="/${cfg.target}">@${cfg.target}</a>`
      : '';
    const headingText = cfg.heading || `<a data-hovercard-type="${actorType}" href="/${actor}">${actor}</a> ${cfg.verb || ''}${targetLink}`;
    const listLink = cfg.list ? ` <a href="/stars/${actor}/lists/ai">their list</a>` : '';
    const repoHtml = repo
      ? `<span class="overflow-auto"><span class="Truncate"><span class="Truncate-text"><a data-hovercard-type="repository" href="/${repo}" class="Link--primary Link text-bold">${repo}</a></span></span></span>`
      : '';

    article.innerHTML = `
      <div class="feed-item-content d-flex flex-column border">
        <div class="tmp-px-3">
          <header class="mt-1 mb-2 width-full d-flex flex-justify-between">
            <div class="mr-2">
              <div class="position-relative">
                ${cfg.avatar === false ? '' : `<a data-hovercard-type="${actorType}" href="/${actor}" class="Link d-block"><img src="" alt="@${actor} profile" class="feed-item-user-avatar avatar circle"></a>`}
                ${cfg.publicIcon ? '<img src="./feed-public.svg" alt="feed-public" class="circle feed-item-heading-icon feed-next position-absolute">' : ''}
                ${icon ? `<svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16" class="octicon octicon-feed-${icon} circle feed-item-heading-icon feed-next position-absolute"><path d="M0 0h16v16H0z"></path></svg>` : ''}
              </div>
            </div>
            <div class="flex-1 ml-1 mb-1">
              <h3 class="h5 text-normal color-fg-muted d-flex flex-items-center">
                <span class="flex-1">
                  <span class="flex-shrink-0">${headingText}${cfg.text || ''}${listLink}</span>
                  ${repoHtml}
                </span>
              </h3>
            </div>
          </header>
          ${cfg.body ? `<div class="markdown-body">${cfg.body}</div>` : ''}
        </div>
      </div>`;
    return article;
  }

  function mountFeedPage() {
    const feed = document.createElement('feed-container');
    feed.setAttribute('data-active-topic', 'for-you');
    feed.setAttribute('data-catalyst', '');
    document.getElementById('feed').appendChild(feed);

    const header = document.createElement('div');
    header.className = 'd-flex flex-items-center flex-justify-between pb-2';
    header.innerHTML = '<h2>Feed</h2>';

    const details = document.createElement('details');
    details.id = 'feed-filter-menu';
    details.className = 'js-feed-filter-menu';
    const summary = document.createElement('summary');
    summary.textContent = 'Filter';
    details.appendChild(summary);

    const detailsMenu = document.createElement('details-menu');
    detailsMenu.className = 'SelectMenu-modal';
    const filter = document.createElement('feed-filter');
    filter.setAttribute('data-target', 'feed-container.filter');
    filter.setAttribute('data-value', JSON.stringify({
      Announcements: true, Releases: true, Sponsors: true, Stars: true,
      Repositories: true, RepositoryActivity: true, Follows: true,
      Recommendations: true, StarredRelationships: true,
    }));

    const nativeHeader = document.createElement('div');
    nativeHeader.className = 'SelectMenu-header';
    nativeHeader.innerHTML = '<span class="SelectMenu-title">Filter</span>';
    filter.appendChild(nativeHeader);

    const host = document.createElement('div');
    host.className = 'pt-2 overflow-auto';
    host.appendChild(Object.assign(document.createElement('div'), {
      className: 'tmp-px-3 mt-2',
      innerHTML: '<h5>Events</h5><p class="small color-fg-muted mt-1">Activity you want to see on your feed</p>',
    }));

    const nativeList = document.createElement('div');
    nativeList.className = 'SelectMenu-list SelectMenu-list--borderless';
    nativeList.setAttribute('role', 'menu');

    const nativeGroups = [
      ['Announcements', 'Special discussion posts from repositories', 'megaphone'],
      ['Releases', 'Update posts from repositories', 'tag'],
      ['Sponsors', 'Relevant projects or people that are being sponsored', 'heart'],
      ['Stars', 'Repositories being starred by people', 'star'],
      ['Repositories', 'Repositories that are created or forked by people', 'repo'],
      ['RepositoryActivity', 'Issues and pull requests from repositories', 'repo'],
      ['Follows', 'Who people are following', 'personAdd'],
      ['Recommendations', 'Repositories and people you may like', 'markGithub'],
      ['StarredRelationships', 'Include events from starred repositories', 'repo'],
    ];

    for (const [name, desc, icon] of nativeGroups) {
      const row = document.createElement('label');
      row.className = 'd-flex pl-0 my-2 tmp-px-3 flex-column flex-items-start text-normal SelectMenu-item js-navigation-item';
      row.dataset.selected = 'true';
      row.dataset.name = name;
      row.innerHTML = `
        <div class="d-flex flex-items-center">
          <input type="checkbox" data-targets="feed-filter.inputs" name="${name}" checked />
          <svg aria-hidden="true" height="16" viewBox="0 0 16 16" width="16" class="octicon octicon-${icon} feed-filter-item-icon color-fg-muted mx-2 tmp-mx-2"><path d="M0 0h16v16H0z"></path></svg>
          <h5 class="d-flex flex-items-center">${name}</h5>
        </div>
        <div class="d-flex flex-column"><span class="small color-fg-muted mt-1" style="margin-left:21px">${desc}</span></div>`;
      nativeList.appendChild(row);
    }
    host.appendChild(nativeList);
    filter.appendChild(host);

    const actions = document.createElement('div');
    actions.className = 'p-2 d-flex flex-justify-end';
    actions.innerHTML = `
      <button data-action="click:feed-filter#resetFilterToDefault" type="button">Reset to default</button>
      <button data-action="click:feed-filter#handleApply" data-toggle-for="feed-filter-menu" data-target="feed-filter.applyButton" type="button">Save</button>`;
    filter.appendChild(actions);
    detailsMenu.appendChild(filter);
    details.appendChild(detailsMenu);
    header.appendChild(details);
    feed.appendChild(header);

    const content = document.createElement('div');
    content.setAttribute('data-target', 'feed-container.content');
    const feedFrame = document.createElement('turbo-frame');
    feedFrame.id = 'conduit-feed-frame';
    feedFrame.className = 'js-for-you-feed-items';
    content.appendChild(feedFrame);
    feed.appendChild(content);
    frame = feedFrame;

    const cards = [
      { id: 'item-merged', hydro: 'MERGED_PULL_REQUEST', actor: 'alice', repo: 'alice/web-toolkit', verb: 'merged a pull request in' },
      { id: 'item-pr', hydro: 'PULL_REQUEST', actor: 'alice', repo: 'alice/web-toolkit', verb: 'opened a pull request in' },
      { id: 'item-issue', hydro: 'ISSUE', actor: 'alice', repo: 'alice/web-toolkit', verb: 'opened an issue in' },
      { id: 'item-release', hydro: 'RELEASE', actor: 'acme-org', actorType: 'organization', repo: 'acme-org/lib', heading: 'acme-org released', body: 'Released by <a data-hovercard-type="user" href="/release-bot">@release-bot</a> with love.' },
      { id: 'item-release-body', hydro: 'RELEASE', sub: 1, actor: 'acme-org', actorType: 'organization', repo: 'acme-org/lib', avatar: false, heading: 'v1.2.0', body: 'Thanks <a data-hovercard-type="user" href="/release-bot">@release-bot</a>.' },
      { id: 'item-starred', hydro: 'STARRED_REPOSITORY', actor: 'bob', repo: 'other/tool', verb: 'starred' },
      { id: 'item-listed', hydro: 'ADDED_TO_LIST', actor: 'alice', repo: 'other/toolbox', verb: 'added a repository to', list: true },
      { id: 'item-follow-dg', actor: 'carol', noRepo: true, verb: 'followed', icon: 'person', target: 'dave' },
      { id: 'item-follow-me', actor: 'dave', noRepo: true, verb: 'followed', icon: 'person', target: 'alice' },
      { id: 'item-follow-self', actor: 'alice', noRepo: true, verb: 'followed', icon: 'person', target: 'bob' },
      { id: 'item-follow-unknown', actor: 'carol', noRepo: true, verb: 'followed', icon: 'person' },
      { id: 'item-created-dg', actor: 'carol', repo: 'carol/new-repo', verb: 'created a repository', icon: 'repo' },
      { id: 'item-created-self', actor: 'alice', repo: 'alice/new-repo', verb: 'created a repository', icon: 'repo' },
      { id: 'item-public-dg', actor: 'carol', repo: 'carol/secret', verb: 'made this repository public', publicIcon: true },
      { id: 'item-added-dg', actor: 'alice', repo: 'other/toolbox', heading: '<a data-hovercard-type="user" href="/alice">alice</a> 添加了一个存储库', list: true, icon: 'star' },
      { id: 'item-announcement', hydro: 'ANNOUNCEMENT', actor: 'dave', repo: 'dave/announcements', verb: 'posted an announcement in' },
      { id: 'item-translated', actor: 'alice', repo: 'alice/web-toolkit', heading: '<a data-hovercard-type="user" href="/alice">alice</a> 主演 存储库' },
      { id: 'item-rec-foryou', hydro: 'REPOSITORY_RECOMMENDATION', relationship: 'STARRED', repo: 'suggest/alpha', heading: 'Recommended for you', avatar: false },
      { id: 'item-rec-followed', hydro: 'REPOSITORY_RECOMMENDATION', relationship: 'FOLLOWED', repo: 'popular/beta', heading: 'Popular among people you follow', avatar: false },
      { id: 'item-rec-fallback', repo: 'popular/gamma', heading: 'Popular projects among people you follow', avatar: false },
      { id: 'item-unknown', hydro: 'SPONSORED_REPOSITORY', actor: 'erin', repo: 'sponsor/project', verb: 'sponsored' },
      { id: 'item-grouped', hydro: 'STARRED_REPOSITORY', actor: 'bob', repo: 'other/group-one', verb: 'starred' },
    ];

    for (const card of cards) {
      const article = makeCard(card);
      if (card.id === 'item-grouped') {
        const child = makeCard({
          id: 'item-grouped-child', hydro: 'STARRED_REPOSITORY', actor: 'bob',
          repo: 'other/group-two', verb: 'starred',
        });
        article.querySelector('.feed-item-content').appendChild(child);
      }
      frame.appendChild(article);
    }
  }

  function setup(options) {
    installChrome(options?.initialSettings);
    installConsoleCapture();
    mountFeedPage();
  }

  function run(scenario) {
    const results = [];
    const t = {
      logs,
      check(name, actual, expected) {
        results.push({ name, ok: JSON.stringify(actual) === JSON.stringify(expected), actual, expected });
      },
      async waitFor(fn, ms = 3000) {
        const start = Date.now();
        for (;;) {
          let value;
          try { value = await fn(); } catch { value = null; }
          if (value) return value;
          if (Date.now() - start > ms) return null;
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      },
      appendCard(cfg) {
        const article = makeCard(cfg);
        frame.appendChild(article);
        return article;
      },
    };

    (async () => {
      let fatal = null;
      try {
        await scenario(t);
      } catch (error) {
        fatal = String(error && error.stack || error);
      }
      const pre = document.createElement('pre');
      pre.id = 'rgf-e2e-result';
      pre.textContent = JSON.stringify(
        fatal ? { pass: false, fatal } : { pass: results.every((result) => result.ok), results },
        null,
        1,
      );
      document.body.appendChild(pre);
    })();
  }

  return { setup, run };
})();
