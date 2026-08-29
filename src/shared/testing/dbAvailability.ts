import { prisma } from '../database/prisma';

let cachedAvailability: Promise<boolean> | undefined;

/**
 * Integration tests need a real Postgres database (DATABASE_URL) with
 * migrations applied. Rather than hard-failing in environments without one
 * (e.g. a sandbox with no Postgres installed), tests that depend on it call
 * this and skip themselves gracefully — see integration test files for the
 * `describe.skip` pattern. Run `npm run prisma:migrate` against a real
 * Postgres instance, then `npm test`, to actually exercise this coverage.
 */
export function isDatabaseAvailable(): Promise<boolean> {
  cachedAvailability ??= prisma.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
  return cachedAvailability;
}
