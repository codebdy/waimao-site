# Vercel / Cloudflare 网站部署

生成项目的 README 必须包含本项目可执行的发布步骤，不只给本文件链接。用户未指定平台时保持 static + 未指定平台，发布阶段默认推荐 Cloudflare（免费版允许商业用途）；Vercel 免费版仅限非商业用途，公司网站需付费版。上传或实际部署前沿用已有授权，缺少授权则让用户确认目标账号、项目及环境。

## 配置约定

starter 中 `site.config.mjs` 持久保存 `output`（static/server）和 `deployTarget`（null/vercel/cloudflare）。可用构建环境变量 `SITE_OUTPUT`、`DEPLOY_TARGET` 覆盖，两者独立。`config/deployment.mjs` 校验枚举并只在 server 模式加载选定适配器，避免静态站意外拉起适配器运行时。

配置文件中保存非敏感设置；不要提交 Token。环境变量比文件优先，切换平台时尤其检查旧平台残留覆盖。这两个变量必须在执行构建的进程中设置，不能只添加到 Worker 的运行时 bindings。

| output | 平台 | 适配器 | 交付产物 / 平台 |
| --- | --- | --- | --- |
| static | Vercel | 无 | dist，Vercel 静态托管 |
| static | Cloudflare | 无 | dist，Cloudflare Pages |
| server | Vercel | @astrojs/vercel | Vercel build output，保留框架默认输出设置 |
| server | Cloudflare | @astrojs/cloudflare | Cloudflare Workers，按锁定适配器生成配置部署 |

`astro.config.mjs` 只展开 `...await deploymentConfig(settings)`，不直接写 `output`、`adapter` 或适配器 import；不支持 `@astrojs/node` 自托管。starter 测试会检查这一点，已有项目缺这条测试时补上。

静态模式是纯文件托管，不需要为了切换平台添加服务端适配器。server 平台切换是构建时选择，不能把已生成的函数产物直接搬到另一平台。

上述 static 描述针对网页。需要实时询盘时，可以叠加独立 Vercel Function / Pages Function，仍保持 output=static。随包 inquiry.provider 与 content.source 独立，按 [询盘说明](inquiry.md) 配置并在推送前运行 `npm run configure:inquiry`；构建前检查防止平台选择与函数入口不一致。纯 static 默认不生成函数。

## 首次部署：两类变量分开配

平台上的变量分两类，分开配置、分开核对，配了一类不会自动同步到另一类：

| 类别 | 在哪里配 | 用途 | 漏配的表现 |
| --- | --- | --- | --- |
| 构建期变量 | Cloudflare Pages：Settings → Variables and Secrets（构建同样读这里）；Cloudflare Workers：Settings → Build → Variables and secrets；Vercel：Environment Variables | 构建时从 CMS 拉内容生成页面（`RXCMS_API_BASE`、`RXCMS_SITE_KEY`，WordPress 同理），以及 `SITE_OUTPUT`、`DEPLOY_TARGET` 覆盖 | 构建失败，或构建出来的页面没有 CMS 内容 |
| 运行时变量（Secret） | Cloudflare Pages：Settings → Variables and Secrets，Production（和要用的 Preview）；Cloudflare Workers：Worker → Settings → Variables and Secrets，类型选 Secret；Vercel：Environment Variables（同一处，勾上 Production） | 访问时才运行的站内搜索（`RXCMS_API_BASE`、`RXCMS_SITE_KEY`）与询盘接口（`RXCMS_API_BASE`、`RXCMS_FORM_KEY`、`TURNSTILE_SECRET_KEY`、`INQUIRY_ALLOWED_ORIGINS`，可选 `RXCMS_FORM_NAME`，见 [inquiry](inquiry.md)） | 构建成功、静态页正常，所以不容易发现；线上搜索返回 503，询盘接口返回 503 `inquiry_not_configured` |

Workers 的运行时变量配在 Worker 设置页最顶上的「运行时变量和密钥」（Variables and Secrets）一节，不是下面「构建」（Build）区块里、API 令牌旁边那块同名的「变量和机密」：配在后者只影响构建，运行时仍读不到（用户曾配错在这里）。Workers 上运行时变量要选 Secret：后台加的明文（Text）变量会在下一次 `wrangler deploy` 时被删掉（wrangler.jsonc 写了 `"keep_vars": true` 的除外，starter 示例已带）。部署后按 SKILL.md 发布步骤运行 `npm run check:live` 实测。

