import 'dotenv/config';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './typeorm.options';

/** DataSource usado pela CLI do TypeORM (migration:run, migration:generate). */
export default new DataSource(
  buildDataSourceOptions({
    url: process.env.DATABASE_URL ?? '',
    ssl: process.env.DATABASE_SSL === 'true',
  }),
);
