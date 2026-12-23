# RXCMS 字段参考

RXCMS 后台各类内容有哪些字段、公开接口返回哪些、网站模板怎么用、后台界面能不能填、发布脚本能不能写，都在这里查。接口认证、分页、多语言等契约见 [rxcms](rxcms.md)，发布流程见 [rxcms-publish](rxcms-publish.md)，网址见 [urls](urls.md)。

**以源码为准；线上版本可能不同，用法见下文「核对步骤」。** 下表依据以下快照读出。源码变了（尤其下面列出的文件），按同一方法重读并更新本文件：

| 仓库 | 提交 | 日期 | 读的是 |
| --- | --- | --- | --- |
| rxcms-server（后端） | `b419cb7` | 2026-11-28 | 分支 feat/entry-neighbors 的已提交代码 |
| rxcms-frontend（管理后台界面） | `642be69a6` | 2026-12-08 | 已提交代码（`git show 642be69a6:<路径>`），不含任何分支上未提交的改动 |
| 本 skill 的 starter | 本文件所在提交 | — | `assets/astro-starter/` |

注意：本机 rxcms-server 的 `main` / `origin/main` 停在 2026-10-23（`28bab0a`，可能只是没有 fetch），**不包含**分类挂 PageMeta（`720d290`，2026-11-06）和分类详情返回正文（`2a09f95`，2026-11-06）两次提交。线上后台部署的是哪个版本**未验证**；用分类的 SEO 字段之前先按「核对步骤」确认。

## 怎么读这些表

- **接口字段**：公开内容接口 `GET /api/v1/content/...` 里 `data` 下的名字（与后台 GraphQL 字段同名）。
- **必填**：后端数据库是否强制。几乎都是可空；发布脚本另有自己的门禁，见 rxcms-publish「门禁」。
- **网站模板**：starter（`assets/astro-starter/`）实际怎么用；「不读」表示接口可能返回但模板不用。
- **后台界面**：管理后台（rxcms-frontend）的编辑表单有没有这个输入项，以及它在界面上叫什么；「不能」表示只能经接口或发布脚本写入，界面上看不到也改不了。
- **发布脚本**：`scripts/rxcms-publish.mjs` 输入 JSON 里对应的键（见 rxcms-publish「输入格式」）；「—」表示不支持写入。分类的发布能力随 rxcms-publish 的分类发布一起提供。
- **略去的字段**：只给后台用的内部字段不列，包括 `id` 以外的外键（`websiteId`、`langId`、`creatorId`、`metaId` 等，只在「核对步骤」里用到）、`createdAt`（文章除外）、`isDeleted` / `deletedAt`、`extends`（站点主题自定义字段，各站不同）、`backlinks` 与媒体的存储和上传状态字段。网站和发布都不需要它们。

## 一、公开接口在列表和详情里返回什么

最容易踩坑的是分类：**分类列表永远不带 `content` 和 `meta`**，只有分类详情才带。

| 类型 | 列表 `GET /content/{type}` | 详情 `GET /content/{type}/{slug}` | 依据（rxcms-server） |
| --- | --- | --- | --- |
| product | 基本字段、`medias`、`category`、`meta`（有才出）；`withContent=true` 时加正文类字段 | 同列表全部字段 + `faqs` | `content_api.go` `mapProduct`（1280）、`oneProduct`（1203） |
| post | 基本字段、`cover`、`category`、`tags`、`author`、`meta`（有才出）；`withContent=true` 时加 `content`、`schemaJson` | 同列表全部字段 | `mapPost`（881）、`onePost`（850） |
| product_category / post_category | 只有 `name`、`parentId`、`description`（非空才出）、`media`（设了才出） | 再加 `content`（非空才出）和 `meta`（挂了 PageMeta 才出）；本语言没有这行时回落基准语言 | `categoryData`（572）、`categoryDetailData`（585）、`listProductCategories`（1678）、`oneProductCategory`（1712） |
| tag | `id`、`sourceTagId`、`name`、`color` | 同列表 | `tagJSON`（918） |
| user | 见下文「作者」 | 同列表 | `userJSON`（1420） |

