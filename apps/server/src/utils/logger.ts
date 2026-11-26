const stamp = (): string => new Date().toISOString().slice(11, 19)

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    console.log(`[${stamp()}] INFO  ${message}`, meta ?? '')
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    console.warn(`[${stamp()}] WARN  ${message}`, meta ?? '')
  },
  error(message: string, meta?: Record<string, unknown>): void {
    console.error(`[${stamp()}] ERROR ${message}`, meta ?? '')
  },
}
