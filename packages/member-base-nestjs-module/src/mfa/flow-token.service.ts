import { hkdfSync, randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { DataSource, LessThan } from 'typeorm';
import { ACCESS_TOKEN_SECRET } from '../typings/member-base.tokens';
import { MultiFactorTokenError } from '../constants/errors/base.error';
import { MEMBER_BASE_MULTI_FACTOR_OPTIONS, type MemberBaseMultiFactorOptions } from './multi-factor.options';
import { MultiFactorConsumedTokenEntity } from './models/multi-factor-consumed-token.entity';
import { onPrimary } from './on-primary';
import type { MultiFactorPurpose } from '../typings/login-gate';

export interface EnrollmentClaims {
  memberId: string;
  factorVersion: number;
  /** So that a password reset voids an enrolment somebody else had started. */
  passwordChangedAt: number | null;
  name: string | null;
  /** The session the member enrols from, or null during a login. */
  sessionId: string | null;
  /** The login challenge that allowed it, or null when signed in. */
  challengeId: string | null;
}

/** Claims per kind of token. The kind is the audience, so none passes for another. */
export interface FlowTokenClaims {
  challenge: {
    purpose: MultiFactorPurpose;
    memberId: string;
    channel: string;
    /** Methods proven before this challenge. */
    amr: readonly string[];
    passwordChangedAt: number | null;
    factorVersion: number;
    enrollmentAllowed: boolean;
    domain?: string;
    binding?: string;
    returnTo?: string;
    sessionId?: string;
  };
  'passkey-assertion': {
    challenge: string;
    /** The challenge token this answers, or null for a passwordless login. */
    challengeId: string | null;
  };
  'totp-enrollment': EnrollmentClaims & { secret: string };
  'passkey-enrollment': EnrollmentClaims & { challenge: string };
  'enrollment-proof': {
    memberId: string;
    challengeId: string;
    factorVersion: number;
    amr: readonly string[];
  };
}

export type FlowTokenKind = keyof FlowTokenClaims;

export type VerifiedFlowToken<Kind extends FlowTokenKind> = FlowTokenClaims[Kind] & { id: string; expiresAt: Date };

/** Kept past expiry, so that application hosts whose clocks disagree cannot reopen a spent token. */
const CONSUMED_RETENTION_MS = 60 * 60 * 1000;

/**
 * The short-lived tokens that hold a flow's state between two requests.
 *
 * Signed rather than stored, so an unauthenticated visitor can never make this
 * module write a row. The key is derived from the access token secret but is a
 * different one: none of these verifies as an access token.
 */
@Injectable()
export class MultiFactorFlowTokenService {
  private readonly logger = new Logger(MultiFactorFlowTokenService.name);
  private readonly key: Buffer;
  readonly expiresIn: number;

  constructor(
    @Inject(ACCESS_TOKEN_SECRET)
    accessTokenSecret: string,
    @Inject(MEMBER_BASE_MULTI_FACTOR_OPTIONS)
    options: MemberBaseMultiFactorOptions,
    @Inject(DataSource)
    private readonly dataSource: DataSource,
  ) {
    this.key = Buffer.from(hkdfSync('sha256', accessTokenSecret, '', 'member-base/multi-factor-flow', 32));
    this.expiresIn = options.challengeExpiration ?? 300;
  }

  sign<Kind extends FlowTokenKind>(kind: Kind, claims: FlowTokenClaims[Kind]): string {
    return jwt.sign({ ...claims }, this.key, {
      algorithm: 'HS256',
      audience: `member-base:${kind}`,
      expiresIn: this.expiresIn,
      jwtid: randomUUID(),
    });
  }

  verify<Kind extends FlowTokenKind>(kind: Kind, token: unknown): VerifiedFlowToken<Kind> {
    if (typeof token !== 'string') throw new MultiFactorTokenError();

    try {
      const { jti, exp, ...claims } = jwt.verify(token, this.key, {
        algorithms: ['HS256'],
        audience: `member-base:${kind}`,
      }) as jwt.JwtPayload;

      return { ...claims, id: jti, expiresAt: new Date(Number(exp) * 1000) } as unknown as VerifiedFlowToken<Kind>;
    } catch {
      throw new MultiFactorTokenError();
    }
  }

  /**
   * Spend a token. The primary key lets exactly one caller through.
   *
   * A plain insert: "insert or ignore" does not say, on every driver, which of
   * the two it did.
   */
  async consume(token: { id: string; expiresAt: Date }): Promise<void> {
    const repo = this.dataSource.getRepository(MultiFactorConsumedTokenEntity);

    try {
      await repo.insert({ tokenId: token.id, expiresAt: token.expiresAt });
    } catch (error) {
      const spent = await onPrimary(this.dataSource, manager =>
        manager.existsBy(MultiFactorConsumedTokenEntity, { tokenId: token.id }),
      );

      throw spent ? new MultiFactorTokenError() : error;
    }

    await repo.delete({ expiresAt: LessThan(new Date(Date.now() - CONSUMED_RETENTION_MS)) }).catch((error: unknown) => {
      this.logger.warn(`Could not purge consumed tokens: ${error instanceof Error ? error.message : error}`);
    });
  }
}
