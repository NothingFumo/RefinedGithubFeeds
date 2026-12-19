# RefinedGithubFeeds

浏览器扩展：增强 **https://github.com/feed** 动态流的原生 Filter 面板——注入多维度本地过滤与细粒度事件类型开关，贴近原生 UI。

原生 Filter 保持不动：9 个原生维度（8 个分组 + 1 个开关）仍由 GitHub 做服务端过滤；扩展只在本地做进一步隐藏。

## 功能

- **14 个事件类型开关**：Star / Fork / 关注 / 创建仓库 / PR 合并 / 新 PR / Issue / Release / 私有转公开 / 公告（Announcements）/ 加入 Star List / 推荐给你 / 你关注的人在看的 / 趋势榜。推荐类按 `resource_relationship` 拆成两个独立细类；其余已识别 `card_type` 为单键，按社交动态、仓库活动、发现内容三组展示
- **推荐细分与旧键兼容**：`FOLLOWED` 归「你关注的人在看的」，`STARRED`/`CONTRIBUTED`/缺失归「推荐给你」；旧 `cardTypes.REPOSITORY_RECOMMENDATION=false` 仅兼容读取为两个细分都关闭
- **事件大类**：社交动态 / 仓库活动 / 发现内容三个展示分组可整组隐藏，是独立过滤维度，不改写各类型开关，可与类型、角色范围叠加
- **角色范围**：单选切换全部角色 / 自己 / 组织 / 其他用户；另有「只看我仓库」独立开关
- **发起者与仓库屏蔽**：面板最多列出本页最新识别的 24 个发起者/仓库（列表内滚动），已屏蔽项始终保留，便于随时恢复；取消勾选即隐藏对应动态
- **右上角快捷按钮**：仅顶层条目悬停显示「隐藏/恢复此类动态」「隐藏/恢复 @发起者」「隐藏/恢复此仓库」，通过窗口级事件委托响应点击（兼容页面克隆/重建 DOM），与 Filter 面板共用同一份设置，双向实时同步（按钮文案、`aria-pressed`、面板复选框、面板摘要行立即对应）；子卡不单独挂按钮
- **顶层条目口径**：隐藏计数只按顶层条目统计，分组卡与子卡合计 1 条，发布预览体不额外计数；嵌套分组卡由顶层条目统一裁决
- **未识别诊断**：未识别 `card_type` 归入未识别事件类型（不参与类型开关），不提供类型快捷按钮、不默认隐藏；面板摘要行显示 `未识别 N 条`，控制台输出具体 `card_type` 清单（仅本地）
- **面板摘要**：实时显示本页本地隐藏计数与紧凑隐藏摘要（当前生效隐藏条件列表），并反映临时撤销状态与未识别诊断
- **原生分组完全不接管**：Announcements、Releases、Sponsors、Stars、Repositories、Repository activity、Follows、Recommendations、StarredRelationships 的复选框仍由 GitHub 控制；扩展不改写复选框、不拦截 Save/Reset，Reset to default 不改写扩展设置；Sponsors 与 StarredRelationships 仍为透传
- **完全仿原生面板**：开关行复用原生 `SelectMenu-item` 标记（图标 + 标题，筛选行带描述 + data-selected）
- **翻译安全**：优先 `data-hydro-view` 的 `card_type` 与结构化信号（标题角标、Star List 链接、头像 hovercard）；英文文案只作最后回退
- **角标**：显示本页本地隐藏计数，悬停/聚焦弹出隐藏摘要（全部当前生效的隐藏条件，按 Filter 面板顺序、带维度前缀、不显示每类条数）；点击临时撤销过滤（刷新恢复；临时撤销期间修改任意过滤条件也会立即恢复过滤并让修改生效）
- **快捷隐藏反馈**：点击右上角隐藏后，视口底部出现约 6 秒 toast，显示具体隐藏条件与本次新增隐藏条数，提供“撤销”（永久回滚本次条件，不改其他维度）与关闭；悬停/聚焦暂停计时，`Esc` 关闭；新的快捷隐藏会替换旧提示，过滤条件变更会使旧提示立即失效

## 安装（开发者模式）

1. 克隆本仓库
2. 打开 `chrome://extensions`（Edge 为 `edge://extensions`），开启「开发者模式」
3. 「加载已解压的扩展程序」，选择本仓库根目录

## 开发

零构建步骤，源码即产物。

```bash
# 图标再生成（需 Python 3）
python tools/make_icons.py

# 裁决引擎单元测试（Node >= 18）
node tools/test_engine.js

# 端到端夹具：无头浏览器直接加载，结果写入 #rgf-e2e-result
# 页面复刻、chrome 存储桩、等待与结果聚合由 tools/e2e_harness.js 提供
chrome --headless=new --disable-gpu --virtual-time-budget=20000 \
  --dump-dom "file:///<仓库根>/tools/e2e_newfeed_fixture.html" | grep -A 220 rgf-e2e-result
```

夹具覆盖新版 `/feed` 的 hydro 主锚点与 `resource_relationship` 推荐细分、组织头像回退、分组发布体继承、嵌套分组卡顶层裁决、无 hydro 的图标/链接回退、事件大类/发起者/仓库屏蔽、未识别诊断、快捷按钮与面板双向实时联动，以及原生 Save/Reset 不被接管的断言。
