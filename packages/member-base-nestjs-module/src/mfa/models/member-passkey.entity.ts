import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('member_passkeys')
export class MemberPasskeyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  @Index()
  memberId: string;

  @Column('varchar', { nullable: true })
  name: string | null;

  /** base64url */
  @Column('text')
  @Index({ unique: true })
  credentialId: string;

  /** COSE key, base64url */
  @Column('text')
  publicKey: string;

  /** Stays 0 for synced passkeys. An unsigned 32-bit value, which overflows `int`. */
  @Column('bigint', {
    // Postgres hands a bigint back as a string, and the verifier insists on a number.
    transformer: { from: (value: string | number): number => Number(value), to: (value: number): number => value },
  })
  counter: number;

  @Column('simple-array', { nullable: true })
  transports: string[] | null;

  /** 'singleDevice' (a security key) or 'multiDevice' (synced). */
  @Column('varchar')
  deviceType: string;

  @Column('boolean')
  backedUp: boolean;

  /** Model of the authenticator, for showing a name or an icon. */
  @Column('varchar')
  aaguid: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column('timestamptz', { nullable: true })
  lastUsedAt: Date | null;
}