**上线前先在本地运行时实测**（Cloudflare Workers server）：

1. 运行 `npm run build`。
2. 运行时变量写进网站根目录的 `.dev.vars`（已被 git 忽略，用完删掉）。注意：构建时不能有 `.dev.vars`，否则会盖掉 `.env` 里的构建变量。
3. 用 `CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false npx wrangler dev` 启动。
4. 实测搜索、询盘（用本地假上游，不提交真实询盘）、已删地址（410）、出错路由（500）。普通请求和带 `Sec-Fetch-Mode: navigate` 的请求各测一遍。

`astro dev` 读的是 `.env`，不经过平台的静态资源层和运行时绑定，所以它测通了不能证明线上可用。

## 交付提醒：运行时变量

`npm run check:live` 有一项失败，或执行环境看不到平台后台、无法确认运行时变量时，交付说明里照下面的模板提醒用户（按站点实际删掉没有的功能、改成实际平台页面）：

> **还差一步：在 Cloudflare 后台配置运行时密钥，否则站内搜索和询盘表单不可用。**
> 网站页面已经发布，但「站内搜索」和「询盘表单」是有人访问时才运行的，它们读的是平台的运行时变量，和构建用的变量不是同一处。请打开 Cloudflare 后台 → Workers & Pages → 选中本网站 → Settings → Variables and Secrets，点 Add，类型选 **Secret**（不要选 Text：明文变量会在下次部署时被删掉），逐个添加：
> - `RXCMS_API_BASE`：RXCMS 接口地址，与网站文件夹 `.env` 里的同名项相同
> - `RXCMS_SITE_KEY`：RXCMS 站点密钥（content:read），同上取自 `.env`
> - （有询盘表单时）`RXCMS_FORM_KEY`、`TURNSTILE_SECRET_KEY`、`INQUIRY_ALLOWED_ORIGINS`：取值见网站 README 的「询盘」一节
>
> 保存后重新部署一次（或等下一次自动部署），再打开 `<正式网址>/search/?q=<产品词>` 看到结果即生效。**未配置则搜索与询盘不可用**（搜索页显示暂时不可用，询盘提交失败）。
> 配了仍是 503 时看返回的 reason（`npm run check:live` 会打印；搜索在响应头 `X-Search-Unavailable`，询盘在返回 JSON 的 `reason`）：`missing:<变量名>` 是运行时没读到这个变量（配错了地方、配在别的 Worker 上或保存后没部署）；`invalid:RXCMS_API_BASE:has_path`、`not_https`、`not_url`、`has_query` 是值的格式不对，接口地址写 `https://域名`（与 kingnod-v2 相同，首尾空白、结尾的 `/`、`/graphql`、`/rxcms` 会自动去掉，构建与运行时同一处处理；其他路径如 `/api/v1`、`http://`、两端引号、查询参数仍报错）；`upstream` 是 CMS 请求失败。reason 只含变量名和类别，不含变量值。

## Vercel

1. 用户授权后将网站源码推送至其 Git 仓库，在 Vercel 导入；Root Directory 选择网站根目录。
2. 使用 Astro framework preset，Install Command 为 `npm ci`，Build Command 为 `npm run build`。使用模板要求的兼容 Node 版本。
3. static 模式 Output Directory 为 `dist`；server 模式保留 Astro/Vercel 自动输出配置，不强行填 dist 来覆盖适配器产物。
4. 默认在 site.config.mjs 设置 deployTarget=vercel 和所选 output，不要求新手重复配置环境覆盖。已有 SITE_OUTPUT / DEPLOY_TARGET 时检查其优先级；添加 CMS 等必要的服务端凭据，分别配置 Preview / Production。
5. 先预览、验证，再绑定正式域名并更新 site URL。部署钩子可用于 static CMS 重建；不要公开钩子 URL。

## Cloudflare Pages：static

