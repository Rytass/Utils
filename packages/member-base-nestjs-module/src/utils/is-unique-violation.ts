/** PostgreSQL / CockroachDB, MySQL / MariaDB, SQLite, Oracle and SQL Server, in that order. */
const UNIQUE_VIOLATION_CODES: readonly unknown[] = [
  '23505',
  'ER_DUP_ENTRY',
  'SQLITE_CONSTRAINT_UNIQUE',
  'ORA-00001',
  2601,
  2627,
];

/** What PostgreSQL and other SQLSTATE databases report; says exactly what went wrong. */
const SQLSTATE_RE = /^[0-9A-Z]{5}$/;

const codeOf = (error: unknown): unknown => (error as { code?: unknown } | null | undefined)?.code;

/**
 * Whether a write failed because a unique index already holds the value.
 *
 * By the driver's code first: the message is written in the language the
 * server is set to (`lc_messages`), so it cannot be relied on alone.
 */
export const isUniqueViolation = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;

  const { code, number, message, driverError } = error as {
    code?: unknown;
    number?: unknown;
    message?: unknown;
    driverError?: unknown;
  };

  return (
    [code, number].some(value => UNIQUE_VIOLATION_CODES.includes(value)) ||
    (typeof message === 'string' &&
      /unique/i.test(message) &&
      ![code, codeOf(driverError)].some(value => typeof value === 'string' && SQLSTATE_RE.test(value))) ||
    (driverError !== error && isUniqueViolation(driverError))
  );
};
