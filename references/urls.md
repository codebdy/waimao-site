# 网址规则

建站、改网站代码、往后端发内容都按这一份网址规则办。规则与参考站 kingnod-v2 一致（依据文件：`src/pages/**`、`src/lib/site-paths.ts`、`src/ui/routing.ts` 的 `toHref` / `listPageHref`、`src/i18n/urls.ts`、`src/pages/sitemap.xml.ts`、`src/config/legacy-redirects.ts`、`astro.config.mjs`）。kingnod-v2 自己的业务页（kingchlor、profiles 等）不属于通用规则；它的 thanks（询盘成功页）和 removed（已删内容的 410 页）属于基础页面类型，按 [base-pages](base-pages.md) 的前提要求：有询盘表单才要 `/thanks/`，有已删内容才要 410。

starter 把规则集中写在 `assets/astro-starter/src/lib/paths.mjs`，测试在 `tests/paths.test.mjs`（路径函数）和 `tests/build-fixtures.mjs`（真实构建产物）。

## 规则表

非默认语言在整条路径前加 `/<语言>/`，下表只写默认语言。

| 内容类型 | 路径模式 | 示例 | 生成条件 |
| --- | --- | --- | --- |
| 首页 | `/` | `/`、`/de/` | 每种语言都生成 |
| 产品详情 | `/products/<slug>/` | `/products/sample-pump/` | 只为该语言自己的产品生成 |
| 产品总览 | `/products/`，第 n 页 `/products/page/<n>/` | `/products/page/2/` | 第 1 页总生成；n≥2 按条数 |
| 产品分类 | `/products/categories/<分类 slug>/`，第 n 页 `…/page/<n>/` | `/products/categories/pumps/page/2/` | 只为该语言自己的分类生成 |
| 文章详情 | `/posts/<slug>/` | `/posts/how-to-choose-a-pump/` | 只为该语言自己的文章生成 |
| 文章列表 | `/posts/`，第 n 页 `/posts/page/<n>/` | `/posts/page/2/` | 第 1 页总生成；n≥2 按条数 |
| 文章分类 | `/posts/categories/<分类 slug>/`，第 n 页 `…/page/<n>/` | `/posts/categories/news/` | 只为该语言自己的分类生成 |
| 文章标签 | `/posts/tags/<标签名>/`，第 n 页 `…/page/<n>/` | `/posts/tags/Pool%20care/` | 该语言有这个标签时生成；**noindex**，不进 sitemap |
| 站内搜索 | `/search/?q=<查询词>` | `/de/search/?q=pumpe` | 开启搜索时；noindex，不进 sitemap |
| 固定页 | `/about/`、`/contact/`、`/privacy-policy/`、`/terms/` | `/de/contact/` | 网站有这一页时用这个地址 |
| 404 | `/404.html` | — | 只生成默认语言一份，noindex |

- 文章一律在 `/posts/` 下，不用 `/articles/`、`/blog/`、`/news/` 做路径（栏目叫什么见下文「显示名与路径分开」）。
- starter 随包的固定页是 `/contact/`、`/privacy-policy/` 和（开启搜索时）`/search/`。需要关于我们、条款页时新建 `src/pages/about.astro`、`src/pages/terms.astro`，地址用 `paths.mjs` 的 `ABOUT_PATH`、`TERMS_PATH`，并在 `src/data/catalog.ts` 的页面清单里登记，才会进 sitemap、hreflang 和语言切换。
- starter 另有作者页 `/authors/<成员 ID>/`（RXCMS 有署名作者时，只在默认语言生成）。这是 starter 自己的页面类型；kingnod-v2 的对应页面是 `/profiles/<id>/`，属于它的业务页，不作为通用规则。

## 尾斜杠、分页、多语言前缀

