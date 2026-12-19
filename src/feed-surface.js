// RefinedGithubFeeds - /feed 页面信号读取（FeedSurface）
// 深层页面 surface：只负责容器、条目列表、工具条宿主与 DOM→纯值信号。
'use strict';

const FeedSurface = (() => {
  const FEED_ITEM_SELECTOR = 'article.js-feed-item-component';
  const FEED_ROOT_SELECTORS = ['feed-container', '#conduit-feed-frame'];

  function normalizeText(value) {
    return (value || '').replace(/\s+/g, ' ').trim();
  }

  // 链接 -> 登录名：新版 /feed 的 href 多为绝对地址，需剥掉 origin 再取首段。
  function loginFromHref(href) {
    if (!href) return null;
    const path = /^https?:\/\//i.test(href) ? href.replace(/^https?:\/\/[^/]+/i, '') : href;
    return path.split(/[?#]/)[0].split('/').find(Boolean) || null;
  }

  function findFeed() {
    for (const selector of FEED_ROOT_SELECTORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  // 顶层条目：排除嵌套在另一条 article 里的分组卡子卡，由外层条目统一承载。
  function items(feed) {
    if (!feed) return [];
    return [...feed.querySelectorAll(FEED_ITEM_SELECTOR)]
      .filter((el) => !el.parentElement?.closest(FEED_ITEM_SELECTOR));
  }

  function toolbarHost(feed) {
    return feed && feed.parentElement ? feed.parentElement : document.querySelector('main');
  }

  function currentUser() {
    return document.querySelector('meta[name="user-login"]')?.getAttribute('content') || null;
  }

  // 读取一条原生 article 的全部原始信号；返回纯值对象，不泄漏 DOM 句柄。
  function readItem(el) {
    const q = (sel) => el.querySelector(sel);
    const repoLink = q('a[data-hovercard-type="repository"]');
    const repo = repoLink ? normalizeText(repoLink.textContent) || null : null;

    // 发起者优先取标题内的 hovercard，避免把 repo owner/协作者误当 actor。
    const heading = q('h3');
    const headingActor = heading
      ? heading.querySelector('a[data-hovercard-type="user"]')
        || heading.querySelector('a[data-hovercard-type="organization"]')
      : null;
    // 新版组织卡（如 Release）标题里没有 actor 链接，条目头像才是发起者，
    // 必须先于正文里的无关 user hovercard。
    const actorEl = headingActor
      || q('a:has(> img.feed-item-user-avatar)')
      || q('a[data-hovercard-type="user"]')
      || q('a[data-hovercard-type="organization"]');

    let actor = null;
    if (actorEl) {
      actor = loginFromHref(actorEl.getAttribute('href'))
        || normalizeText(actorEl.textContent).replace(/^@\s*/, '')
        || null;
    }
    const actorIsOrganization = !!actorEl
      && actorEl.getAttribute('data-hovercard-type') === 'organization';

    // 关注事件的目标用户：优先取标题内除发起者之外的用户/组织 hovercard，
    // 没有链接时再回退到标题中的 @login 文本；目标缺失由分类层归入兜底细类。
    let targetUser = null;
    if (heading) {
      const userLinks = [...heading.querySelectorAll('a[data-hovercard-type="user"], a[data-hovercard-type="organization"]')];
      for (const link of userLinks) {
        const login = loginFromHref(link.getAttribute('href'))
          || normalizeText(link.textContent).replace(/^@\s*/, '')
          || null;
        if (!login) continue;
        if (actor && login.toLowerCase() === actor.toLowerCase()) continue;
        targetUser = login;
        break;
      }
      if (!targetUser) {
        const mention = normalizeText(heading.textContent).match(/@([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/);
        if (mention && (!actor || mention[1].toLowerCase() !== actor.toLowerCase())) {
          targetUser = mention[1];
        }
      }
    }

    let hydroCardType = null;
    let hydroRelationship = null;
    let cardSubPosition = null;
    const hydroEl = el.matches('[data-hydro-view]') ? el : el.querySelector('[data-hydro-view]');
    if (hydroEl) {
      try {
        const payload = JSON.parse(hydroEl.getAttribute('data-hydro-view'));
        const card = payload?.payload?.feed_card;
        hydroCardType = card?.card_type || null;
        hydroRelationship = typeof card?.resource_relationship === 'string'
          ? card.resource_relationship
          : null;
        cardSubPosition = typeof card?.card_sub_position === 'number' ? card.card_sub_position : null;
      } catch { /* JSON 损坏时降级到次级信号 */ }
    }

    const icon = q('[class*="feed-item-heading-icon"]') || q('[class*="octicon-feed-"]');
    const iconClasses = icon ? icon.getAttribute('class') || '' : '';
    const hasPublicIcon = !!el.querySelector(
      'img.feed-item-heading-icon[src*="feed-public"], img.feed-item-heading-icon[alt="feed-public"]',
    );
    const hasListLink = !!el.querySelector('h3 a[href*="/lists/"]');
    const text = normalizeText(el.textContent);

    return {
      actor,
      actorIsOrganization,
      targetUser,
      repo,
      hydroCardType,
      hydroRelationship,
      cardSubPosition,
      iconClasses,
      hasPublicIcon,
      hasListLink,
      text,
    };
  }

  return {
    findFeed,
    items,
    toolbarHost,
    currentUser,
    readItem,
  };
})();
