/** Tenant key used by the demo. Override with VITE_TENANT_KEY in `.env`. */
export const TenantKey = (import.meta.env.VITE_TENANT_KEY as string | undefined) || 'pk_live_demo_aurora'

/** API origin for the demo widget. Empty string = same origin (Vite proxy in dev). */
export const ApiBase = (import.meta.env.VITE_API_BASE as string | undefined) || ''
