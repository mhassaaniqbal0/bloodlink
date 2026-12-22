import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './config/env.js';
import { LiveIoAdapter } from './live/live-io.adapter.js';

/** Settings shared by the real server and the e2e tests. */
export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  const origin = config.get('WEB_ORIGIN', { infer: true });
  app.enableCors({ origin });
  app.useWebSocketAdapter(new LiveIoAdapter(app, origin));
  return config;
}
