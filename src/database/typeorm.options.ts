import { join } from 'path';
import { DataSourceOptions } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Url } from '../urls/entities/url.entity';
import { UrlDailyClick } from '../urls/entities/url-daily-click.entity';

export const ENTITIES = [User, Url, UrlDailyClick];

/**
 * Opções do TypeORM compartilhadas entre a aplicação e a CLI de migrations.
 * O schema só muda por migration: synchronize fica sempre desligado.
 */
export function buildDataSourceOptions(params: {
  url: string;
  ssl: boolean;
  migrationsRun?: boolean;
}): DataSourceOptions {
  return {
    type: 'postgres',
    url: params.url,
    // Com SSL ligado, o certificado do servidor é verificado (sem rejectUnauthorized: false).
    ssl: params.ssl ? { rejectUnauthorized: true } : false,
    entities: ENTITIES,
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsRun: params.migrationsRun ?? false,
    synchronize: false,
  };
}
