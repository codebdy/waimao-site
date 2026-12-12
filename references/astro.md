# Astro + Tailwind

## 模式

新建站默认 static；SSR 不是接 CMS 的前提。尊重现有项目版本，不为应用本 skill 自动升级框架。

| 模式 | 内容读取 | 页面更新 | 托管 |
| --- | --- | --- | --- |
| static + 本地内容 | 构建期 | 代码变更后重建 | Vercel / Cloudflare Pages |
| static + RXCMS / WordPress API | 构建期读取全部公开已发布内容 | 已接入的 CMS webhook 或手动重建 | Vercel / Cloudflare Pages |
| server + RXCMS / WordPress API | 请求期或缓存读取 | 由缓存失效策略决定 | Vercel / Cloudflare Workers |

模板配置入口是 `site.config.mjs`，适配器选择封装在 `config/deployment.mjs`；`astro.config.mjs` 只组装框架配置。平台切换见 [deployment](deployment.md)。

## 从 starter 开始

将 `assets/astro-starter/` 中源码复制到新项目目录；排除 node_modules、dist、.astro、.wrangler、.vercel 和本地环境文件。点开头的 `.gitignore` 和 `.env.example` 必须一起复制，复制后确认它们在项目根目录。已有站点按需借鉴文件，不覆盖。

项目根目录已有 `.gitignore`（例如 GitHub 新建仓库时选的 Node 模板）时，不整份替换，把 starter `.gitignore` 里缺的条目合并进去，尤其是 `.astro/`、`.vercel/`、`.wrangler/` 和 `.env.*` / `!.env.example`。starter 的 `tests/gitignore.test.mjs` 会检查这些条目，已有项目缺这条测试时一并补上。

## 已有项目对齐 starter 基础配置

不是从 starter 生成的项目（手工搭建、旧版本 skill、其他模板）常缺下面这些，第一次修改时一次补齐，不等上线出错再修。每项都有 starter 测试守护，补配置时把对应测试一起复制过去：

| 项目 | 正确做法 | 不补的后果 | 守护测试 |
| --- | --- | --- | --- |
| 部署适配器 | `astro.config.mjs` 只展开 `...await deploymentConfig(settings)`，`site.config.mjs` 写 `output` 和实际平台的 `deployTarget`（vercel / cloudflare），安装对应 `@astrojs/*` 适配器 | 手写 `@astrojs/node` 等适配器时构建成功，但 Vercel / Cloudflare 全站 404 | `tests/deployment.test.mjs` |
| `.gitignore` | 用 starter 的文件，或把缺的条目合并进去 | `.vercel`、`.astro` 等构建产物被提交，提交列表出现几百个文件 | `tests/gitignore.test.mjs` |
| 服务端打包 | 复制 starter `astro.config.mjs` 的 `bundleServerDeps()` 插件：只在构建时设 `ssr.noExternal: ['sanitize-html', 'htmlparser2']` | 不设：本机 Node 能 `require()` ES 模块所以正常，Vercel 函数运行时报 `ERR_REQUIRE_ESM`，全站 500。直接写进 `vite.ssr` 让开发时也生效：本地预览报 `require is not defined` | `tests/deployment.test.mjs` |
| 询盘表单 | 按 [inquiry](inquiry.md)「表单字段」只用 name、email、mobile、company、message | 自加的字段后端不保存，或要拼进留言 | `tests/inquiry.test.mjs`（starter 表单）；自写的 server 路由按同一约定写测试 |

补齐后跑 `npm test`、`astro check` 和构建；server 模式再按 [verification](verification.md) 用关闭 require(esm) 的 Node 运行一次构建产物。


模板包含首页、产品列表与详情、文章列表/详情、联系页、隐私页、404、robots、sitemap，以及共用页面壳和 SEO 输出。默认本地演示产品；content.source=rxcms 时使用已提供的构建期产品/文章适配，wordpress 为标准文章实验接入。本地 static 站已支持多语言；RXCMS、WordPress 内容源及 server 的多语言需要单独接入，配置多种语言时会明确报错。可按 [inquiry](inquiry.md) 添加 static 独立询盘函数，按 [consent](consent.md) 配置同意框。模板不等于已连接客户 CMS 或经过真实表单/邮件验收的上线客户站。

