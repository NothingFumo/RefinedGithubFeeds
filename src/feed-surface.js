// RefinedGithubFeeds - /feed 页面结构
// 只适配新版 https://github.com/feed：容器、条目、筛选面板与注入宿主。
'use strict';

const FEED_ITEM_SELECTOR = 'article.js-feed-item-component';
const FEED_ROOT_SELECTORS = ['feed-container', '#conduit-feed-frame'];
const FEED_FILTER_SELECTOR = 'feed-filter[data-target="feed-container.filter"]';

const FeedSurface = {
  itemSelector: FEED_ITEM_SELECTOR,

  findFeed() {
    for (const selector of FEED_ROOT_SELECTORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  },

  // 顶层条目：排除嵌套在另一条 article 里的分组卡子卡，由外层条目统一承载。
  items(feed) {
    if (!feed) return [];
    return [...feed.querySelectorAll(FEED_ITEM_SELECTOR)]
      .filter((el) => !el.parentElement?.closest(FEED_ITEM_SELECTOR));
  },

  badgeHost(feed) {
    return feed && feed.parentElement ? feed.parentElement : document.querySelector('main');
  },

  findFilter() {
    return document.querySelector(FEED_FILTER_SELECTOR) || document.querySelector('feed-filter');
  },

  findHost(filter) {
    if (!filter) return null;
    return filter.querySelector('.pt-2.overflow-auto')
      || filter.querySelector('[class*="overflow-auto"]');
  },
};
