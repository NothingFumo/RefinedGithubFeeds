# 只适配 /feed 新页面

扩展只支持 `https://github.com/feed` 新页面，不再维护 dashboard 旧结构。

## Context

新版 `/feed` 使用 `feed-container`、`turbo-frame#conduit-feed-frame`、`article.js-feed-item-component` 与 `data-hydro-view`。旧 dashboard 夹具和选择器只在历史测试中出现，继续维护会分散页面结构知识，并让 `/feed` 改版时的 seam 变模糊。

## Decision

- `manifest.json` 只匹配 `https://github.com/feed*`。
- `src/feed-surface.js` 只描述新版页面结构。
- 删除旧 dashboard 夹具与基于旧结构的 e2e 脚本；`/feed` 自断言夹具成为唯一端到端入口。

## Consequences

- dashboard 旧动态流不受支持。
- 页面结构变化集中在一个 module；新增页面需要新增 surface，而不是继续堆选择器（条目信号与原生面板标记由 ADR-0007 进一步收进 `FeedSurface`）。
- 测试夹具必须复刻新版 `/feed` 的容器、面板与卡片结构。
