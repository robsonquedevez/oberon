import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import type { Config } from '../config.js';

export function createAdapter(config: Config): FastifyAdapter {
  return new FastifyAdapter({ trustProxy: config.trustProxy, bodyLimit: 64 * 1024 });
}

export async function configureApp(app: NestFastifyApplication, config: Config): Promise<void> {
  await app.register(helmet);
  await app.register(cookie);
  app.enableCors({
    origin: config.webOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  });
  app.enableShutdownHooks();
}
