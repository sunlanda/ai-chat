import type { AuthContext, Tenant } from '../types.js'

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAdmin` — identifies the signed-in console user. */
      auth?: AuthContext
      /** Set by `requireTenantKey` / `requireSecretKey` — resolved multi-tenant scope. */
      tenant?: Tenant
    }
  }
}

export {}
