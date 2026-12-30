import { getMetadataArgsStorage } from 'typeorm';
import '../src';
import '../src/mfa';
import '../src/oidc/models/oidc-client.entity';
import '../src/oidc/models/oidc-payload.entity';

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
      'BaseMemberEntity.createdAt': 'timestamptz',
      'BaseMemberEntity.updatedAt': 'timestamptz',
      'BaseMemberEntity.deletedAt': 'timestamptz',
      'MemberLoginLogEntity.createdAt': 'timestamptz',
      'MemberPasswordHistoryEntity.createdAt': 'timestamptz',
      'MemberSessionEntity.createdAt': 'timestamptz',
      'MemberTotpCredentialEntity.createdAt': 'timestamptz',
      'MemberPasskeyEntity.createdAt': 'timestamptz',
      'MemberRecoveryCodeEntity.createdAt': 'timestamptz',
      'OidcClientEntity.createdAt': 'timestamptz',
      'OidcClientEntity.updatedAt': 'timestamptz',
      'OidcClientEntity.deletedAt': 'timestamptz',
    });
  });

  // `@Column() x: Date` without a type is recorded as the Date constructor and becomes `timestamp`.
  it('should have no other column without a time zone', () => {
    expect(columns.filter(column => WITHOUT_TIME_ZONE.includes(column.options.type)).map(label)).toEqual([]);
  });
});