「有才出」的含义：内容没有挂 PageMeta（`metaId` 为空）时，`data` 里根本没有 `meta` 键；挂了但某个字段没填时，`meta` 在、该字段是空字符串（例如 `"seoRobots": ""`）。所以**接口没返回 `meta` 不等于后台没有这个字段**。

`GET /api/v1/schema` 列出各类型的字段说明：版本里两种分类带 `meta` 时（`contentSchema`，1748），说明后端已有分类 SEO 字段。

## 二、按内容类型的字段表

### 产品（product）

| 接口字段 | 类型与含义 | 必填 | 网站模板 | 后台界面 | 发布脚本 |
| --- | --- | --- | --- | --- | --- |
| slug（信封上） | 字符串，网址最后一段 | 否（发布脚本必填） | 产品页 `/products/<slug>/`，见 [urls](urls.md) | 能：基本信息「Slug（100字符以内）」 | `slug` |
| title | 产品名 | **是** | 页面 H1、列表卡片标题；SEO 标题的回落 | 能：「标题」 | `title` |
| shortTitle | 短标题 | 否 | 不读 | 能：「短标题」 | `shortTitle` |
| description | 摘要 | 否 | 页头说明、列表卡片；SEO 描述的回落 | 能：「摘要」 | `description`（必填） |
| content | 正文（Markdown / HTML） | 否 | 产品页正文 | 能：「产品详情」页签 | `content`（必填） |
| content2 | 包装详情 | 否 | 产品信息的「Packaging」一节（`packagingHtml`；为空不出这一节） | 能：「包装详情」页签 | `content2` |
| content3 | 交付详情 | 否 | 产品信息的「Shipping」一节（`shippingHtml`；为空不出） | 能：「交付详情」页签 | `content3` |
| features | 产品特色（文本） | 否 | 一行一条，产品信息标题下的「Features」清单（`features`，行首的列表符号去掉） | 能：「特色」 | `features` |
| medias | 图库，`[{ seqValue, altText, media }]` | 否 | 产品页图片与 Product 结构化数据 `image`；alt 取 `altText` | 能：「媒体」区块，图片 ALT 在「更多」菜单里填 | `images`（至少一张，含 `alt`） |
| attachments | 附件（PDF 等），结构同上，仅详情或 `withContent` | 否 | 产品页下载链接，链接文字 = `altText`，没有就用文件名，再没有用「Download」 | 能：「附件」（界面不填下载名） | `attachments`（`name` 写入 `altText`） |
| faqs | 常见问答，仅详情 | 否 | 产品页 FAQ 区块 + FAQPage 结构化数据，按 `seqValue` 排序，问答缺一不显示 | 能：「FAQs」区块（「问题」「答案」） | `faqs` |
| category | `{ id, slug, name }` | 否 | 面包屑与分类页归属 | 能：「分类」 | `category`（分类 slug） |
| relatedSlugs | 关联产品 slug 数组，仅详情或 `withContent` | 否 | 产品页底部关联产品链接（按本语言同 slug 找） | 能：「关联产品」 | `relatedSlugs` |
| schemaJson | 原生 JSON-LD | 否 | 并入页面结构化数据，页面自己的字段优先（`src/lib/seo.mjs` mergeSchema，见 [rxcms](rxcms.md)「实施与验收」） | 能：「结构化数据（可选）」 | `schemaJson` |
| seqValue | 排序数字 | 否 | 不读字段本身；列表顺序就是接口顺序（`seqValue` 升序，再按更新时间倒序） | 能：「顺序」 | — |
| featured | 特色推荐 | 否 | 不读 | 能：「特色推荐」开关 | — |
| showInNavMenu | 显示在菜单 | 否（接口不返回） | 不读 | 能：「显示在菜单」开关 | — |
| tags | 产品标签 | 否（接口不返回） | 不读 | 能：「标签」 | — |
| externalVideoUrl | 外部视频地址 | 否（接口不返回） | 不读 | 不能 | — |
| status / published | 发布状态 | 否 | 接口只给已发布且未删除的产品 | 能：底部「发布」/下架按钮 | 默认发布，`--draft` 写草稿 |
| updatedAt | 更新时间 | 自动 | 映射但当前页面不显示 | 不能（自动） | — |
| meta | 页面 SEO 信息，见第三节 | 否 | 见第三节 | 部分，见第三节 | `seo` |

