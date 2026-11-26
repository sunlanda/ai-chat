import cors from 'cors'
import express, { type Express } from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { config, hasEmbeddingApi, hasLlm } from './config.js'
import { getDb } from './db/index.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import { askRouter } from './routes/ask.js'
import { authRouter } from './routes/auth.js'
import { chatRouter } from './routes/chat.js'
import { conversationsRouter } from './routes/conversations.js'
import { documentsRouter } from './routes/documents.js'
import { filesRouter } from './routes/files.js'
import { playgroundRouter } from './routes/playground.js'
import { publicRouter } from './routes/public.js'
import { settingsRouter } from './routes/settings.js'
import { uploadRouter } from './routes/upload.js'
import { getEmbeddingModel } from './services/embedding/index.js'
import { getStorage } from './services/storage/index.js'
import { getVectorStore } from './services/vector/index.js'

const ensureDirs = (): void => {
  for (const dir of [config.dataDir, config.paths.uploadDir, config.storage.localDir]) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

const sendWidgetBundle = (_req: express.Request, res: express.Response): void => {
  const bundle = path.join(config.paths.widgetDistDir, 'chat-widget.js')
  if (!fs.existsSync(bundle)) {
    res.status(503).type('text/plain').send(
      'Widget bundle not built yet. Run `npm run build:widget` (or `npm run build`).',
    )
    return
  }
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cache-Control', 'public, max-age=300')
  res.sendFile(bundle)
}

/**
 * The whole HTTP surface, in one place:
 *
 *   public (tenant key)   /api/public/config · /api/public/chat · /api/uploads
 *   console (bearer)      /api/auth · /api/documents · /api/playground · /api/settings · /api/conversations
 *   server-to-server      /api/v1/ask (secret key)
 *   static                /embed/chat-widget.js · /files/* · /admin · / (demo site)
 */
export function createApp(): Express {
  ensureDirs()
  getDb()

  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', true)

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((item) => item.trim()),
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-Key', 'X-Secret-Key'],
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    }),
  )
  app.use(express.json({ limit: '2mb' }))
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    if (config.isProd) res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    next()
  })

  app.get('/api/health', async (req, res) => {
    const wantDeep = req.query.deep === '1'
    res.json({
      status: 'ok',
      uptime: Math.round(process.uptime()),
      env: config.env,
      providers: {
        llm: hasLlm() ? config.llm.model : 'extractive-fallback',
        embedding: getEmbeddingModel().id,
        vector: getVectorStore().kind,
        storage: getStorage().kind,
      },
      ...(wantDeep ? { vectorHealthy: await getVectorStore().health() } : {}),
    })
  })

  // --- public surface (embedded widget) -------------------------------------
  app.use('/api/public', publicRouter)
  app.use('/api/public/chat', chatRouter)
  app.use('/api/chat', chatRouter) // v1 compatibility
  app.use('/api/uploads', uploadRouter)
  app.use('/api/upload', uploadRouter) // v1 compatibility

  // --- server-to-server -----------------------------------------------------
  app.use('/api/v1', askRouter)

  // --- console --------------------------------------------------------------
  app.use('/api/auth', authRouter)
  app.use('/api/documents', documentsRouter)
  app.use('/api/conversations', conversationsRouter)
  app.use('/api/playground', playgroundRouter)
  app.use('/api/settings', settingsRouter)

  // --- static ---------------------------------------------------------------
  app.use('/files', filesRouter)
  app.use('/samples', express.static(path.join(config.paths.publicDir, 'samples'), { index: false, maxAge: '7d' }))
  app.get('/embed/chat-widget.js', sendWidgetBundle)
  app.use('/embed', express.static(path.join(config.paths.publicDir, 'embed'), { index: false }))

  const adminIndex = path.join(config.paths.adminDistDir, 'index.html')
  if (fs.existsSync(adminIndex)) {
    // `/admin` (no slash) would break the relative asset URLs baked into the
    // SPA, so normalise it first. `index.html` is served explicitly (not via
    // the static `index` option) to keep it out of the 1h asset cache.
    // Express matches `/admin` and `/admin/` with the same route (non-strict
    // routing), so the redirect is decided from the raw path. Serving
    // index.html explicitly keeps it out of the 1h asset cache.
    app.get('/admin', (req, res) => {
      if (!req.path.endsWith('/')) {
        res.redirect(301, '/admin/')
        return
      }
      res.sendFile(adminIndex)
    })
    app.use('/admin', express.static(config.paths.adminDistDir, { index: false, maxAge: '1h' }))
    app.get('/admin/*', (_req, res) => res.sendFile(adminIndex))
  }

  const webIndex = path.join(config.paths.webDistDir, 'index.html')
  if (fs.existsSync(webIndex)) {
    app.use(express.static(config.paths.webDistDir, { index: false }))
    app.get('*', (req, res, next) => {
      const reserved = ['/api/', '/files/', '/samples/', '/embed/', '/admin']
      if (reserved.some((prefix) => req.path.startsWith(prefix))) {
        next()
        return
      }
      res.sendFile(webIndex)
    })
  }

  app.use(notFound)
  app.use(errorHandler)

  return app
}
