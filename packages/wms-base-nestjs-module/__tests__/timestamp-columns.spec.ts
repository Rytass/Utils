import { getMetadataArgsStorage } from 'typeorm';
import '../src';

const WITHOUT_TIME_ZONE: unknown[] = [Date, 'timestamp', 'timestamp without time zone'];

const label = (column: { target: unknown; propertyName: string }): string =>
  `${(column.target as { name: string }).name}.${column.propertyName}`;

describe('timestamp columns', () => {
  const { columns } = getMetadataArgsStorage();

  it('should store every create, update and delete date as timestamptz', () => {
    const types = columns
      .filter(column => ['createDate', 'updateDate', 'deleteDate'].includes(column.mode))
      .map(column => [label(column), column.options.type]);

    expect(Object.fromEntries(types)).toEqual({
      'LocationEntity.createdAt': 'timestamptz',
      'LocationEntity.updatedAt': 'timestamptz',
      'LocationEntity.deletedAt': 'timestamptz',
      'MaterialEntity.createdAt': 'timestamptz',
      'MaterialEntity.updatedAt': 'timestamptz',
      'MaterialEntity.deletedAt': 'timestamptz',
      'StockEntity.createdAt': 'timestamptz',
      'WarehouseMapEntity.createdAt': 'timestamptz',
      'WarehouseMapEntity.updatedAt': 'timestamptz',
    });
  });

  // `@Column() x: Date` without a type is recorded as the Date constructor and becomes `timestamp`.
  it('should have no other column without a time zone', () => {
    expect(columns.filter(column => WITHOUT_TIME_ZONE.includes(column.options.type)).map(label)).toEqual([]);
  });
});