依据：后端 `ent/schema/product.go`、`product_media.go`、`product_attachment.go`、`f_a_q.go`，`internal/interfaces/http/content_api.go`（`mapProduct` 1280、`productListOrder` 788、`productFaqJSON` 1238）；前端 `business/website-dashboard/src/pages/ProductsPage/ProductPage/ProductFormInner.tsx`（媒体 661、标题与 Slug 683、短标题 688、分类 695、顺序 723、特色推荐 730、显示在菜单 735、标签 740、摘要 742、特色 748、附件 754、三个正文页签 777/789/801、结构化数据 818、SEO 与社媒 825–827、FAQs 829、关联产品 834）、`business/biz-components/src/components/TitleAndSlug.tsx`（45、53）、`business/biz-components/src/RxcmsMedias/MediaMultiSelect/MediaMultiSelectActionButton.tsx`（ALT 输入 134）、`ProductsPage/ProductPage/Faqs.tsx`（270、282）；starter `src/lib/content/rxcms.mjs`（`mapRXEntry`、`stableMedia`）、`src/pages/products/[slug].astro`。

### 产品分类（product_category）与文章分类（post_category）

两种分类字段完全相同，后台用同一个编辑弹窗（产品页、文章页左侧目录树的新建 / 编辑）。

| 接口字段 | 类型与含义 | 必填 | 网站模板 | 后台界面 | 发布脚本 |
| --- | --- | --- | --- | --- | --- |
| slug（信封上） | 网址最后一段 | 否 | 分类页 `/products/categories/<slug>/`、`/posts/categories/<slug>/` | 能：「Slug（100字符以内）」 | `slug` |
| name | 分类名 | 否（模板要求有，否则构建停止） | 分类页 H1、分类菜单、面包屑；SEO 标题的回落 | 能：「名称」 | `name`（必填） |
| description | 列表简介，纯文本 | 否 | 分类页第 1 页页头说明；SEO 描述的第一回落 | 能：「描述」 | `description`（必填） |
| content | 分类正文，Markdown / HTML，**仅详情** | 否 | 分类页第 1 页、产品或文章列表之后 | 能：「正文」 | `content` |
| media | 分类图片 | 否 | 不读 | 能：「图片」 | `image`（不存 alt） |
| seqValue | 排序 | 否 | 不读字段；分类列表接口按它升序返回，菜单沿用这个顺序 | 能：「顺序」 | `order` |
| parentId / parent | 上级分类 | 否 | 不读（分类页只列直接归属该分类的内容，不汇总子分类） | 能：「父节点」 | `parent`（上级 slug） |
| meta | 页面 SEO 信息，**仅详情**，见第三节 | 否 | 见第三节 | 部分，见第三节 | `seo` |

分类没有发布状态，写入后公开接口即可读到。starter 只为「该语言自己的分类」生成分类页（列表行的 `locale` 等于本语言），并为每个这样的分类再读一次详情取 `content` 与 `meta`；详情返回的 id 或语言与列表行不一致（后台回落到了基准语言）就停止构建。

依据：后端 `ent/schema/product_category.go`、`post_category.go`、`internal/migrations/steps_category_page_meta.go`（step 28，2026-11-06 起分类有 `metaId`）、`content_api.go`（`categoryData` 572、`categoryDetailData` 585、`listPostCategories` 1610、`onePostCategory` 1644）；前端 `business/website-dashboard/src/pages/components/ContentFolderEditModal.tsx`（名称与 Slug 126、父节点 128–129、顺序 132、描述 140、图片 150、SEO 标题 172、SEO 描述 178、正文 191；没有 robots 输入）；starter `src/lib/content/rxcms.mjs`（`mapRXCategory`、`loadRXCatalog` 里的 `ownCategories`）、`src/pages/products/index.astro`、`src/pages/posts/index.astro`。

