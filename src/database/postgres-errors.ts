import { QueryFailedError } from 'typeorm';

const UNIQUE_VIOLATION = '23505';

/** true quando o erro do Postgres é de violação de índice único (ex.: código ou e-mail repetido). */
export function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = (
    error as QueryFailedError & { driverError?: { code?: string } }
  ).driverError;
  return driverError?.code === UNIQUE_VIOLATION;
}
