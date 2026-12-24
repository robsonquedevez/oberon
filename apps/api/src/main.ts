import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import { loadConfig } from './shared/infrastructure/config.js';
import { configureApp, createAdapter } from './shared/infrastructure/http/configure-app.js';

const config = loadConfig(process.env);
const app = await NestFactory.create<NestFastifyApplication>(
  AppModule.with(config),
  createAdapter(config),
);
await configureApp(app, config);
await app.listen(config.port, '0.0.0.0');
