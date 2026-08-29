// Ensures env.ts's Zod validation always has something to work with when
// running tests, even if the developer has no .env file yet. Real
// integration tests additionally need DATABASE_URL to point at a real,
// migrated Postgres database — see src/shared/testing/dbAvailability.ts.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://user:password@localhost:5432/expense_app_test?schema=public';
process.env.SUPABASE_URL ??= 'https://test-project.supabase.co';
process.env.SUPABASE_JWT_SECRET ??= 'test-jwt-secret-do-not-use-in-production';
process.env.CORS_ORIGINS ??= 'http://localhost:5173';
