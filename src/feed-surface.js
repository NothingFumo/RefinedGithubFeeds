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

  items(feed) {
    return feed ? [...feed.querySelectorAll(FEED_ITEM_SELECTOR)] : [];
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