本地产品在 `src/content/products/<语言>/<文件>.md`，文章在 `src/content/articles/<语言>/<文件>.md`；由 Astro 内容集合和 `src/data/catalog.ts` 按语言读取。`src/content.config.ts` 使用 glob loader 和 schema，frontmatter 缺必填字段或图片不存在时构建报出文件名，不发布不完整内容。正文通过 `astro:content` 的 `render()` 渲染，不能把本地 Markdown 当 CMS HTML 拼接。在 `site.config.mjs` 设置生产域名、企业名、描述、语言和已确认邮箱。整站收录开关只放在 `src/pages/robots.txt.ts`（`allowIndexing`，默认 false，输出 `Disallow: /`）；正式开放时删除演示内容并把它改成 true。页面壳、站点配置和 sitemap 都不再带整站开关。已有站点不套用这个模板开关。

产品必填 key、slug、title、description、specifications（可为空数组）；文章共用 key、slug、title、description，specifications 可省略，publishedAt 可选。日期没有就不填，写成带引号的 ISO 日期（如 `"2026-01-02"`）或带时区的时间，不带引号会被拒绝，不编造发布日期。文章另有可选的 updatedAt，写法同 publishedAt。images 是可选数组，每项用集合 `image()` 校验 src，并填写非空 alt；seoTitle、seoDescription 可选，填了 seoTitle 就原样作为 `<title>`（不再追加企业名），没填时用 title 加企业名。添加文章后自动生成详情、文章栏目和导航；没有文章时保留原有空列表 noindex 行为。默认仅有演示产品，文章集合为空，仍生成 7 页；空集合的 Astro 提示不代表构建失败。RXCMS / WordPress 不加载本地集合，继续使用原内容适配流程。

页面本地图片（产品、文章、Logo、插图、小图标）放 `src/assets/`，内容图片在 frontmatter 的 images 中用相对路径引用，详情页用 `astro:assets` 的 `<Image>` 输出。栅格图明确设置 WebP、宽高、widths/sizes，限制输出尺寸不超过源图。详情首图和列表首张产品图 eager + fetchpriority=high，其余 lazy。Logo 和小型 SVG 保留矢量，不为了格式统一栅格化；添加到页面时也使用 Astro 资产导入和图片组件。大型 SVG 插图/背景放 public 按路径引用；favicon.svg 和全站默认分享图（`site.config.mjs` 的 ogImage）留 public。单页分享图放 `src/assets/`，见下文“内容文件约定”。远程 CMS 图片保持原有处理，不搬到 assets，也不改变清理规则。详细图片约定见 [页面蓝图](page-blueprints.md)。

## 内容文件约定（本地内容）

手工维护和内容发布工具写入的本地内容都按这一份约定，两边写出的文件可以互换：

- 位置：`src/content/<products|articles>/<语言代码>/<文件>.md`，标准 Markdown（不用 MDX）。同一内容的各语言版本共用 `key`；slug 可以相同也可以各语言不同。
- 图片：放 `src/assets/` 下，正文用标准 Markdown 图片语法、相对本文件的路径（`![alt](../../../assets/articles/x.png)`），头部图片字段同样写相对路径。正文不写 HTML `<img>`（Astro 不处理）。
- 下载文件（PDF 等）：放 `public/files/`，链接写 `/files/<文件名>`（产品头部 attachments 的 url 同样写这个地址）。
- 产品相关推荐 relatedSlugs：写默认语言的 slug；译文页面按 key 找到对应产品在本语言的版本显示，没有本语言版本就不显示。
- 头部 images 里的图如果正文里也出现了（同一个源文件），详情页正文上方不再重复显示，但卡片和结构化数据照样用它。
- 正文里指向本站页面的链接：任何语言都写默认语言的路由（如 `/products/x/`）。非默认语言页面渲染时，目标页有本语言版本就自动换成本语言地址，没有就保留默认语言地址；`/files/…`、外链和锚点不动。
- 社媒分享：可选的 ogTitle、ogDescription、ogImage（`src/assets/` 下图片的相对路径）。ogImage 写 `null` 表示这一页不出分享图；不写这个字段时用全站默认分享图。分享图保持原格式输出，不转 WebP。
- canonical、hreflang、sitemap、结构化数据由模板按页面清单生成，内容文件里不写。

