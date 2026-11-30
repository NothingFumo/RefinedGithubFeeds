# 注入区块跟随原生 Save 并防御式降级

> Status: Superseded — 注入区块不再拦截原生 Save/Reset；原生 Filter 完全交给 GitHub。见 ADR-0004。

注入筛选面板的规则区块采用草稿模式：编辑先落草稿，点击原生 Save 按钮时统一提交到 storage.sync；Reset to default 同时丢弃草稿。由于面板内部 DOM 结构未经登录态证实，Save/Reset 按钮按可见文案防御式匹配——找不到 Save 时自动降级为即改即存并在控制台告警。

## Considered Options

- **即改即存**——实现最简，但与面板"一个按钮管全部"的原生交互直觉冲突，用户可能误以为未点 Save 就已生效或反之。
- **跟随原生 Save**（本方案）——交互一致；代价是需要捕获阶段挂钩原生按钮，且依赖文案匹配这一脆弱契约，故必须保留降级路径。

## Consequences

- 原生 Save 的网络请求语义（服务端偏好保存）与扩展规则的 storage.sync 提交互不干扰。
- GitHub 改版若更换 Save 文案，区块自动进入即改即存模式，功能不中断。
