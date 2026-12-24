import { type DynamicModule, Global, Module } from '@nestjs/common';
import { Database } from './database.js';

@Global()
@Module({})
export class DatabaseModule {
  static with(databaseUrl: string): DynamicModule {
    return {
      module: DatabaseModule,
      providers: [{ provide: Database, useFactory: () => new Database(databaseUrl) }],
      exports: [Database],
    };
  }
}