- **尾斜杠**：所有页面地址以 `/` 结尾，canonical、sitemap、站内链接、301 目标都一样。starter 在 `astro.config.mjs` 设 `trailingSlash: 'always'`，构建输出是目录形式（`dist/<路径>/index.html`，Astro 默认 `build.format: 'directory'`）。文件地址（`/sitemap.xml`、`/robots.txt`、`/files/x.pdf`）不加斜杠。kingnod-v2 没有设 `trailingSlash`，但 canonical、sitemap、`localizeHref` 都输出带斜杠的地址，并在 Vercel 边缘把缺斜杠的页面地址 301 到带斜杠的地址。
- **分页**：第 1 页就是列表根地址；第 n 页（n≥2）是 `<根地址>page/<n>/`。产品总览、产品分类、文章列表、文章分类、文章标签全部用这一种写法（`listPageHref()`）。不生成 `/page/1/`。第 n 页的标题和描述加「Page n」，自引用 canonical，上一页、下一页、页码都是普通 `<a href>`；同 kingnod-v2，页码最多显示 5 个位置（首页、末页、当前页必显示，其余折成「…」），在第一页和最后一页时上一页 / 下一页留在原位显示为禁用（starter `src/components/Pagination.astro`）。第 1 页按语言配对 hreflang；第 n 页各语言内容不同，不配对。每页条数是本地流程设置：`site.config.mjs` 的 `productsPerPage`（starter 默认 12）和 `postsPerPage`（starter 默认 9）；kingnod-v2 是产品 6、文章 9。
- **多语言前缀**：默认语言无前缀，其他语言整条路径前加 `/<语言代码>/`（`localePath()`），例如 `/de/products/categories/pumpen/page/2/`。语言代码就是 RXCMS 的 `urlFragment`（kingnod-v2 同）。详情、分类、标签只在该语言真的有这条内容时生成，不回落别的语言，缺译文就没有这个地址，也不进 sitemap 和 hreflang。语言代码不能和栏目或固定页同名（`products`、`posts`、`about`、`contact`、`privacy-policy`、`terms`、`search`、`authors`、`api`），`src/i18n/config.mjs` 会拒绝。

## slug 从哪里来

- 详情和分类地址的最后一段就是 slug，**原样使用**：RXCMS 站取后台内容的 slug，纯静态站取 Markdown frontmatter 的 `slug`。网站不改写、不转换 slug。
- slug 只用小写字母、数字和连字符（本地内容构建时校验小写；RXCMS 发布脚本同样要求，见 [rxcms-publish](rxcms-publish.md)「输入格式」）。
- **RXCMS 后台的 slug 就是网址**：发内容时 slug 一定，网址就定了（文章 `/posts/<slug>/`，产品 `/products/<slug>/`，分类 `/…/categories/<slug>/`）。RXCMS 的各语言版本必须用同一个 slug，网站靠相同 slug 把译文配对、输出 hreflang。本地 Markdown 按共享 `key` 配对，各语言 slug 可以不同。
- 标签没有 slug，地址用标签在该语言的名称，按 URL 规则编码，大小写保留（`Pool care` → `/posts/tags/Pool%20care/`）。名称里有 `/ \ ? # %` 的标签不生成归档页，文章上照常显示但不加链接（kingnod-v2 只排除 `/`；starter 多排除几个字符，因为它们不能做 Windows 文件名或会被 Astro 当作编码）。
- 分类和标签都用独立页面表示，不用 `/products/?category=x`、`/posts/?tag=x` 这类查询参数当地址或导航链接。

## 显示名与路径分开

栏目在页面上叫什么，和它的路径无关。kingnod-v2 的文章栏目在导航、面包屑、标题里都显示为 **Blog**（“… | Blog | Kingnod”），路径仍是 `/posts/`。

