// RefinedGithubFeeds - 条目解析、卡片分类与裁决
// 设计约束：DOM 只在 extractItem 内读取一次；裁决是纯函数，测试无需浏览器。
'use strict';

function normalizeText(value) {
  return (value || '').replace(/\s+/g, ' ').trim();
}

// 链接 -> 登录名：新版 /feed 的 href 多为绝对地址，需剥掉 origin 再取首段。
function loginFromHref(href) {
  if (!href) return null;
  const path = /^https?:\/\//i.test(href) ? href.replace(/^https?:\/\/[^/]+/i, '') : href;
  return path.split(/[?#]/)[0].split('/').find(Boolean) || null;
}

// 卡片分类的内部 seam：只接收信号，不碰 DOM。
// hydro 是主锚点；其余信号用于 hydro 缺失/损坏时的精确回退。
function classifyCard(signals) {
  const input = signals || {};
  if (input.hydroCardType) {
    return resolveEventKey(input.hydroCardType, input.hydroRelationship);
  }

  const text = normalizeText(input.text);
  const iconClasses = input.iconClasses || '';

  if (/\bPopular (?:projects |repositories )?among people you follow\b/i.test(text)) {
    return RECOMMENDATION_FOLLOWED;
  }
  if (/\bRecommended for you\b/.test(text)) return RECOMMENDATION_FOR_YOU;
  if (/\bTrending repositories\b/.test(text)) return 'TRENDING_REPOSITORY';
  if (/\bocticon-feed-megaphone\b/.test(iconClasses)) return 'ANNOUNCEMENT';
  // Star List 链接比文案更稳：翻译后的“添加了一个存储库”仍能识别。
  if (input.hasListLink) return 'ADDED_TO_LIST';
  if (/\badded a repository to\b/.test(text)) return 'ADDED_TO_LIST';

  if (/\bocticon-feed-person\b/.test(iconClasses)) return 'FOLLOW';
  if (/\bocticon-feed-repo\b/.test(iconClasses)) return 'CREATED_REPOSITORY';
  if (/\bocticon-feed-forked\b/.test(iconClasses)) return 'FORKED_REPOSITORY';
  if (/\bocticon-feed-merged\b/.test(iconClasses)) return 'MERGED_PULL_REQUEST';
  if (/\bocticon-feed-tag\b/.test(iconClasses)) return 'RELEASE';
  if (/\bocticon-feed-star\b/.test(iconClasses)) return 'STARRED_REPOSITORY';
  if (input.hasPublicIcon) return 'PRIVATE_TO_PUBLIC_REPOSITORY';

  if (/\breleased\b/.test(text)) return 'RELEASE';
  if (/\bforked\b/.test(text)) return 'FORKED_REPOSITORY';
  if (/\bstarred\b/.test(text)) return 'STARRED_REPOSITORY';
  if (/\bfollowed\b/.test(text)) return 'FOLLOW';
  if (/\bcreated a repository\b/.test(text)) return 'CREATED_REPOSITORY';
  if (/\bmade this repository public\b/.test(text)) return 'PRIVATE_TO_PUBLIC_REPOSITORY';
  if (/\bposted an announcement\b/.test(text)) return 'ANNOUNCEMENT';
  return null;
}

// 大小写不敏感地判断 value 是否在屏蔽列表中（登录名、仓库名均不区分大小写）。
function listHas(value, list) {
  if (!value || !Array.isArray(list) || list.length === 0) return false;
  const needle = String(value).toLowerCase();
  return list.some((entry) => String(entry).toLowerCase() === needle);
}

// 从一条原生 article 读取全部过滤信号；返回纯值对象，不泄漏 DOM 句柄。
function extractItem(el, me) {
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

  let hydroCardType = null;
  let resourceRelationship = null;
  let cardSubPosition = null;
  const hydroEl = el.matches('[data-hydro-view]') ? el : el.querySelector('[data-hydro-view]');
  if (hydroEl) {
    try {
      const payload = JSON.parse(hydroEl.getAttribute('data-hydro-view'));
      const card = payload?.payload?.feed_card;
      hydroCardType = card?.card_type || null;
      resourceRelationship = typeof card?.resource_relationship === 'string'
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

  const eventKey = classifyCard({
    hydroCardType,
    hydroRelationship: resourceRelationship,
    text,
    iconClasses,
    hasPublicIcon,
    hasListLink,
  });

  const meLogin = me ? String(me).toLowerCase() : null;
  const actorRole = actor
    ? (meLogin && actor.toLowerCase() === meLogin
      ? 'self'
      : (actorEl && actorEl.getAttribute('data-hovercard-type') === 'organization' ? 'org' : 'user'))
    : null;
  const inMyRepos = meLogin
    ? !!(repo && repo.toLowerCase().startsWith(meLogin + '/'))
    : null;

  return {
    actor,
    actorRole,
    repo,
    eventKey,
    resourceRelationship,
    cardSubPosition,
    text,
    inMyRepos,
  };
}

// 纯裁决：状态 -> 是否排除。suspended / enabled 由调用方处理。
function decide(item, state) {
  const settings = state || {};
  const cardTypes = settings.cardTypes || {};
  if (item.eventKey && cardTypes[item.eventKey] === false) return true;

  if (item.eventKey) {
    const section = typeof sectionForType === 'function' ? sectionForType(item.eventKey) : null;
    const sections = settings.sections || {};
    if (section && sections[section] === false) return true;
  }

  if (listHas(item.actor, settings.blockedActors)) return true;
  if (listHas(item.repo, settings.blockedRepos)) return true;

  const scope = settings.scope || {};
  const roleMode = scope.roleMode || 'all';
  if (roleMode !== 'all' && item.actorRole) {
    if (roleMode === 'self' && item.actorRole !== 'self') return true;
    if (roleMode === 'orgs' && item.actorRole !== 'org') return true;
    if (roleMode === 'users' && item.actorRole !== 'user') return true;
  }

  if (scope.onlyMyRepos && item.repo && item.inMyRepos === false) return true;
  return false;
}

// 当前登录用户名（GitHub 在页面 meta 中注入，任意语言界面可用）。
function currentUser() {
  return document.querySelector('meta[name="user-login"]')?.getAttribute('content') || null;
}
