import type { LocaleMessages } from '@ai-chat/chat-ui'

/**
 * Marketing copy for the demo site. Kept apart from the widget dictionary in
 * `@ai-chat/chat-ui` so the reusable package stays free of page-specific text.
 */
export const siteCopy: LocaleMessages = {
  'zh-CN': {
    'brand.name': 'Aurora 知识库客服',
    'brand.tagline': '文档学习 → 智能问答 → 一行代码接入',

    'nav.features': '能力',
    'nav.stack': '技术栈',
    'nav.console': '管理后台',
    'nav.docs': '文档',
    'nav.github': 'GitHub',

    'hero.badge': '开源自托管 · RAG + 多租户 + 一行接入',
    'hero.titleLead': '把产品手册变成',
    'hero.titleAccent': '会答话的客服',
    'hero.desc':
      '批量上传 PDF / Word 说明书，系统自动抽取正文、切分章节、分类打标并生成摘要，再向量化入库。访客在你的网站右下角提问，机器人只依据这些文档作答，并附上原文出处。',
    'hero.cta': '试试问答',
    'hero.ctaSecondary': '看看怎么接入',
    'hero.note': 'MIT 开源 · Docker 一键私有化 · SQLite / Qdrant 双引擎',
    'hero.stat1Value': 'PDF / Word',
    'hero.stat1Label': '批量学习',
    'hero.stat2Value': '章节级',
    'hero.stat2Label': '摘要与分类',
    'hero.stat3Value': '1 行 JS',
    'hero.stat3Label': '嵌入任意站点',
    'hero.previewName': 'Aurora 智能客服',
    'hero.previewStatus': '已学习 3 份知识文档',
    'hero.previewUser': 'Aurora Studio 续航多久？',
    'hero.previewBot':
      'Aurora Studio 单次续航 38 小时，开启降噪为 28 小时，充满约需 2 小时 USB-C 充电。\n来源：《Aurora 系列产品手册》· 技术规格',
    'hero.previewReply': '有实拍图吗？',
    'hero.previewImageCaption': 'Aurora Studio 实拍',
    'hero.previewPlaceholder': '继续追问…',
    'hero.badgeStream': 'SSE 流式',
    'hero.badgeImage': '带原文出处',
    'hero.badgeLang': '中英双语',

    'features.title': '从文档到客服，全链路闭环',
    'features.subtitle': '管理后台负责"学会"，嵌入脚本负责"回答"，中间是你自己的数据。',
    'feature.ingest.title': '批量文档学习',
    'feature.ingest.desc':
      '一次拖入 20 份 PDF / DOCX / Markdown，后台队列逐份解析，进度实时可见，失败的文档可一键重学。',
    'feature.summary.title': '分类与章节摘要',
    'feature.summary.desc':
      '自动识别章节层级，为每章生成摘要、为整篇文档打上分类与标签，让知识库可检索也可查阅。',
    'feature.rag.title': '检索增强回答',
    'feature.rag.desc':
      '问题先向量化检索，再带着原文片段生成答案，回答附 `[1] [2]` 出处；资料里没有的内容直接说不知道。',
    'feature.tenant.title': '多租户隔离',
    'feature.tenant.desc':
      '文档、分片、向量、会话全部按 tenant_id 隔离，公开 key 只读，密钥用于服务端调用，互不可见。',
    'feature.embed.title': '一行脚本接入',
    'feature.embed.desc':
      'IIFE 打包 + Shadow DOM，样式与宿主页面完全隔离，几秒钟就能在别人网站右下角出现客服气泡。',
    'feature.private.title': '一键私有化',
    'feature.private.desc':
      'docker compose 起 Qdrant + MinIO + 应用即可；不接外部模型也能用本地哈希向量与摘录式回答跑通全流程。',

    'embed.title': '接入只需要一行',
    'embed.subtitle': '把 key 换成你自己的，放到任意页面的 </body> 前即可。',
    'embed.copy': '复制代码',
    'embed.copied': '已复制',
    'embed.note': '脚本会自动创建气泡、拉取租户配置并渲染聊天面板，不会污染宿主页面的 CSS。',

    'footer.tagline': '文档驱动的开源智能客服，可完全私有化部署。',
    'footer.rights': '基于 MIT 协议开源',
    'footer.built': 'React 19 · Vite 7 · Tailwind 4 · Node.js 22 · Qdrant · MinIO',
  },

  'en-US': {
    'brand.name': 'Aurora Knowledge Support',
    'brand.tagline': 'Learn docs → answer questions → embed in one line',

    'nav.features': 'Features',
    'nav.stack': 'Stack',
    'nav.console': 'Console',
    'nav.docs': 'Docs',
    'nav.github': 'GitHub',

    'hero.badge': 'Self-hosted · RAG + multi-tenant + one-line embed',
    'hero.titleLead': 'Turn your manuals into',
    'hero.titleAccent': 'a support agent',
    'hero.desc':
      'Upload PDFs and Word manuals in bulk; the pipeline extracts text, splits chapters, classifies, summarises and indexes them. Visitors ask in the corner of your site and the bot answers only from those documents — with citations.',
    'hero.cta': 'Try the widget',
    'hero.ctaSecondary': 'See the snippet',
    'hero.note': 'MIT licensed · docker compose · SQLite or Qdrant',
    'hero.stat1Value': 'PDF / Word',
    'hero.stat1Label': 'batch learning',
    'hero.stat2Value': 'Per chapter',
    'hero.stat2Label': 'summaries',
    'hero.stat3Value': '1 script tag',
    'hero.stat3Label': 'embeds anywhere',
    'hero.previewName': 'Aurora Support',
    'hero.previewStatus': '3 documents learned',
    'hero.previewUser': 'How long does Aurora Studio last?',
    'hero.previewBot':
      'Aurora Studio runs 38 hours on a charge (28 with ANC) and charges fully in about 2 hours over USB-C.\nSource: Aurora product manual · Specifications',
    'hero.previewReply': 'Any real photos?',
    'hero.previewImageCaption': 'Aurora Studio',
    'hero.previewPlaceholder': 'Ask a follow-up…',
    'hero.badgeStream': 'SSE streaming',
    'hero.badgeImage': 'Cited answers',
    'hero.badgeLang': 'Bilingual',

    'features.title': 'From documents to answers, end to end',
    'features.subtitle': 'The console teaches the bot, the snippet answers visitors, and the data stays yours.',
    'feature.ingest.title': 'Batch document learning',
    'feature.ingest.desc':
      'Drop in up to 20 PDF / DOCX / Markdown files at once; a background queue parses them one by one with live progress and one-click re-learn.',
    'feature.summary.title': 'Classification & chapter summaries',
    'feature.summary.desc':
      'Chapter structure is detected automatically, each chapter gets a summary and the document gets a category and tags.',
    'feature.rag.title': 'Retrieval augmented answers',
    'feature.rag.desc':
      'Questions are embedded, matched against your chunks and answered with `[1] [2]` citations. If the answer is not in the docs, the bot says so.',
    'feature.tenant.title': 'Multi-tenant by design',
    'feature.tenant.desc':
      'Documents, chunks, vectors and conversations are scoped by tenant_id. Public keys are read-only, secret keys are for server-to-server calls.',
    'feature.embed.title': 'One-line embed',
    'feature.embed.desc':
      'An IIFE bundle running inside a Shadow DOM: no CSS conflicts with the host page, launcher appears in seconds.',
    'feature.private.title': 'Private by default',
    'feature.private.desc':
      '`docker compose up` brings Qdrant, MinIO and the app. Without any model key it still runs using local hashed embeddings and extractive answers.',

    'embed.title': 'Embedding takes one line',
    'embed.subtitle': 'Swap in your own key and paste it before </body> on any page.',
    'embed.copy': 'Copy snippet',
    'embed.copied': 'Copied',
    'embed.note':
      'The script creates the launcher, fetches the tenant configuration and renders the panel — without touching your page CSS.',

    'footer.tagline': 'Document-grounded open-source support, fully self-hostable.',
    'footer.rights': 'Released under the MIT license',
    'footer.built': 'React 19 · Vite 7 · Tailwind 4 · Node.js 22 · Qdrant · MinIO',
  },
}
