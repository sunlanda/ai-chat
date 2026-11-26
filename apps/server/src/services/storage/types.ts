export interface StorageDriver {
  readonly kind: 'local' | 's3'
  /** Persist an object. Keys look like `tenants/<tenantId>/docs/<id>.pdf`. */
  put(key: string, body: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<Buffer>
  delete(key: string): Promise<void>
  /** Public URL the browser can load (served by the app, works for local and S3 alike). */
  publicUrl(key: string): string
}