1. 在 Workers & Pages 创建 Pages 项目并连接网站 Git 仓库。Root Directory 选择网站根目录。
2. Build Command `npm run build`，输出目录 `dist`；文件配置 deployTarget=cloudflare、output=static。构建环境设置兼容 Node 版本和所需 CMS 构建密钥；模式/平台环境覆盖只在确有需要时设置。
3. 使用 Git 集成部署，或用户授权后上传构建好的 dist。不要上传源码目录代替构建产物。
4. 有真实 404.html，不配置全站 SPA 200 回退。需要重定向 / 响应头时生成 Pages 支持的配置，并核实路径和规则。
5. 站内搜索或询盘这类按需运行的函数在访问时才读凭据：在 Pages 项目 Settings → Variables and Secrets 里给 Production（和要用的 Preview）加 `RXCMS_API_BASE`、`RXCMS_SITE_KEY`（询盘另按 [inquiry](inquiry.md)），类型选 Secret。只配构建变量时构建照常成功、页面照常出来，线上搜索却一直 503。部署后按 [verification](verification.md)「线上搜索与询盘」实测。

## Cloudflare Workers：server

1. 设置 `output: 'server'`、`deployTarget: 'cloudflare'`，安装与当前 Astro 相容的 @astrojs/cloudflare 和 Wrangler 并提交锁文件。
2. 采用当前适配器的 Workers 部署方式。仅在此分支将 config/cloudflare-server/wrangler.jsonc.example 复制到网站根目录为 wrangler.jsonc，修改项目名；绑定、兼容标志和实际账户配置按项目添加。静态 Pages 不复制该示例。不要复制旧版 Pages 的 `_worker.js` 输出路径。示例里的 `assets.run_worker_first` 要列出全部按需渲染的路由（server 模式下没写 `prerender = true` 的页面，以及 `/api/*`），增删按需页面时同步，`npm test` 会核对：兼容日期 2025-04-01 起（兼容标志 `assets_navigation_prefers_asset_serving`，Cloudflare 官方文档 Compatibility flags），浏览器发出的导航请求（`Sec-Fetch-Mode: navigate`）由静态资源层直接应答，找不到文件就返回 404 页（无 JS 的表单 POST 返回 405），根本不进 Worker；普通 curl 不带这个请求头，照样进 Worker，所以测不出来。按需渲染的页面要用浏览器或带导航请求头的请求实测（`npm run check:live` 已带这一项）。
3. 构建读取文件中的 output=server、deployTarget=cloudflare；若使用 SITE_OUTPUT / DEPLOY_TARGET 覆盖，确保构建进程实际取得它们。用 `npm run build` 生成适配器产物；在 Workers Git 集成配置相同构建命令及 `npx wrangler deploy` 部署命令，或由已授权用户在构建后执行该部署命令。
4. 通过平台 secret / bindings 配置运行时凭据。构建期密钥与运行时密钥分开核对，不能假定配置一边就会同步另一边。Workers 的两处入口：Worker → Settings → Variables and Secrets 是运行时（按需渲染的搜索页、询盘接口读这里），Settings → Build → Variables and secrets 只给构建用。运行时凭据类型选 Secret：后台加的明文（Text）变量不在 wrangler 配置里时，每次 `wrangler deploy` 推送都会被删掉，除非 wrangler.jsonc 写了 `"keep_vars": true`（starter 示例已带）。只配构建变量时构建成功、静态页正常，线上搜索 503、询盘返回 `inquiry_not_configured`。部署后按 [verification](verification.md)「线上搜索与询盘」实测。
5. 当前适配器配置与 Node API 兼容性必须核实。只用标准 fetch 的内容层更容易迁移；文件系统写入、邮件 SDK、图片服务、KV/D1 等需要逐项适配。

## 正式域名与跳转

不带 www 与带 www、http 与 https 只能有一个正式地址（`site.config.mjs` 的 `site`），其余一跳 301 过去并保留路径。这在平台后台设置（Cloudflare：SSL/TLS 打开 Always Use HTTPS，加一条覆盖 http 和 https 的跳转规则；Vercel：域名设置里把另一个域名设为跳转），不在网站代码里做。开放收录前按 [verification](verification.md)「开放收录」逐项实测。

