import { envValidationSchema } from './env.validation';

const valid = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/shorturl',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SECRET: 'x'.repeat(32),
};

describe('envValidationSchema', () => {
  it('applies defaults', () => {
    const result = envValidationSchema.validate(valid);

    expect(result.error).toBeUndefined();
    expect(result.value as Record<string, unknown>).toMatchObject({
      PORT: 3000,
      LINK_DEFAULT_TTL_DAYS: 120,
      DATABASE_SSL: false,
    });
  });

  it('refuses a short JWT secret', () => {
    const { error } = envValidationSchema.validate({
      ...valid,
      JWT_SECRET: 'secret',
    });

    expect(error?.message).toContain('JWT_SECRET');
  });

  it('requires the database and Redis URLs', () => {
    const { error } = envValidationSchema.validate(
      { JWT_SECRET: valid.JWT_SECRET },
      { abortEarly: false },
    );

    expect(error?.message).toContain('DATABASE_URL');
    expect(error?.message).toContain('REDIS_URL');
  });
});