## 本地静态站多语言

`site.config.mjs` 的 `i18n: null` 兼容原 `language` 字段；显式配置 `i18n.defaultLocale` 和 `i18n.locales` 后优先使用它们。每个 locale 包含 URL `code`、`htmlLang`、显示 `name` 和可选 `dir`（默认 ltr）。Astro i18n 使用 `prefixDefaultLocale: false`：默认语言无前缀，其他语言为 `/<code>/`，不启用内容回退。

`src/i18n/ui.mjs` 提供完整英语和德语界面字典，包括固定页正文、询盘提示和 Cookie 同意框；新增语言必须补全字典，缺项会在构建时报出完整字段名。CookieConsent 使用自身的多语言 translations，同一域名下各语言共用根路径的同意 Cookie。

本地产品和文章用各语言目录中的独立 Markdown 文件表示译文，同一条内容沿用共享 `key`，各版本可填写不同 slug、标题、描述、正文及参数。每个集合内，同一语言的 key 和 slug 分别唯一，重复时构建报错并指出两个文件。集合 ID 使用文件路径，不使用 frontmatter slug，避免语言之间覆盖。没有译文文件就不生成该语言详情页。`catalog.ts` 的页面清单统一驱动非默认语言路由、sitemap、hreflang 和语言切换链接；有对应译文切到该页面，没有则切到目标语言首页。404 只生成默认语言版本。只启用一种语言时保留原来的无前缀路由，不输出 hreflang 或切换器。

## 路由与内容

- static 下每个动态详情、分类、分页及语言 URL 都要在构建期枚举。`getStaticPaths` 必须覆盖所有已发布条目，不能只取 CMS 第一页。
- starter 使用构建期内容快照，即便切到 server，其产品/文章详情仍预渲染。需要实时 CMS 时再调整详情页的 prerender、数据访问时机、环境读取与缓存，不让模板的 `getStaticPaths` 掩盖更新需求。
- 静态站主要内容取数失败应令构建失败，保留上次成功部署；不要把网络错误当成空产品列表发布。
- SSR 明确不存在才返回 404；临时上游错误返回适当 5xx 并避免缓存错误。重试有上限，非幂等表单提交不盲目重试。
- CMS 富文本使用合适解析器和 HTML 清理规则，不能直接信任外部 script 或事件属性。普通文本用框架转义。
- 静态搜索可在生成的公开内容索引上完成；不把 CMS 访问令牌交给浏览器。未实现搜索时不显示不可用入口。
- 静态询盘连接已确认的外部接口/表单服务；需要同域处理器时单独设计函数，说明这不再是完全无运行时的部署，不擅自改变全站渲染模式。

## 样式方案（写死，不另选）

- **样式统一用 Tailwind CSS v4**（`tailwindcss` + `@tailwindcss/vite`，在 `astro.config` 的 `vite.plugins` 注册），入口一个 `src/styles/global.css`：`@import "tailwindcss";` 加 `@theme` 写品牌色、字体、缓动等设计 token。组件里用工具类；确需写的少量自定义 CSS 放进 `@layer components`，不另起一套与 Tailwind 并行的原生 CSS 文件体系。
- **动效能用 AOS 的用 AOS，AOS 做不到的才用 GSAP**（见 [design](design.md) 的动效条目，两者可以并存，同一元素只由一个库驱动）；轮播用 Swiper；不自写 IntersectionObserver + keyframes 入场脚本。
- 版本：新建或改造时安装当时的最新稳定版，`--save-exact` 锁定确切版本并提交锁文件；之后升级单独做、单独验证。
- **按 Figma 等设计稿还原也一样**：用 Tailwind 的 flex/grid、间距和字号 token 还原外观，不把画板绝对坐标搬进页面（不整页 `position: absolute` 定位、不用 `100vw / 1920` 这类画板缩放单位驱动全站尺寸、不按 Figma JSON 逐节点渲染）。这样做出来的页面手机端要靠大量补丁覆盖，改一处牵动全局。设计稿的数值做成 `@theme` token；与画板像素差几像素可以接受，响应式和可维护优先。
- 接手已有站点发现不是这套（原生 CSS 大文件、画板坐标渲染、自写入场脚本、同一元素同时挂 AOS 和 GSAP，或 AOS 做不到的效果用 AOS 硬凑）时，告诉用户差异和改造代价；站点还没上线的，建议整体换成这套。

