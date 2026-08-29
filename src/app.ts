import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './shared/logging/logger';
import { requireAuth } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { accountsRouter } from './modules/accounts/accounts.controller';
import { categoriesRouter } from './modules/categories/categories.controller';
import { transactionsRouter } from './modules/transactions/transactions.controller';
import { creditCardsRouter } from './modules/credit-cards/creditCards.controller';
import { loansRouter } from './modules/loans/loans.controller';
import { dashboardRouter } from './modules/dashboard/dashboard.controller';

export function createApp() {
  const app = express();

  // BigInt-valued money fields are serialized as decimal strings in every
  // JSON response — see docs/financial-rules.md. This is the one place that
  // rule is applied, so route/service code never has to think about it.
  app.set('json replacer', (_key: string, value: unknown) =>
    typeof value === 'bigint' ? value.toString() : value,
  );

  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json());
  app.use(pinoHttp({ logger }));

  // Generous general limiter — this is a single-user app, the goal is only
  // to blunt accidental retry storms or credential-stuffing style abuse of
  // the auth-protected API, not to shape legitimate traffic.
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 600,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get('/health', (_req, res) => {
    res.status(200).json({ data: { status: 'ok' } });
  });

  const apiRouter = express.Router();
  apiRouter.use(requireAuth);
  apiRouter.use('/accounts', accountsRouter);
  apiRouter.use('/categories', categoriesRouter);
  apiRouter.use('/transactions', transactionsRouter);
  apiRouter.use('/credit-cards', creditCardsRouter);
  apiRouter.use('/loans', loansRouter);
  apiRouter.use('/dashboard', dashboardRouter);
  app.use('/api', apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
