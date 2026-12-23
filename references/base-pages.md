# 基础页面、页面必备区块与交付前自查

**硬性要求**：下面清单里前提成立的每一项都必须有；缺任何一项，网站不算完成，不得交付或部署。依据是用户 2026-12-18 的原话：「常规的隐私、404 等页面一定要全面，不全面的话要补。这个要写到 skill 里面，是硬性要求」「如果没有询盘表单的话，就不需要thanks页，不要太死板」「相关文章、相关产品，这些你都要写到 skill 里面，下次别再漏了」「现在还得我不断地一遍遍提醒才能完成一个网站，自己不会检查少哪些东西」。

清单对齐参考站 kingnod-v2 的基础页面。数据只维护一处：网站的 `config/base-pages.mjs`（starter 自带）。默认导出是基础页面类型，`blocks` 是页面必备区块，`manualChecks` 是交付前人工自查表。以后发现新的漏项，就在这份文件里加一条；本文件只说明规则，不另抄条目。

## 怎么检查

- **构建时**：`npm run build` 结束后会自动运行 `scripts/check-base-pages.mjs`，逐项检查：
  - 页面类型前提成立却没生成，或者 noindex、站点地图归属不对：构建失败（FAIL）。
  - 前提不成立的项：打印 SKIP，并写明原因。
  - 页面模板里没有渲染某个必备区块的组件：FAIL。
  - 区块实现了，但所有同类页面上它都为空：打印醒目的 WARN，附原因和处理办法，构建不失败。
  - 最后打印人工自查表。
- **部署后**：`npm run check:live -- <正式网址> …` 会做线上探测：
  - `http://正式域名/` 必须 301 或 308 到 `https://`，否则 FAIL（修法：Cloudflare 域名 → SSL/TLS → 边缘证书 → 始终使用 HTTPS，见 [deployment](deployment.md)「正式域名与跳转」）；正式域名带 www 时，不带 www 的域名没落到正式域名报 WARN。
  - 每类页面各探一个地址，查状态码和 noindex。
  - 用浏览器导航请求头（`Sec-Fetch-Mode: navigate`）发请求。
  - 区块检查同上，读线上站点地图里的详情页，每类最多 30 页。
- **前提怎么判断**：从网站现有配置读出来，不另设开关：
  - `site.config.mjs` 的 `inquiry.provider` 和 `search.provider`；
  - 有没有按需渲染的路由（`output: 'server'`，或者有页面写了 `prerender = false`）；
  - `config/removed.mjs` 是否非空；
  - `src/pages` 下有没有 products / posts 栏目。

## 基础页面类型

| 页面 | 地址 | 状态码 | noindex | 站点地图 | 前提 | starter 文件 |
| --- | --- | --- | --- | --- | --- | --- |
| 首页 | `/` | 200 | 否 | 在 | 无条件必须 | `src/pages/index.astro` |
| 关于 | `/about/` | 200 | 否 | 在 | 无条件必须 | `src/pages/about.astro`（占位说明，内容须用客户确认的资料替换） |
| 联系 | `/contact/` | 200 | 否 | 在 | 无条件必须 | `src/pages/contact.astro` |
| 隐私政策 | `/privacy-policy/` | 200 | 否 | 在 | 无条件必须 | `src/pages/privacy-policy.astro` |
| 使用条款 | `/terms/` | 200 | 否 | 在 | 无条件必须 | `src/pages/terms.astro`（占位说明，条款正文由运营方提供） |
| 404 | 任意不存在的地址 | 404 | 是 | 不在 | 无条件必须 | `src/pages/404.astro` |
| 500 | 按需路由出错时 | 500 | 是 | 不在 | 随功能必须：有按需渲染的路由 | `src/pages/500.astro` |
| 已删内容 | `config/removed.mjs` 里的地址 | 410（正文用 `/removed/` 页） | 是（响应头 `X-Robots-Tag: noindex`） | 不在 | 随功能必须：已经正式发布过，并且有永久下线的内容 | `src/pages/removed.astro`；平台规则由 `npm run configure:inquiry` 生成（Cloudflare 每个地址一个 Pages Function，Vercel 用 `middleware.js`） |
| 询盘成功页 | `/thanks/`（各语言） | 200 | 是 | 不在，也不进导航 | 随功能必须：有站内询盘表单 | `src/pages/thanks/[...rest].astro` |
| 站内搜索 | `/search/` | 200 | 是 | 不在 | 随功能必须：开了站内搜索 | `src/pages/search/` |
| robots.txt、sitemap.xml | 固定 | 200 | — | — | 无条件必须 | `src/pages/robots.txt.ts`、`sitemap.xml.ts` |
| 网站图标 | `/favicon.ico` | 200 | — | — | 无条件必须 | `public/favicon.ico`、`public/favicon.svg`（占位，上线前换成客户自己的图标） |
| 产品列表与产品分类 | `/products/`、`/products/categories/<slug>/` | 200 | 按数据 | 可收录的在 | 随功能必须：有产品栏目 | `src/pages/products/` |
| 文章列表、文章分类、标签、作者 | `/posts/`、`/posts/categories/<slug>/`、`/posts/tags/<名>/`（标签一律 noindex、不进站点地图）、`/authors/<id>/` | 200 | 按数据 | 可收录的在 | 随功能必须：有文章栏目 | `src/pages/posts/`、`src/pages/authors/` |

