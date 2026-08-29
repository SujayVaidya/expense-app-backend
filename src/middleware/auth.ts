import type { NextFunction, Request, Response } from 'express';
import { jwtVerify } from 'jose';
import { env } from '../config/env';
import { UnauthorizedError } from '../shared/errors/AppError';

/** Minimal claim set we rely on from a Supabase-issued access token. */
interface SupabaseAccessTokenClaims {
  sub: string;
  email?: string;
  role?: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Populated by requireAuth from the verified Supabase JWT. Never trust client-supplied user ids instead of this. */
      auth?: {
        userId: string;
        email?: string;
      };
    }
  }
}

const encodedSecret = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing bearer token');
  }
  const token = authorizationHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new UnauthorizedError('Missing bearer token');
  }
  return token;
}

/**
 * Verifies the Supabase-issued JWT on every request and attaches the
 * authenticated user id to `req.auth`. This is the ONLY source of truth for
 * "who is making this request" — route/service code must never read a user
 * id from the request body or query string.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearerToken(req.headers.authorization);
    const { payload } = await jwtVerify<SupabaseAccessTokenClaims>(token, encodedSecret, {
      issuer: `${env.SUPABASE_URL}/auth/v1`,
    });

    if (!payload.sub) {
      throw new UnauthorizedError('Token missing subject claim');
    }

    req.auth = { userId: payload.sub, email: payload.email };
    next();
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      next(error);
      return;
    }
    next(new UnauthorizedError('Invalid or expired token'));
  }
}
