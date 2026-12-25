import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('member_recovery_codes')
export class MemberRecoveryCodeEntity {
  @PrimaryColumn('uuid')
  memberId: string;

  /** SHA-256. The codes carry 80 random bits, so a slow hash would add nothing. */
  @PrimaryColumn('varchar', { length: 64 })
  codeHash: string;

  @Column('timestamptz', { nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
