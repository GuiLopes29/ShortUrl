import * as Joi from 'joi';

/**
 * Validação das variáveis de ambiente na subida da aplicação.
 * Se algo obrigatório faltar ou vier inválido, a API não sobe (falha cedo, com mensagem clara).
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),
  DATABASE_SSL: Joi.boolean().default(false),
  DB_MIGRATIONS_RUN: Joi.boolean().default(false),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .required(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('1h'),
  PUBLIC_BASE_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .default('http://localhost:3000'),
  LINK_DEFAULT_TTL_DAYS: Joi.number().integer().min(1).max(3650).default(120),
  TRUST_PROXY: Joi.boolean().default(false),
});

export interface EnvVars {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  DATABASE_SSL: boolean;
  DB_MIGRATIONS_RUN: boolean;
  REDIS_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  PUBLIC_BASE_URL: string;
  LINK_DEFAULT_TTL_DAYS: number;
  TRUST_PROXY: boolean;
}
