import { PrismaClient } from '@prisma/client';

// A single shared Prisma client for the process. Prisma manages its own
// connection pool internally, so one instance should be reused across the
// app rather than instantiated per-request.
export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});