Tailwind 的基础样式重置会去掉浏览器默认样式，自写组件时注意补回：
- `<dialog>` 弹窗要写 `margin: auto`，否则弹窗贴在左上角，不在屏幕中间；
- 列表要写 `list-style`，否则没有圆点或编号；
- 自定义类名不要与 Tailwind 工具类重名（例如 `table-caption`），否则样式被覆盖。

## 页面过渡（ClientRouter）

新建站默认开启 Astro 页面过渡，否则站内每次点击都整页重载，页面会白闪。在共用布局的 `<head>` 里加 `import { ClientRouter } from 'astro:transitions'` 和 `<ClientRouter />`。开启后站内点击只替换 `<body>`，模块脚本不再重跑，所以脚本必须从一开始就按下面的规则写；规则都做到时，开启过渡只是这两行。给已有站点补开时，先加这两行再逐个改脚本，改到一半的脚本不留在用户正在预览的目录里。

- **初始化挂在页面切换事件上**：所有脚本的初始化写成函数，挂在 `astro:page-load`（首屏也会触发）。不在模块顶层直接查 DOM 绑定事件。
- **全局监听只装一次**：`document`、`window`、`matchMedia` 上的监听只注册一次；每页需要的全局监听用同一个 AbortController 的 signal 注册，在 `astro:before-swap` 里 abort。元素上的监听随 `<body>` 一起被替换，不用清理。
- **动效必须捕捉页面切换事件**，否则切换页面后动效会不触发，或元素停在隐藏状态：
  - `astro:before-swap`：断开旧页面的 IntersectionObserver、计时器和 requestAnimationFrame。
  - `astro:after-swap`（新 `<body>` 已换入、尚未绘制）：把要从初始态开始的元素置回初始态。
  - `astro:page-load`：重新建观察器、计数动画、轮播和动效；用 AOS 时第一次 `init`，之后 `refreshHard`；GSAP 在 `astro:before-swap` 里对本页的 `gsap.context()` 调 `revert()`（连同 ScrollTrigger、SplitText 一起清掉），新页面再建。
- **离开页面前统一收尾**（`astro:before-swap`）：关闭打开的 `<dialog>`，清除滚动锁定类，收起菜单，暂停并卸载正在播放的 `<video>`（清掉 src），移除第三方小组件。
- **第三方小组件**（Turnstile、地图、嵌入播放器）在站内切换后不会自己渲染：在 `astro:page-load` 里检查容器，未渲染就显式 render，离开前 remove。
- **页面浏览统计**改在 `astro:page-load` 上报，按 `document.body` 去重，首屏交给统计工具自带的上报；与 GA4「根据浏览器历史记录事件统计页面变化」二选一。Cookie 同意组件按 [consent](consent.md) 另行适配。
- **不走客户端路由的入口**：结果由服务端生成的表单和链接（站内搜索、文件下载、同源原图链接）加 `data-astro-reload`。
- **页头页脚**用 `transition:name` 保持切换时稳定；只有页头在每一页完全相同时才用 `transition:persist`，用了就要在每次导航后更新当前导航高亮。用户开启「减少动态」时，用 CSS 关掉 `::view-transition-*` 的动画，页面内动效也一并关闭。

验收不能只看构建，按 [verification](verification.md) 的页面过渡项真实点击检查。

框架细节发生变动时核对 [Astro rendering](https://docs.astro.build/en/guides/on-demand-rendering/) 和 [Tailwind Astro guide](https://tailwindcss.com/docs/installation/framework-guides/astro)，不要把某个版本的配置当永久接口。
