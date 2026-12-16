import { applyDecorators, CanActivate, ExecutionContext, Injectable, SetMetadata, UseGuards } from '@nestjs/common';
import { MissingAccessTokenError, MultiFactorStepUpRequiredError } from '../constants/errors/base.error';
import { currentEpochSeconds } from '../utils/current-epoch-seconds';
import { getRequestFromContext } from '../utils/get-request-from-context';

const REQUIRE_MULTI_FACTOR = 'MEMBER_BASE_REQUIRE_MULTI_FACTOR';

export interface RequireMultiFactorOptions {
  /** Seconds since the member last authenticated. default: any age. */
  maxAge?: number;
}

/**
 * Runs after the global guard, which is what verified the token and put its
 * payload on the request — also when `enableGlobalGuard` is off.
 */
@Injectable()
export class MultiFactorGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const payload = getRequestFromContext(context).payload;

    if (!payload) throw new MissingAccessTokenError();

    if (!Array.isArray(payload.amr) || !payload.amr.includes('mfa')) throw new MultiFactorStepUpRequiredError();

    const { maxAge } = (Reflect.getMetadata(REQUIRE_MULTI_FACTOR, context.getHandler()) ??
      {}) as RequireMultiFactorOptions;

    if (maxAge === undefined) return true;

    // A token that does not say when is treated as too long ago.
    if (typeof payload.authTime !== 'number' || payload.authTime < currentEpochSeconds() - maxAge) {
      throw new MultiFactorStepUpRequiredError();
    }

    return true;
  }
}

/**
 * Only for a session that passed a second factor, recently if `maxAge` says so.
 *
 * Adds to `@Authenticated()` or `@AllowActions()`, replaces neither. Answers 403
 * with code 137, upon which the client runs a step-up and tries again.
 */
export const RequireMultiFactor = (options: RequireMultiFactorOptions = {}): MethodDecorator =>
  applyDecorators(SetMetadata(REQUIRE_MULTI_FACTOR, options), UseGuards(MultiFactorGuard));