- 要把文章栏目显示为 Blog、News、Insights 等：改 `src/i18n/ui.mjs` 各语言的 `nav.articles` 和 `articles.title`（以及需要的话 `articles.all`、`articles.categories`），**不改路径、不改 `src/pages/posts/` 文件夹名**。
- 产品栏目同理：显示名改 `nav.products`、`products.title`，路径保持 `/products/`。
- 客户坚持要别的路径（例如必须 `/blog/`）时，先说明这会偏离通用规则、发布到 RXCMS 的内容和以后的维护都要跟着改，并把它记到网站的 `brief/requirements.md`；确认后再整体改 `paths.mjs` 的 `POST_BASE`、`src/pages/` 下的文件夹和测试，不只改一处。

## canonical、sitemap、内链：同一组路径函数

- starter 里所有地址都由 `src/lib/paths.mjs` 的路径函数生成，`src/data/catalog.ts` 把它们加上语言前缀后组成页面清单 `pageRoutes`。路由（`getStaticPaths`）、canonical、hreflang、语言切换、sitemap、面包屑和 BreadcrumbList、导航、分类菜单、分页链接、搜索结果链接，以及 `config/redirects.mjs` 目标地址的构建检查，都从这份清单取地址。
- 页面和组件里不手写路径字符串；要链接某页就调用对应函数（`productPath()`、`postPath()`、`postCategoryPath()`、`contactPath()` 等）。面包屑和文章标签只在目标页确实生成时才加链接（`productCategoryPath()`、`postCategoryPath()`、`postTagPath()` 找不到就返回空）。
- 内容正文（Markdown 或 RXCMS 正文）里链接本站页面时，任何语言都写默认语言的站内绝对路径并带尾斜杠，例如 `/products/sample-pump/`、`/posts/how-to-choose-a-pump/`、`/contact/`；不写完整域名、不写 `/articles/`、不带查询参数。本地 Markdown 在非默认语言页面会自动换成本语言版本的地址。
- 进 sitemap 的只有可收录页面。不进 sitemap、且输出 noindex 的有：标签归档、搜索页、404、后台标记 noindex 的内容和分类、`site.config.mjs` 的 `noindexCategories` 列出的分类，以及 starter 的两个取舍——该语言有这个分类但一条内容都没有的分类归档、一篇文章都没有的文章列表。怎么设见 [RXCMS 字段参考](rxcms-fields.md)「不收录怎么控制」。

## 改造现有站：核对与迁移

维护或改造不是按这套规则建的网站时：

1. **列出旧地址**：线上 sitemap、Search Console 的已编入索引页面和有展示的页面、旧代码的路由文件、CMS 里的 slug、广告和邮件等站外投放用过的落地页。
2. **逐条对照规则表**写出新地址。常见差异：文章在 `/articles/` 或 `/blog/` 下；分类用查询参数；分页写成 `/products/2/` 或 `?page=2`；没有尾斜杠；语言用子域名或 `?lang=`。
3. **判断要不要 301**：旧地址曾经对外公开（被收录、在 sitemap 里、有外链、Search Console 里有展示或点击、出现在广告、邮件、印刷品里），并且新地址和它不同，就为它登记 301，指向内容对应的新地址。从没公开过的地址（未上线的测试站、一直 noindex 或被 robots 屏蔽的页面）不需要 301。旧页面没有对应的新内容时不要随便跳到首页或列表页，让它返回 404（kingnod-v2 对确认删除的页面返回 410）。只差尾斜杠的地址不用登记：`config/redirects.mjs` 每条规则自动带上有无斜杠两种写法，平台对目录页通常也会补斜杠（各平台行为未逐一验证，上线后用 curl 抽查）。
4. **登记方式**：在网站的 `config/redirects.mjs` 写「旧路径 → 新路径」，键小写、无尾斜杠，值带尾斜杠，只跳一次、不串跳；非默认语言要分别登记带前缀的地址。运行 `npm run configure:redirects` 生成平台规则并提交。构建会检查每个目标都是本次生成的页面，指向不存在的页面会构建失败。登记成旧地址的路径，即使后台还有这条内容，也不再生成页面、不进 sitemap。
5. **限制**：`config/redirects.mjs` 不支持查询参数和通配符。旧站以查询参数收录的分类页（`/products/?category=x`）无法在这里一对一跳转，静态站会显示产品总览并以 `/products/` 为 canonical；确有需要时在平台规则里单独处理。旧文章栏目整体搬家（如 `/articles/*` → `/posts/*`）也要逐条登记。
6. 构建后核对 sitemap 和页面清单，上线后用 Search Console 观察旧地址的跳转与新地址的收录。

