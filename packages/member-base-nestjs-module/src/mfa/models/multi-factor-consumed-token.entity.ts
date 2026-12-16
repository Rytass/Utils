import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * Challenges that were answered, kept until they would have expired anyway.
 *
 * Written only on success, so nobody can fill it without being a member.
 */
@Entity('member_multi_factor_consumed_tokens')
export class MultiFactorConsumedTokenEntity {
  @PrimaryColumn('uuid')
  tokenId: string;

  @Column('timestamptz')
  @Index()
  expiresAt: Date;
}
