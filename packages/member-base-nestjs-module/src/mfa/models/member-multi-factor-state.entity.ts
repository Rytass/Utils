import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('member_multi_factor_states')
export class MemberMultiFactorStateEntity {
  @PrimaryColumn('uuid')
  memberId: string;

  /**
   * Moves on every change to the member's factors. Challenges and enrolments
   * name the version they were issued under, so a change voids what is in
   * flight and two concurrent enrolments cannot both go through.
   */
  @Column('int', { default: 0 })
  factorVersion: number;

  /** Wrong codes since the last success. */
  @Column('int', { default: 0 })
  failedAttempts: number;

  @Column('timestamptz', { nullable: true })
  lockedUntil: Date | null;
}