### 文章（post）

| 接口字段 | 类型与含义 | 必填 | 网站模板 | 后台界面 | 发布脚本 |
| --- | --- | --- | --- | --- | --- |
| slug（信封上） | 网址最后一段 | 否 | 文章页 `/posts/<slug>/` | 能：「Slug（100字符以内）」 | `slug` |
| title | 标题 | **是** | H1、列表、Article 结构化数据；SEO 标题与封面 alt 的回落 | 能：顶部大标题框，基本信息里也有「标题」 | `title` |
| description | 摘要 | 否 | 页头说明、列表；SEO 描述的回落 | 能：「摘要」 | `description`（必填） |
| content | 正文，仅详情或 `withContent` | 否 | 文章正文（询盘卡片、HLS 视频按 [rxcms](rxcms.md) 处理） | 能：标题下方编辑器 | `content`（必填） |
| cover | 封面媒体 | 否 | 文章页封面图，alt 用文章标题 | 能：「封面」 | `cover`（必填） |
| category | `{ id, slug, name }` | 否 | 面包屑与分类页归属 | 能：「分类」 | `category`（必填） |
| tags | `[{ id, sourceTagId, name, color }]` | 否 | 文章页标签链接与标签页（noindex） | 能：「标签」 | `tags` |
| author / authorId | 署名成员 | 否 | 文章页署名、作者页、Article `author` | 能：「作者」 | `authorId`（必填） |
| authorEmail | 作者邮箱 | 否（接口不返回） | 不读 | 能：「邮箱」 | — |
| publishedAt / updatedAt / createdAt | 时间 | 自动或发布时写 | 文章页日期与结构化数据 | 不能（发布时自动） | 发布时写 `publishedAt` |
| seqValue | 排序 | 否（接口不返回） | 不读；列表顺序就是接口顺序（置顶优先，再按 `seqValue` 倒序、发布时间倒序） | 能：「顺序」 | — |
| pinToTop | 置顶 | 否（接口不返回） | 同上 | 能：「置顶」 | — |
| schemaJson | 原生 JSON-LD | 否 | 并入页面结构化数据，页面自己的字段优先 | 能：「结构化数据（可选）」 | `schemaJson` |
| status | 发布状态 | 否 | 接口只给已发布且未删除的文章 | 能：发布 / 下架按钮 | 默认发布，`--draft` 写草稿 |
| meta | 页面 SEO 信息，见第三节 | 否 | 见第三节 | 部分，见第三节 | `seo` |

依据：后端 `ent/schema/post.go`、`content_api.go`（`mapPost` 881、`postListOrder` 777）；前端 `business/website-dashboard/src/pages/PostsPage/PostPage/PostFormInner.tsx`（标题 593、正文 610、标题与 Slug 625、封面 628、作者 652、邮箱 699、分类 707、顺序 737、置顶 744、标签 749、摘要 751、结构化数据 763、SEO 与社媒 770–772）；starter `src/lib/content/rxcms.mjs`（`mapRXEntry`）、`src/pages/posts/[slug].astro`。

### 标签（tag）

| 接口字段 | 类型与含义 | 必填 | 网站模板 | 后台界面 | 发布脚本 |
| --- | --- | --- | --- | --- | --- |
| name | 本语言标签名；也是详情的标识符（没有 slug） | **是** | 标签页 `/posts/tags/<标签名>/`（noindex）与文章页标签链接 | 能：标签管理「名称」；文章、产品表单的「标签」 | `tags[].name` |
| sourceTagId | 指向基准语言标签（译名关系） | 否 | 不读 | 不能（界面翻译流程自动维护，未逐行核实） | `tags[].base` 决定 |
| color | 颜色 | 否 | 不读 | 未见输入项 | — |

