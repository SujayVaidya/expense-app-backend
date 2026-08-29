import { SignJWT } from 'jose';
import { env } from '../../config/env';

/** Mints a Supabase-shaped access token signed with the test SUPABASE_JWT_SECRET, for integration tests. */
export async function mintTestAccessToken(
  userId: string,
  email = 'test@example.com',
): Promise<string> {
  const secret = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);
  return new SignJWT({ email, role: 'authenticated' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuer(`${env.SUPABASE_URL}/auth/v1`)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(secret);
}
