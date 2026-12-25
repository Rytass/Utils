/**
 * TypeORM drops an `undefined` or `null` condition from a `where` by default,
 * so `findOne({ where: { id: undefined } })` answers with whichever row comes
 * first. Every single-row lookup by a caller supplied key checks this first.
 */
export const isMissing = (value: unknown): value is null | undefined => value === undefined || value === null;