依据：后端 `ent/schema/tag.go`、`content_api.go`（`tagJSON` 918）；前端 `business/website-dashboard/src/pages/TagsPage/TagEditModal.tsx`（34–35）；starter `src/lib/paths.mjs`（`tagArchives`、`routableTag`）。产品的 tags 接口不返回，网站用不到。

### 作者（user，后台「团队成员」）

| 接口字段 | 类型与含义 | 网站模板 | 后台界面 |
| --- | --- | --- | --- |
| id | 成员 ID，作者页地址 `/authors/<id>/` | 作者页地址、文章署名链接 | 不能（自动） |
| name | 名称 | 署名、作者页标题、头像 alt | 能：「名称」 |
| position | 职位 | 作者页 | 能：「职位」 |
| summary | 简介 | 作者页 | 能：「简介」 |
| profile | 个人介绍，Markdown | 作者页正文 | 能：「个人介绍」 |
| avatar | 头像媒体 | 作者页头像；文章卡与文章页署名旁的小头像 | 能：「头像」 |
| email、各社媒账号（linkedIn、twitter、facebook、whatsApp 等） | 联系方式 | 不读 | 能：同名输入项 |
| showInTeam / teamSeq | 是否显示在团队区 / 团队排序 | 不读（接口按 teamSeq 排序返回） | 能：「显示在网站团队中」「团队排序」 |

成员接口只返回本站非超级管理员成员；发布脚本只引用成员 ID（`authorId`），不写成员资料。依据：后端 `ent/schema/user.go`、`content_api.go`（`publicMember` 1316、`userJSON` 1420）；前端 `business/website-dashboard/src/pages/settings/UsersPage/index.tsx`（头像 480、名称 505、邮箱 515、职位 524、团队排序 673、显示在网站团队中 685、简介 702、个人介绍 715）；starter `mapRXUser`、`src/pages/authors/[id].astro`。

### FAQ、产品图库与附件、媒体

| 实体 / 字段 | 含义 | 网站模板 | 后台界面 | 发布脚本 |
| --- | --- | --- | --- | --- |
| FAQ.question / answer | 问题、答案（纯文本） | 产品页 FAQ 与 FAQPage | 能：「问题 *」「答案 *」 | `faqs[].question/answer` |
| FAQ.seqValue | 顺序 | 排序 | 能：拖动顺序（未逐行核实） | 按数组顺序写 1、2、3… |
| ProductMedia.altText | 图库图片说明 | 图片 alt | 能：「请输入ALT文本」 | `images[].alt` |
| ProductMedia.seqValue | 图库顺序 | 按顺序显示 | 能：「媒体」区块里排序（未逐行核实） | 按数组顺序 |
| ProductAttachment.altText | 附件说明 | 下载链接文字 | 未见输入项（「附件」只选文件；保存时原样带回已有说明，未逐行核实） | `attachments[].name` |
| Media.name | 媒体文件名 | 只作下载名的回落，不作 alt | 上传时得到 | 上传名 = 原文件名 + 内容哈希 |
| Media.file | 投递地址对象（url、original、thumbnail 等） | 只收稳定地址，见 [rxcms](rxcms.md)「图片、视频与附件」 | — | 上传后由后台生成 |
| Media.mediaType | image / video / file 等 | 只显示 image；video 当前不渲染 | — | — |
| Media.description | 媒体描述 | 接口不返回，模板的回落读不到 | 媒体库未见编辑入口 | — |

公开接口的媒体对象只有 `id`、`mediaType`、`name`、`file`（`mediaJSON` 597），**没有 alt**；alt 只存在产品图库和附件的关联行上。文章封面、分类图片、作者头像都没有 alt 字段，模板分别用文章标题、（不显示）、成员名作 alt。依据：后端 `ent/schema/media.go`、`f_a_q.go`、`product_media.go`、`product_attachment.go`；starter `stableMedia`、`withAlt`。

## 三、页面 SEO 信息（PageMeta）

