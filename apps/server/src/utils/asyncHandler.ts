import type { NextFunction, Request, RequestHandler, Response } from 'express'

/** Express 4 does not forward rejected promises — wrap every async handler. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    void fn(req, res, next).catch(next)
  }
