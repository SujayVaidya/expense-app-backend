import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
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

/**
 * Supabase projects now default to asymmetric (ES256) signing keys, verified
 * against the project's public JWKS endpoint — there is no shared secret to
 * configure for this path, and `jose` handles fetching/caching/rotating the
 * keys itself. This is the primary verification path.
 */
const remoteJwks = createRemoteJWKSet(new URL(`${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));

/**
 * Test-only fallback: integration tests can't sign a token with Supabase's
 * private key, so `testAuth.ts` mints an HS256 token with this shared
 * secret instead. This branch is only reachable when NODE_ENV=test (set
 * exclusively by jest.setup.ts), never in dev/production — see
 * docs/development.md for legacy HS256 projects, which would also use this
 * secret-based path instead of JWKS.
 */
const hmacSecret = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);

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
    const verifyOptions = { issuer: `${env.SUPABASE_URL}/auth/v1` };
    const { payload } =
      process.env.NODE_ENV === 'test'
        ? await jwtVerify<SupabaseAccessTokenClaims>(token, hmacSecret, verifyOptions)
        : await jwtVerify<SupabaseAccessTokenClaims>(token, remoteJwks, verifyOptions);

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
