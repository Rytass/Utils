import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** An authenticator app. Only written once its first code has been confirmed. */
@Entity('member_totp_credentials')
export class MemberTotpCredentialEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  memberId: string;

  @Column('varchar', { nullable: true })
  name: string | null;

  /** Encrypted; see `encryptionKey`. */
  @Column('text')
  secret: string;

  /** The 30-second step of the last accepted code. Nothing at or before it is accepted again. */
  @Column('int')
  lastUsedStep: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column('timestamptz', { nullable: true })
  lastUsedAt: Date | null;
}
