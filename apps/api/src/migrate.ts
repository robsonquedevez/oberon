import { migrateDatabase } from './shared/infrastructure/migrate-database.js';

const url = process.env['MIGRATION_DATABASE_URL'];
if (!url) throw new Error('Defina MIGRATION_DATABASE_URL com o usuário dono do banco.');
await migrateDatabase(url);
console.log('Migrações aplicadas.');
