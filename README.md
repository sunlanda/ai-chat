# ai-chat · 私有化 RAG 智能客服平台

把产品手册、售后政策、内部文档批量喂进去，后台自动抽取章节、分类、生成摘要并建立向量索引；前台在你的网站右下角挂一段 `<script>`，访客提问就能得到一个**带原文出处、逐字流式输出**的回答。

English: a self-hosted RAG customer-support platform — batch PDF/DOCX/Markdown ingestion with chapter segmentation and auto-classification, multi-tenant vector retrieval (Qdrant), SSE streaming answers with citations, an admin console, and a one-line embeddable widget isolated in Shadow DOM. One `docker compose up` and you are live.

![CI](https://github.com/sunlanda/ai-chat/actions/workflows/ci.yml/badge.svg)
![typescript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![node](https://img.shields.io/badge/Node.js-%E2%89%A520.19-339933)
![react](https://img.shields.io/badge/React-19-61dafb)
![license](https://img.shields.io/badge/license-MIT-blue)

![演示站、客服组件与管理后台](docs/preview-landing.png)

<p align="center">
  <img src="docs/preview-widget.png" width="49%" alt="客服对话框：流式回答 + 原文出处" />
  <img src="docs/preview-admin.png" width="49%" alt="管理后台：学习进度与嵌入代码" />
</p>

---

## 目录

- [整体架构](#整体架构)
- [核心能力](#核心能力)
- [5 分钟跑起来](#5-分钟跑起来)
- [在别人的网站上挂客服](#在别人的网站上挂客服)
- [管理后台](#管理后台)
- [知识是怎么被「学会」的](#知识是怎么被学会的)
- [API 契约](#api-契约)
- [多租户与鉴权](#多租户与鉴权)
- [模型与向量库（都可插拔）](#模型与向量库都可插拔)
- [目录结构](#目录结构)
- [配置项](#配置项)
- [测试](#测试)
- [私有化部署](#私有化部署)
- [常见问题](#常见问题)
- [贡献指南（含 PR 流程）](#贡献指南含-pr-流程)
- [Roadmap](#roadmap)
- [License](#license)

---

## 整体架构

**一个 Node 进程**同时托管四样东西，所以部署只有「一个端口 + 一个数据目录」：

```
                       ┌──────────────────────────────────────────┐
  你的官网 <script> ──▶ │  GET  /embed/chat-widget.js   嵌入包(IIFE) │
                       │  GET  /files/*                文件回源     │
                       │  POST /api/public/chat        SSE 流式问答 │
                       │  GET  /api/public/config      品牌/欢迎语  │
                       │  GET  /admin                  管理后台 SPA │
                       │  GET  /                       演示站 SPA   │
                       └───────────────┬──────────────────────────┘
                                       │
        ┌──────────────────────────────┼───────────────────────────────┐
        ▼                              ▼                               ▼
   SQLite (元数据)              向量库(Qdrant/内置)              对象存储(local/S3)
   租户·文档·章节·分片          tenant_id 过滤检索                 PDF/DOCX/图片
```

一次提问的链路：

```
访客提问 → 租户校验(X-Tenant-Key) → 限流 → 向量化 → 向量库召回 topK
        → 拼上下文(带【章节标题】) → LLM 流式生成 / 抽取式兜底
        → SSE 推送 meta → citations → delta… → image → done
        → 会话与消息落库(后台可回看)
```

---

## 核心能力

| 能力 | 说明 |
| --- | --- |
| 批量知识入库 | 一次最多 20 个 PDF / DOCX / Markdown / TXT，队列后台并发学习，单个文件 30MB |
| 知识提取 | PDF 按基线重建行、按字号推断标题层级；DOCX 走 HTML 语义；自动识别中英文 |
| 章节切分 | 自动挑选最合适的标题层级（出现 ≥2 次的最浅层级）切成章节，而不是傻切字数 |
| 分类 + 章节摘要 | 8 类业务分类（产品/售后/物流/价格/技术/账号/法务/其他）；有 LLM 时生成摘要，无 LLM 时抽取式摘要 |
| 检索增强回答 | topK 召回 + 分数阈值 + 上下文长度截断，回答强制标注来源 |
| 逐字流式 | 标准 SSE（`event: meta|citations|delta|image|error|done`），15s 心跳注释帧，Nginx 不缓冲 |
| 无 Key 也能跑 | 没有 LLM Key → 抽取式回答（引用原文片段）；没有 Embedding Key → 离线哈希向量 |
| 多租户隔离 | 所有表带 `tenant_id`，向量检索把租户条件下推到数据库层，密钥分公开/机密两级 |
| 一键嵌入 | Vite IIFE 单文件 + Shadow DOM，样式与宿主页面完全互不污染 |
| 图片消息 | 访客可发图（≤5MB），点击放大、一键保存本地；文档里的插图会随回答推送 |
| 管理后台 | 上传/学习进度、文档详情（章节+分片）、检索调试台、外观与嵌入代码、会话记录 |

---

## 5 分钟跑起来

```bash
# 1. 环境：Node.js >= 20.19
node -v

# 2. 装依赖
npm install

# 3. 播种演示租户（3 份中文知识文档 + 管理员账号）
npm run seed

# 4. 一条命令起三个服务
npm run dev
```

| 地址 | 说明 |
| --- | --- |
| http://localhost:8790 | API 服务 |
| http://localhost:5173 | 演示站（含客服组件） |
| http://localhost:5174 | 管理后台 |

默认管理员：`admin@example.com` / `admin12345`（在 `.env` 里的 `ADMIN_EMAIL` / `ADMIN_PASSWORD` 改）

演示租户公开 Key：`pk_live_demo_aurora`

> 想先看效果不想起前端？`npm run build && npm start`，然后直接访问 `http://localhost:8790`（演示站）、`/admin`（后台）、`/embed/chat-widget.js`（嵌入包）。

---

## 在别人的网站上挂客服

后台「外观与嵌入」页复制一行代码，粘到对方网站 `</body>` 前即可：

```html
<script src="https://your-domain.com/embed/chat-widget.js"
        data-tenant="pk_live_xxxxxxxx"
        data-api="https://your-domain.com"
        defer></script>
```

| 属性 | 默认 | 说明 |
| --- | --- | --- |
| `data-tenant` | — | **必填**，租户公开 Key（`GET /api/settings` 可查） |
| `data-api` | 脚本自身域名 | 后端地址，跨域部署时才需要 |
| `data-locale` | `zh-CN` | `zh-CN` / `en-US`，面板内仍可随时切换 |
| `data-position` | `bottom-right` | `bottom-right` / `bottom-left` |
| `data-open` | `false` | 首次加载即展开，适合「联系我们」落地页 |
| `data-botName` | 租户名 | 覆盖标题里的机器人名字 |

也可以用 JS 控制：

```html
<script>
  AIChat.init({ tenant: 'pk_live_xxxxxxxx', position: 'bottom-left' })
  AIChat.open()    // 或 close() / toggle()
</script>
```

**样式为什么不会打架**：组件挂在 `position: fixed; z-index: 2147483000` 的宿主节点里，内部是 ShadowRoot + 内联样式，宿主页面的全局 CSS 进不来，组件的 Tailwind reset 也出不去。主题色在后台改完即时生效（以 CSS 变量注入 `--color-brand-*`）。

---

## 管理后台

路径 `/admin`（开发环境 `:5174`）。

| 页面 | 能做什么 |
| --- | --- |
| 概览 | 文档数/章节数/分片数/会话数、最近学习记录、一眼看到嵌入代码 |
| 知识文档 | 拖拽批量上传（带单文件校验与进度）、状态筛选、搜索、重学、删除 |
| 文档详情 | 分类与置信度、整体摘要、章节列表（标题/字数/摘要）、分片原文预览 |
| 检索调试台 | 输入问题看召回分片与打分，可切换「只检索」和「完整问答」两种模式 |
| 外观与嵌入 | 品牌名、欢迎语、快捷问、主题色、语言、位置、实时预览 + 复制嵌入代码 |
| 会话记录 | 会话列表 + 消息线程，含引用来源与图片 |

---

## 知识是怎么被「学会」的

`POST /api/documents/batch` 返回后，学习在后台队列里跑，进度可在后台看到：

```
10%  文件落存储（local / S3，路径 tenants/<tenantId>/docs/<docId>.<ext>）
30%  抽取：PDF(pdfjs) / DOCX(mammoth) / MD / TXT → 结构化文本块，过滤页码等版式噪声
55%  章节：挑选边界层级 → 每章带标题、层级、字数
70%  分片：按 ~800 字切分、120 字重叠，每片开头注入【章节标题】保证上下文可读
     分类：标题权重 ×3 的关键词打分；有 LLM 时再做整体分类 + 章节摘要
95%  向量化：批大小 32 调 Embedding，逐条写入向量库（payload 带 tenant_id）
100% 状态 done，前台立即可检索
```

失败会记录 `job.error` 并把文档标为 `failed`，可在后台点「重学」重跑整条链路。

---

## API 契约

### 公开接口（需 `X-Tenant-Key`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/public/config` | 品牌名、欢迎语、快捷问、位置、主题色、功能开关 |
| `POST` | `/api/public/chat` | SSE 流式问答 |
| `POST` | `/api/uploads` | 上传聊天图片，返回 `{ url }` |
| `POST` | `/api/v1/ask` | 同一套 RAG 逻辑，但汇总成一次性 JSON（给不方便处理 SSE 的接入方） |
| `GET` | `/files/*` | 文件回源（知识库源文件对外屏蔽） |
| `GET` | `/api/health` | 驱动状态；`?deep=1` 额外探测向量库与存储 |

```bash
curl -N -X POST http://localhost:8790/api/public/chat \
  -H 'Content-Type: application/json' \
  -H 'X-Tenant-Key: pk_live_demo_aurora' \
  -d '{"message":"耳机续航多久？","locale":"zh-CN"}'
```

### SSE 事件

| 事件 | 载荷 |
| --- | --- |
| `meta` | `{ conversationId, provider, locale }` |
| `citations` | `[{ documentId, documentTitle, chapterTitle, snippet, score }]` |
| `delta` | `{ text }`，逐字追加 |
| `image` | `{ url, alt }`，文档里带出的插图 |
| `error` | `{ code, message }` |
| `done` | `{ conversationId, usage }` |

断流靠 `AbortController`：客户端断开（`res.on('close')`）后生成立即中止，不会空烧 token。

### 管理接口（需 `Authorization: Bearer <token>`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/auth/login` | 邮箱密码换 token（HMAC 无状态，默认 12h） |
| `GET` | `/api/auth/me` | 当前账号 + 租户设置 + 统计 |
| `GET` | `/api/documents` | 列表（状态/关键词筛选） |
| `POST` | `/api/documents/batch` | `multipart/form-data`，字段名 `files`，最多 20 个 |
| `GET` | `/api/documents/jobs` | 学习任务与进度 |
| `GET` | `/api/documents/:id` | 详情：分类、摘要、章节 |
| `GET` | `/api/documents/:id/chunks` | 分片原文 |
| `POST` | `/api/documents/:id/relearn` | 重新学习 |
| `DELETE` | `/api/documents/:id` | 删除文档、分片与向量 |
| `GET` | `/api/conversations` · `/:id` | 会话列表与消息 |
| `GET/PATCH` | `/api/settings` | 读取/更新外观与话术；返回嵌入代码 |
| `POST` | `/api/settings/rotate-keys` | 轮换租户密钥 |
| `POST` | `/api/playground/retrieve` | 只检索，返回分片与分数 |
| `POST` | `/api/playground/chat` | 后台内完整问答（同一 SSE 协议） |

---

## 多租户与鉴权

- 每一张业务表都有 `tenant_id`，所有仓储函数强制带租户条件，**没有任何跨租户的全表查询路径**。
- 两级密钥：`pk_live_*` 公开 Key 只允许问答/配置/上传；`sk_live_*` 机密 Key 才允许写入类操作。后台可一键轮换。
- 向量检索把 `tenant_id` 作为 **payload filter 下推到 Qdrant**，不是取回来再过滤——即使召回了别人的数据也永远不会进入上下文。
- 管理员密码走 `scrypt` 加盐哈希；登录态是 HMAC-SHA256 签名的无状态 token（`v1.<payload>.<sig>`），不落库、可水平扩容。
- 公开问答接口默认 60 次/分钟/租户的固定窗口限流。

---

## 模型与向量库（都可插拔）

| 组件 | 可选值 | 未配置时的行为 |
| --- | --- | --- |
| 对话模型 | 任意 OpenAI 兼容 `/chat/completions` | **抽取式回答**：直接把命中的原文片段组织成带引用的答复 |
| Embedding | 任意 OpenAI 兼容 `/embeddings` | **离线哈希向量**（512 维 FNV bag-of-words，中英文通吃，够跑通不等于够上生产） |
| 向量库 | `qdrant` / `embedded`(SQLite BLOB) / `memory`(测试) | 自动选择：设了 `QDRANT_URL` 用 Qdrant，否则内置 |
| 文件存储 | `local` / `s3`(MinIO·R2·OSS·S3) | 自动选择：设了 `S3_BUCKET` 用 S3，否则本地 `DATA_DIR/files` |

接自己的模型（改写 `.env` 即可，代码零改动）：

```bash
LLM_BASE_URL=https://api.deepseek.com/v1
LLM_API_KEY=sk-xxx
LLM_MODEL=deepseek-chat

EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1
EMBEDDING_API_KEY=sk-xxx
EMBEDDING_MODEL=BAAI/bge-m3
EMBEDDING_DIM=1024
```

> ⚠️ 换 Embedding 模型必须换维度。维度不一致时 Qdrant 那边会直接报 `VECTOR_DIM_MISMATCH`；切换后请点「重学」让所有分片重新向量化。

---

## 目录结构

```
ai-chat/
├─ apps/
│  ├─ server/              Express + TypeScript 后端
│  │  ├─ src/config.ts     全部环境变量收口
│  │  ├─ src/db/           schema、仓储、种子数据
│  │  ├─ src/services/
│  │  │  ├─ ingest/        extract → chapters → chunker → classify → pipeline → queue
│  │  │  ├─ rag/           retriever → prompt → answer(SSE)
│  │  │  ├─ embedding/     openai / hash（可插拔）
│  │  │  ├─ vector/        qdrant / embedded / memory（可插拔）
│  │  │  └─ storage/       local / s3（可插拔）
│  │  ├─ src/routes/       public · chat · upload · documents · settings · playground…
│  │  ├─ public/samples/   演示用图片
│  │  └─ data/             SQLite + 本地文件（已 gitignore）
│  ├─ web/                 演示站（Vite + React，落地页里内嵌组件）
│  └─ admin/               管理后台 SPA（base=/admin/）
├─ packages/
│  ├─ chat-ui/             共享 UI：会话 hook、气泡、富文本、引用、i18n、主题
│  └─ widget/              嵌入包：IIFE 单文件 + Shadow DOM
├─ deploy/                 Dockerfile + docker-compose（Qdrant + MinIO + app）
└─ docs/                   截图
```

---

## 配置项

完整清单见 [`.env.example`](.env.example)，最常改的几个：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `8790` | 单端口托管全部内容 |
| `DATA_DIR` | `apps/server/data` | SQLite 与本地文件目录 |
| `AUTH_SECRET` | 开发用占位值 | **上线必须换**：`openssl rand -hex 32` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | `admin@example.com` / `admin12345` | 首次启动创建 |
| `VECTOR_DRIVER` | 自动 | `qdrant` / `embedded` |
| `STORAGE_DRIVER` | 自动 | `local` / `s3` |
| `CHUNK_SIZE` / `CHUNK_OVERLAP` | `800` / `120` | 分片粒度 |
| `RAG_TOP_K` / `RAG_MIN_SCORE` | `6` / `0.12` | 召回条数与分数门槛 |

---

## 测试

```bash
npm test            # 三个 project 全跑
npm test -- --project server   # 只跑后端
npm run typecheck   # 全部 workspace 类型检查
```

- `server`：抽取、章节、分片、分类、检索、鉴权、批量上传、SSE 事件顺序、租户隔离（supertest + 内存 SQLite）
- `ui`：富文本渲染、图片灯箱、会话 hook、组件交互（jsdom）
- `admin`：格式化工具、API 客户端、登录流程（jsdom + testing-library）

---

## 私有化部署

### 方式一：Docker Compose（推荐）

```bash
cp .env.example .env
# 至少改三个：AUTH_SECRET、ADMIN_PASSWORD、LLM_API_KEY
sed -i "s/^AUTH_SECRET=.*/AUTH_SECRET=$(openssl rand -hex 32)/" .env

docker compose -f deploy/docker-compose.yml up -d --build   # 或 npm run docker:up
curl http://localhost:8790/api/health?deep=1                # 确认各驱动都连上了
```

起来之后：

| 地址 | 说明 |
| --- | --- |
| `http://<host>:8790/admin` | 管理后台 |
| `http://<host>:8790/` | 演示站 |
| `http://<host>:8790/embed/chat-widget.js` | 嵌入包 |

compose 会一起拉起 **Qdrant**（向量）和 **MinIO**（文件），app 容器自动建桶、自动建 collection，数据落在三个命名卷里。

### 方式二：裸机 / 单容器

```bash
npm ci && npm run build && npm start     # 需要 Node >= 20.19
```

前面挂 Nginx 即可（**SSE 必须关缓冲**）：

```nginx
location / {
    proxy_pass http://127.0.0.1:8790;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;          # SSE 流式输出关键
    proxy_read_timeout 300s;
    client_max_body_size 40m;     # 知识文档上限
}
```

### 备份

只需要备份 `DATA_DIR`（默认 `apps/server/data`，容器内 `/data`）与对象存储桶。SQLite 开了 WAL，热备请用 `sqlite3 ai-chat.db ".backup backup.db"`；向量库可由「重学」完整重建。

---

## 常见问题

**Q：不配任何模型 Key 能用吗？**
能。会降级为「抽取式回答 + 离线哈希向量」：检索与引用都是真的，回答是把命中原文组织成段，不是编造。适合先验证流程，正式对外建议接上真模型。

**Q：为什么回答里没有引用？**
说明召回分数低于 `RAG_MIN_SCORE`。去后台「检索调试台」看真实打分：分数普遍很低通常意味着 Embedding 模型或维度换过但没重学。

**Q：PDF 里的表格/公式能识别吗？**
文本层能抽到，但表格结构不保真。扫描件（无文本层）目前不做 OCR，请先用外部工具转成文本或 DOCX 再上传。

**Q：换域名后嵌入包不工作了？**
用 `data-api` 指定后端地址，并把新域名加进 `CORS_ORIGIN`。

**Q：组件样式被我网站的 CSS 影响了吗？**
不会。Shadow DOM 双向隔离；唯一从外部注入的是 CSS 变量主题色。

**Q：多个客户的数据怎么隔离？**
一个客户 = 一个租户 = 一套 `pk_live_*`。表级 `tenant_id` + 向量检索条件下推，代码里没有跨租户查询的入口。

---

## 贡献指南（含 PR 流程）

欢迎 issue 与 PR。让改动「一次就能过」的几条约定：

### 1. 准备环境

```bash
node -v          # >= 20.19
npm install
npm run seed
npm run dev
```

### 2. 创建分支

```bash
git checkout -b feat/your-feature      # feat / fix / docs / chore / refactor
```

### 3. 开发约定

- TypeScript strict，ESM + NodeNext，相对导入要带 `.js` 后缀。
- 后端分层不要越界：`routes` 只做校验与响应，业务进 `services`，SQL 只出现在 `db/repo`。
- 新增可插拔驱动：实现 `services/{vector,storage,embedding}` 里的接口，再到对应 `index.ts` 注册，不要写 `if (driver === ...)` 散落各处。
- UI 文案一律走 `packages/chat-ui/src/lib/i18n`，中英文都要补，不要硬编码中文字符串。
- 多租户底线：任何新表都必须有 `tenant_id`，任何查询都必须带租户条件。
- 提交前跑 `npx prettier --write` 保持格式统一。

### 4. 提交

Conventional Commits：

```
feat(ingest): support xlsx knowledge files
fix(rag): keep citations when stream is aborted
docs(readme): clarify qdrant dimension mismatch
```

### 5. 自检

```bash
npm run typecheck && npm test && npm run build
```

### 6. 发起 Pull Request

1. push 分支到自己的 fork；
2. 对 `main` 开 PR，描述里写清 **改了什么 / 为什么 / 怎么验证**；
3. 附截图或 curl 输出（涉及 UI 或接口时）；
4. 关联相关 issue（`Closes #12`）。

### 7. PR 检查清单

- [ ] `npm run typecheck`、`npm test`、`npm run build` 全绿
- [ ] 新增逻辑有对应测试（后端用 supertest，UI 用 testing-library）
- [ ] 新增环境变量写进 `.env.example` 与 README 配置表
- [ ] 涉及多租户的改动确认过隔离边界
- [ ] 无调试代码、无 `console.log` 残留、无提交 `.env` 或 `data/`

### 报告问题

用 Issue 模板提交，请附：复现步骤、期望结果、实际结果、`node -v`、`GET /api/health?deep=1` 的输出，以及相关日志。

---

## Roadmap

- [ ] 扫描件 OCR（Tesseract）与表格结构化抽取
- [ ] 增量索引：文档更新只重建变化章节
- [ ] 回答质量反馈（👍/👎）回流到检索调参
- [ ] 多语言知识库与跨语言检索
- [ ] 租户自助注册与用量计费面板

---

## License

[MIT](LICENSE)