PageMeta 是一条独立记录，经各自的 `metaId` 一对一挂在 **产品、文章、产品分类、文章分类** 四类内容上（`internal/bootstrap/page_meta_ownership.go` 的 `pageMetaOwnerTables`）；标签、作者没有。

| 字段 | 含义 | 网站模板读不读 | 后台界面 | 发布脚本 |
| --- | --- | --- | --- | --- |
| seoTitle | SEO 标题 | **读**：`<title>`，后面接 ` \| 站点名`；空时回落产品 / 文章标题、分类名 | 能：产品、文章「SEO 信息 → 标题」；分类「SEO 标题」 | `seo.title`（必填） |
| seoDescription | SEO 描述 | **读**：meta description；空时回落摘要 / 分类描述 | 能：「SEO 信息 → 描述」；分类「SEO 描述」 | `seo.description`（必填） |
| seoRobots | robots 指令 | **读**：含 `noindex` 就整页 noindex（见第四节） | **当前不能；feat/seo-robots-field 上线后可以** | `seo.robots` |
| seoKeywords | 关键词 | 不读 | 不能（界面读取但没有输入项） | — |
| seoAuthor | 作者 | 不读 | 不能 | — |
| publisher | 发布者 | 不读 | 不能 | — |
| ogTitle | 分享标题 | 不读（分享标题用页面 title） | 能：产品、文章「社媒信息 → 标题」；分类不能 | — |
| ogDescription | 分享描述 | 不读 | 能：「社媒信息 → 描述」；分类不能 | — |
| ogImage（ogImageId） | 分享图 | 不读（用站点默认分享图） | 能：「社媒信息 → 图片」；分类不能 | — |
| ogUrl、ogSiteName、ogType | 分享地址、站名、类型 | 不读（模板自己生成） | 不能 | — |
| xCard、xSite、xUrl | X（Twitter）卡片 | 不读 | 不能 | — |

要点：

- 后端写入是**部分更新**：GraphQL `meta: { sync: {...} }` 只改传了的字段，没传的保持原值（`internal/domain/pagemeta/page_meta.go` `UpdateBasic`）。后台界面读取 PageMeta 时不取 `seoRobots`（`business/biz-components/src/utils/newPageMetaOptions.ts` 5–15 行只列了 seoTitle、seoKeywords、seoDescription 和 og/x 字段），保存时也就不提交它；按源码推断，**在后台界面编辑并保存不会清掉接口写入的 `seoRobots`**（未在线上验证）。
- 发布脚本：`seo.robots` 省略时不写（`--update` 也保留原值）；填就必须是非空字符串，所以脚本不能把它清空，要恢复收录就写 `index, follow`。
- 模板读 meta 的位置：产品 / 文章在 `mapRXEntry`，分类在 `mapRXCategory`（`src/lib/content/rxcms.mjs`）；输出在 `src/layouts/SiteLayout.astro`（robots 51、canonical 52、`<title>` 49）。

依据：后端 `ent/schema/page_meta.go`、`content_api.go`（`pageMetaJSON` 1449）；前端 `business/website-dashboard/src/pages/components/SeoBlock/index.tsx`（标题 30–31、描述 36–37）、`components/OgBlock.tsx`（图片 32–33、标题 49–50、描述 55–56）、`components/ContentFolderEditModal.tsx`（172–179）。

## 四、「不收录」怎么控制

### 规则

1. **首选：内容或分类自己的 `meta.seoRobots`。** 写 `noindex, follow`。模板判断的是「值里含 `noindex`（不分大小写）」：含就输出 `<meta name="robots" content="noindex, follow">`、不输出 canonical 和 hreflang、不进 sitemap；页面照常生成、站内照常链接。值为空、没有 meta、写 `index, follow` 都是收录。
   - 只写 `noindex, follow` 或 `index, follow` 两种。不要写 `none`（含义是 noindex + nofollow，但模板只认 `noindex` 这几个字母，`none` 会被当成收录）；写了 `nofollow` 也不生效，模板固定输出 `follow`。
   - 对分类，noindex 作用于这个分类页的全部分页（`…/page/<n>/`）。