- **必做：http 跳 https**。Cloudflare 后台 → 域名 → SSL/TLS → 边缘证书（Edge Certificates）→ 打开「始终使用 HTTPS」（Always Use HTTPS）。这是域名层设置，不在 Workers / Pages 项目里；网站自己发的 HSTS 头不能代替它（浏览器第一次用 http 访问时还没收到 HSTS，搜索引擎和外链照样落在 http）。fireglass 上线后 `http://` 一直返回 200 不跳转，就是这个开关没开。`npm run check:live` 会自动查：`http://正式域名/` 必须 301 或 308 到 `https://`，否则 FAIL；正式域名带 www 时再查不带 www 的域名最终落到正式域名，不通只报 WARN（有的站没配裸域名）。

参考站 kingnod-v2（Vercel）还有三项边缘行为：少尾斜杠的页面地址 301 到带斜杠的地址、列表的 `…/page/1/` 301 到列表根地址、全站 `Strict-Transport-Security: max-age=63072000`。Vercel 默认就带 HSTS；Cloudflare 上默认没有这三项（Workers / Pages 静态资源对少斜杠回 307 临时跳转，`/page/1/` 是 404，不带 HSTS），要对齐时在 Cloudflare 后台做，不写进网站代码：
- 少斜杠：Rules → Redirect Rules 加一条动态规则，条件是路径不以 `/` 结尾、不含 `.`（排除 `/sitemap.xml`、`/files/x.pdf` 等文件）、不以 `/api/` 和 `/cdn-cgi/` 开头（询盘表单 POST 到 `/api/inquiry`，被跳转就会失败），目标 `concat(http.request.uri.path, "/")`，301，保留查询串。不要把每个页面写进 `_redirects`：Cloudflare 的 `_redirects` 有条数上限（静态 2000 条），CMS 内容多的站会超。
- `/page/1/`：同处加一条通配规则 `https://<正式域名>/*/page/1/` → `https://<正式域名>/${1}/`，301，保留查询串（规则末尾必须是 `/page/1/`，写成 `page/1*` 会把第 10 页也跳走）。
- HSTS：SSL/TLS → Edge Certificates → HTTP Strict Transport Security 打开，max-age 选 2 年（63072000 秒）、包含子域名按客户域名实际情况定。这样按需页面（搜索、询盘）也带上；`public/_headers` 只对静态文件生效。打开前确认正式域名和要用的子域名都已有 HTTPS，开了不好撤。

上线后用 `curl -I` 抽查：`/about` 应 301 到 `/about/`，`/products/page/1/` 应 301 到 `/products/`，响应头有 `strict-transport-security`。

## 切换流程

保持业务页面不变，修改 deployTarget（及必要的构建变量）。如果只是换平台，保留 output。安装所需 server 适配器并更新锁文件；迁移运行时 bindings、密钥、域名、构建钩子、重定向和 headers。做目标构建与预览验收后再切 DNS，保留原部署用于回滚。项目 README 更新为当前实际配置。

WordPress API 内容源同样使用这套 Astro 前端部署流程，后台宿主保持独立，认证变量见 [wordpress](wordpress.md)。Vercel / Cloudflare 账号、域名与密钥由用户配置，不能在 skill 内硬编码。

当前行为以 [Vercel 部署指南](https://docs.astro.build/en/guides/deploy/vercel/)、[Cloudflare 部署指南](https://docs.astro.build/en/guides/deploy/cloudflare/)、[Cloudflare adapter](https://docs.astro.build/en/guides/integrations-guide/cloudflare/) 为准。不要把本说明当作绕过版本差异的依据。

## 部署后全站 404

平台显示构建、部署都成功，访问任何页面却是平台自己的 404（Vercel 为 `404 NOT_FOUND`）时，按顺序检查：

1. 仓库根目录是否就是网站文件夹（有 `package.json`），平台 Framework 是否识别为 Astro。
2. 构建日志里的适配器：server 模式应出现 `adapter: @astrojs/vercel`（或 cloudflare）。日志里是 `@astrojs/node`、`Server built` 后没有 `Bundling function`，说明用了自托管适配器，平台拿不到页面函数；按上文改回 `deploymentConfig`，并把 `deployTarget` 设为实际平台。
3. static 模式的 Output Directory 是否为 `dist`；server 模式是否被手动填了 `dist` 覆盖了适配器产物。
4. 修正后重新部署，再确认首页、产品详情和询盘接口都能访问。