所有页面都要满足：可收录的页面在站点地图里，noindex 的页面不在，两者恰好对上。归档页只在有数据时生成，没有数据就没有这一页，这不算缺项。已有的隐私政策和条款页只检查完整性、检查站内有链接能到达，不改已定稿的文案。

## 页面必备区块

| 区块 | 页面 | 前提 | 取数规则 | 为空时 |
| --- | --- | --- | --- | --- |
| 大纲 | 文章页 | 有文章 | 正文的 h2、h3 | 不渲染 |
| 分享 | 文章页、产品页 | 有文章 / 有产品 | 五个平台，同 kingnod-v2 | 不依赖数据，应当每页都有 |
| 相关产品 | 文章页、产品页 | 有文章 / 有产品 | [page-blueprints](page-blueprints.md)「相关产品与相关文章」，starter `src/lib/related.mjs` | 不渲染 |
| 相关文章 | 文章页、产品页 | 有文章 / 有产品 | 同上 | 不渲染 |
| 上一篇 / 下一篇 | 文章页 | 有文章 | 同分类列表（没有分类用全部文章）按列表顺序取前后一篇，同 kingnod-v2 EntryNeighbors；starter `entryNeighbors()` | 不渲染 |

区块为空分两种情况，要分开处理：
- **没做**：模板里没有这个组件。构建失败，必须补上。
- **数据挑不出来**：所有同类页面上这个区块都为空。构建报 WARN，交付说明里必须把原因和处理办法告诉用户。例如「3 篇文章分属 3 个分类、都没有标签，所以相关文章不显示；到后台给相关文章打上共同标签或归到同一分类」。不能只说「已实现」。

## 交付前完整性自查（硬性步骤）

页头大菜单、产品卡、产品信息分节、文章卡作者与标签、页脚第一栏的做法见 [page-blueprints](page-blueprints.md)「全站结构与导航」「产品分类页」「产品详情页」；人工自查表里各有一条（`product-card`、`product-sections`、`products-menu`、`post-author-tags`、`footer-identity`）。

网站生成完、向用户交付或部署之前，必须按顺序做完下面四步：

1. `npm run build` 通过。基础页面和必备区块没有 FAIL，WARN 已记下原因。
2. 逐条回答构建结束时打印的人工自查表（`config/base-pages.mjs` 的 `manualChecks`）。每条都是可判定的是/否问题，覆盖：
   - 表单的每个状态；
   - 三种宽度下的布局；
   - 空数据时的表现；
   - 按需功能在平台本地运行时里实测；
   - 站内死链；
   - 分享与相关区块有没有内容；
   - 缺哪些客户素材。
3. 有参考站时：
   - 动手做某一部分之前，先把参考站对应部分完整看一遍，代码和线上页面都要看；
   - 交付前做一次全站差异盘点（逐条列出「参考站 → 本站 → 应对齐 / 不需要对齐及原因」）；
   - 应对齐的项清零，做不了的写明原因。
4. 自查结果写进交付说明，分三栏：
   - 通过的；
   - 没做的及原因；
   - 需要用户提供素材或做决定的。

不允许把问题留到用户发现后再补。
