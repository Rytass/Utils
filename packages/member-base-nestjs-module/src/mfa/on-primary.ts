import type { DataSource, EntityManager } from 'typeorm';

/**
 * Read from the primary.
 *
 * Whether a member has a second factor is asked right after it may have been
 * enrolled; a replica a moment behind would answer no and let the login pass.
 */
export const onPrimary = async <T>(
  dataSource: DataSource,
  read: (manager: EntityManager) => Promise<T>,
): Promise<T> => {
  const runner = dataSource.createQueryRunner('master');

  try {
    return await read(runner.manager);
  } finally {
    await runner.release();
  }
};

/** How many rows a write touched. Every decision here rests on it, so a driver that will not say is refused. */
export const affectedRows = (result: { affected?: number | null }): number => {
  if (typeof result.affected !== 'number') {
    throw new Error(
      '[MemberBase] The database driver did not report how many rows an update affected, ' +
        'so a second factor cannot be verified safely.',
    );
  }

  return result.affected;
};