## 往 RXCMS 发内容时与网址相关的事

发布流程本身见 [rxcms-publish](rxcms-publish.md)。和网址有关的注意事项：

- **先定 slug**：slug 决定网址，发布前按上文「slug 从哪里来」确认，各语言版本同一个 slug（rxcms-publish「输入格式」）。已发布内容改 slug 就是改网址：要在 `config/redirects.mjs` 登记旧地址到新地址并重新构建，否则旧地址变 404。
- **分类决定分类页和面包屑**：文章、产品的 `category` 填本站本语言已有分类的 slug（rxcms-publish「输入格式」「门禁」）。该语言有这个分类时，网站生成 `/posts/categories/<slug>/` 或 `/products/categories/<slug>/`，详情页面包屑链到它。
- **标签生成标签页**：文章的本语言标签名会成为 `/posts/tags/<标签名>/`（noindex）。标签名不要含 `/ \ ? # %`，否则没有标签页。
- **正文内链**按上文写站内绝对路径、带尾斜杠，例如询盘卡片链接写 `/contact/`（文章正文里的 `/contact/` 在其他语言页面会换成该语言的联系页）。
- **后台 SEO 的 robots 填 noindex** 的内容和分类，网站照常生成页面，但 noindex、不进 sitemap 和 hreflang。取值写法与当前后台界面能否填写见 [RXCMS 字段参考](rxcms-fields.md)「不收录怎么控制」。
- 写入后台不等于网站已更新：static 站要重新构建部署（rxcms-publish「部署钩子」）。部署后打开对应网址核对页面存在、canonical 是这个地址、sitemap 里有它。

## kingnod-v2 对照与 starter 的取舍

| 项目 | kingnod-v2 | starter |
| --- | --- | --- |
| 路径模式（上面规则表） | 同 | 同 |
| 非默认语言列表页一条本语言内容都没有时 | 回落列出英文条目，canonical 指英文，不进 sitemap | 不回落，只列本语言条目 |
| 有分类但没有内容的分类页 | 生成第 1 页，默认语言照常收录 | 生成但 noindex，不进 sitemap |
| 文章列表一篇都没有 | 默认语言照常收录 | noindex，导航不显示文章栏目 |
| 标签归档的来源 | CMS 标签列表里该语言自己的标签 | 该语言文章上实际用到的标签（不会出现空标签页） |
| `/page/1/` 与旧分页写法 | 边缘 301 到规范地址 | 不生成；`/page/1/` 在 Cloudflare 后台加一条通配 301（见 [deployment](deployment.md)「正式域名与跳转」），旧站其他分页写法在 `config/redirects.mjs` 逐条登记 |
| 面包屑里的分类 | 只在分类页存在时加链接；没有分类页时仍显示分类名（不加链接） | 只在分类页存在时显示并加链接，否则不显示 |
| 已删除内容 | 410 + noindex 说明页 | 404 |
| 搜索 | `output: 'server'` 下 `prerender = false` 的页面 | static 下 noindex 外壳 + Cloudflare Pages Function（见 [astro](astro.md)「站内搜索」） |
| 作者页 | `/profiles/<id>/`（业务页） | `/authors/<id>/`，仅默认语言 |
| 每页条数 | 产品 6、文章 9 | 产品 12、文章 9（`site.config.mjs` 可改） |