2. **现状（后台界面「搜索引擎收录」选项上线前）**：后台界面没有这个字段的输入项，只能经接口或发布脚本写入：产品、文章、分类的发布 JSON 里加 `"seo": { ..., "robots": "noindex, follow" }`，用 `publish --update` 写入并读回（rxcms-publish）。写入后界面上看不到，**每次设置或取消都在网站项目的 `brief/requirements.md`（或项目约定的变更记录）里留一行**：哪个语言的哪个 slug、设成什么、原因、日期。
3. **界面功能上线后**：后台管理界面正在加「搜索引擎收录」选项（产品、文章、产品分类、文章分类的 SEO 设置里，收录 / 不收录；选不收录写入 `noindex, follow`，改回收录清空；不动它则保留原值）。这项改动在 rxcms-frontend 分支 feat/seo-robots-field 上开发，**尚未上线**。上线后直接在后台内容或分类的 SEO 设置里选「不收录」，不再需要发布脚本或留痕记录，并移除站点配置里的兜底名单（下一条）。上线与否以后台界面实际能看到这个选项为准。
4. **兜底：站点配置名单 `noindexCategories`。** starter 的 `site.config.mjs` 有：

   ```js
   noindexCategories: { products: ['pumps'], posts: [] },
   ```

   - 什么时候用：只在分类的 `seoRobots` 暂时写不进去时用——线上后台版本还没有分类 PageMeta（见「核对步骤」）、或这次没有可写的 key、或要在后台写入前先上线。产品和文章不提供这种名单，它们一直有 PageMeta，直接写 `seoRobots`。
   - 优先关系：三个理由任一成立就 noindex——分类页没有内容、后台 `seoRobots` 含 noindex、在名单里（`src/lib/paths.mjs` `categoryNoindex`）。名单只能多加 noindex，不能把后台标了 noindex 的分类改回收录。
   - 名单按分类 slug 写，对所有语言生效；名单里的 slug 必须是本站某个语言确实有的该类分类，写错就构建失败（`noindexCategoryLists`），不会悄悄漏掉。多语言本地内容各语言 slug 不同时，每个语言的 slug 都要列。在 `site.config.mjs` 每条旁注明原因和日期。
   - 移除：后台能写分类的 `seoRobots` 后，逐个写入并读回，重新构建确认这些分类页仍是 noindex，再从名单删掉对应 slug；全部迁完后留空 `{ products: [], posts: [] }`。
   - 不是从 starter 生成的旧站（例如自己实现过 `noindexCategories: [slug…]` 平铺数组的站点）：按原实现维护，改造时再对齐 starter 的写法。

### 什么时候该设不收录

| 情形 | 做法 | 依据 |
| --- | --- | --- |
| 同名的分类页和产品页争同一个词（例如分类「Fire Glass」与产品页 `/products/fire-glass/`） | 只留一个正页：通常保留承载内容和询盘的产品页，分类页设 noindex 并作纯导航；反过来也可以，但两页不同时收录 | 本地流程：避免同站两页竞争同一查询 |
| 分类下只有一个产品（薄归档） | 分类页 noindex，导航照常 | 本地流程：页面没有独立价值 |
| 标签归档 | 模板已固定 noindex，不用设 | starter `catalog.ts`（与 kingnod-v2 一致） |
| 站内搜索结果页 | 模板已固定 noindex | starter `catalog.ts` |
| 空列表（分类或文章栏目一条内容都没有） | 模板已自动 noindex；有内容后自动恢复 | starter `catalog.ts` |
| 已下线、草稿、测试内容 | 不用 noindex：下架或删除（公开接口不再返回，网站不生成页面），已收录的登记 301 | [urls](urls.md)「已发布内容改 slug」 |

这些是本地流程的取舍，不是搜索引擎的硬性规定；分类、标签是否收录取决于页面的独立价值和用户选择（[seo](seo.md)「抓取与索引」）。

## 五、核对步骤：某个字段在这个后台上到底有没有

