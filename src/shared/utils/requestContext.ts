import type { Request } from 'express';
import { UnauthorizedError, ValidationError } from '../errors/AppError';

/**
 * Returns the authenticated Supabase user id for this request. Every
 * repository/service call that touches user-owned data must use this value
 * — never a userId taken from req.body/req.query/req.params.
 */
export function getAuthenticatedUserId(req: Request): string {
  if (!req.auth?.userId) {
    throw new UnauthorizedError();
  }
  return req.auth.userId;
}

/** Reads a required :param from the route — Express guarantees it exists once the route matched. */
export function requireRouteParam(req: Request, name: string): string {
  const value = req.params[name];
  if (!value) {
    throw new ValidationError(`Missing required route parameter: ${name}`);
  }
  return value;
}
