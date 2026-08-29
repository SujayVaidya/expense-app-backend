import { createApp } from './app';
import { env } from './config/env';
import { logger } from './shared/logging/logger';

const app = createApp();

app.listen(env.PORT, () => {
  logger.info(`API listening on port ${env.PORT} (${env.NODE_ENV})`);
});