**反例**：有人用只读接口查线上后台的分类，只看到 `name`、`description`、`parentId`，没有 `meta`，就断定「后台没有分类 SEO 字段」，转而在网站配置里写了一份不收录名单。实际上分类**列表**接口按源码就不返回 `meta`（第一节），详情才返回，而且只在挂了 PageMeta 时才有；字段存在但没填与字段不存在在列表里看起来一样。正确做法如下。

1. **先查源码与版本**：在本文件的依据文件里找到字段，确认后台部署的版本包含它（例如分类 PageMeta 要包含 rxcms-server `720d290` / 迁移 step 28）。不知道线上版本时，往下做。
2. **查对的接口**：分类的 `content`、`meta` 只看详情 `GET /api/v1/content/product_category/<slug>?locale=<abbr>`，不看列表；产品 FAQ 也只在详情。确认返回的 `locale` 是你请求的语言（分类详情会回落基准语言）。
3. **查字段说明**：`GET /api/v1/schema`，两种分类的 `fields` 里有 `meta` 说明后端支持分类 SEO 信息。
4. **区分「没填」和「没有」**：详情里有 `meta` 但 `seoRobots` 是 `""` → 字段存在、没填。没有 `meta` 键 → 这条内容没挂 PageMeta（也可能后端版本没有），不能据此下结论。
5. **写一个测试值再读回**（需要 content:write，且用户同意）：用发布脚本对一个测试分类或测试内容写 `seo`，`readback` 看管理端字段与 `metaId`；或在后台界面填 SEO 标题后再读详情。写得进、读得回才算确认；测完恢复原值并按第四节留痕。
6. 结论写进项目记录时注明依据：源码提交、接口返回的原始字段、还是写入读回；未做第 5 步的标「未验证」。

## 六、分类页：作为正页还是纯导航页

分类页各字段在 starter 页面上的位置（`src/pages/products/index.astro`、`src/pages/posts/index.astro`）：

| 字段 | 位置 |
| --- | --- |
| name | H1、面包屑、分类菜单 |
| description | 第 1 页页头 H1 下的一段说明；也是 meta description 的回落 |
| meta.seoTitle | `<title>`（第 n 页加页码）；空时用 name |
| meta.seoDescription | meta description（第 n 页加页码）；空时用 description，再空用栏目默认描述 |
| content | 第 1 页，产品 / 文章列表**之后**的正文区；第 2 页起不显示 |
| meta.seoRobots | 整个分类（全部分页）是否 noindex |
| media | 不显示 |

两种用法要填的字段：

| 用法 | 必填 | 建议 | 不需要 |
| --- | --- | --- | --- |
| **正页**（要靠它排名） | name、description、seoTitle、seoDescription、content（说明这一类产品怎么选、规格范围、应用，链到代表产品）；至少两个以上内容 | seoRobots 留空或 `index, follow` | — |
| **纯导航页**（正页在别处，例如同名产品页） | name、description（一句话即可）；seoRobots = `noindex, follow`（或暂用 `noindexCategories`） | content 留空或一两句，把读者引到正页 | 长正文、精心写的 seoTitle / seoDescription |

决定哪一页是正页属于页面规划，见 [planning](planning.md) 与 [页面蓝图](page-blueprints.md)。

## 七、与发布有关的字段约定（只做指引）

- **slug 就是网址**，发布前定好，改 slug 要登记 301：见 [urls](urls.md)「slug 从哪里来」「往 RXCMS 发内容时与网址相关的事」。
- **多语言各版本用同一个 slug**，网站按 slug 配对译文；一个 JSON 一个语言版本：见 [rxcms-publish](rxcms-publish.md)「输入格式」。
- **图片与附件**（格式、大小、alt、下载名、稳定地址）：见 [rxcms-publish](rxcms-publish.md)「门禁」「上传与写入」和 [rxcms](rxcms.md)「图片、视频与附件」。
- **SEO 字段**：`seo.title`、`seo.description` 必填，`seo.robots` 可选（取值按第四节）；字段细节以 rxcms-publish 为准。
