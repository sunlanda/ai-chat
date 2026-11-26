/** An error that maps to a well defined HTTP response. */
export class AppError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export const badRequest = (code: string, message: string): AppError =>
  new AppError(400, code, message)

export const isAppError = (error: unknown): error is AppError => error instanceof AppError
