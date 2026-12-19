// RefinedGithubFeeds - 纯分类与条目构造（Shared）
// DOM 读取在 FeedSurface；状态语义与裁决在 FilterModel；这里只做纯值转换。
'use strict';

const Shared = (() => {
  function normalizeText(value) {
    return (value || '').replace(/\s+/g, ' ').trim();
  }

  // 卡片分类的内部 seam：只接收信号，不碰 DOM。
  // hydro 是主锚点；其余信号用于 hydro 缺失/损坏时的精确回退。
  function classifyCard(signals) {
    const input = signals || {};
    if (input.hydroCardType) {
      return Taxonomy.resolveEventKey(input.hydroCardType, input.hydroRelationship);
    }

    const text = normalizeText(input.text);
    const iconClasses = input.iconClasses || '';

    if (/\bPopular (?:projects |repositories )?among people you follow\b/i.test(text)) {
      return 'REPOSITORY_RECOMMENDATION:FOLLOWED';
    }
    if (/\bRecommended for you\b/.test(text)) return 'REPOSITORY_RECOMMENDATION:FOR_YOU';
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

  // FeedSurface 返回纯值信号；这里计算 eventKey、角色与仓库归属，不访问 DOM。
  function buildItem(signals, me) {
    const input = signals || {};
    const actor = input.actor || null;
    const repo = input.repo || null;
    const targetUser = input.targetUser
      ? String(input.targetUser).trim().replace(/^@\s*/, '').trim() || null
      : null;
    const baseEventKey = classifyCard({
      hydroCardType: input.hydroCardType,
      hydroRelationship: input.hydroRelationship,
      text: input.text,
      iconClasses: input.iconClasses,
      hasPublicIcon: input.hasPublicIcon,
      hasListLink: input.hasListLink,
    });

    const meLogin = me ? String(me).toLowerCase() : null;
    const actorRole = actor
      ? (meLogin && actor.toLowerCase() === meLogin
        ? 'self'
        : (input.actorIsOrganization ? 'org' : 'user'))
      : null;
    const targetRole = targetUser && meLogin
      ? (targetUser.toLowerCase() === meLogin ? 'self' : 'other')
      : null;
    const inMyRepos = meLogin
      ? !!(repo && repo.toLowerCase().startsWith(meLogin + '/'))
      : null;
    const eventKey = Taxonomy.resolveTypeKey(baseEventKey, {
      actorRole,
      inMyRepos,
      targetRole,
    });

    return {
      actor,
      actorRole,
      targetUser,
      targetRole,
      repo,
      baseEventKey,
      eventKey,
      cardSubPosition: typeof input.cardSubPosition === 'number' ? input.cardSubPosition : null,
      inMyRepos,
    };
  }

  function decide(item, state) {
    return FilterModel.decide(item, state);
  }

  return { classifyCard, buildItem, decide };
})();
