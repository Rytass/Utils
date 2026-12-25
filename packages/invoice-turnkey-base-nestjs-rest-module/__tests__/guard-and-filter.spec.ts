import type { ArgumentsHost, ExecutionContext } from '@nestjs/common';
import {
  TurnkeyPrintError,
  TurnkeyPrintErrorCode,
  TurnkeyValidationCode,
  TurnkeyValidationError,
} from '@rytass/invoice-turnkey-base-nestjs-module';
import { createCompanyAccessGuard } from '../src/turnkey-company-access.guard';
import { TurnkeyExceptionFilter } from '../src/turnkey-exception.filter';
import type { TurnkeyRouteAccess } from '../src/turnkey-rest.options';

const contextFor = (companyTaxId: unknown): ExecutionContext =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ params: { companyTaxId } }) }),
  }) as unknown as ExecutionContext;

const activate = (access: TurnkeyRouteAccess, companyTaxId: unknown): Promise<unknown> =>
  Promise.resolve(new (createCompanyAccessGuard(access))().canActivate(contextFor(companyTaxId)));

describe('company access guard', () => {
  it('denies by default, on refusal, and on a malformed tax id even with allowAllCompanies', async () => {
    await expect(activate({}, '12345675')).rejects.toMatchObject({ status: 403 });
    await expect(activate({ canAccessCompany: async (): Promise<boolean> => false }, '12345675')).rejects.toMatchObject(
      { status: 403 },
    );

    await expect(activate({ allowAllCompanies: true }, '1234567')).rejects.toMatchObject({ status: 403 });
    await expect(activate({ allowAllCompanies: true }, undefined)).rejects.toMatchObject({ status: 403 });
  });

  it('allows the companies the rule accepts', async () => {
    await expect(
      activate({ canAccessCompany: async (_request, taxId): Promise<boolean> => taxId === '12345675' }, '12345675'),
    ).resolves.toBe(true);
  });
});

describe('TurnkeyExceptionFilter', () => {
  const statusOf = (exception: TurnkeyValidationError | TurnkeyPrintError): number => {
    const status = jest.fn((_code: number): { json: jest.Mock } => ({ json: jest.fn() }));

    new TurnkeyExceptionFilter().catch(exception, {
      switchToHttp: (): unknown => ({ getResponse: (): unknown => ({ status }) }),
    } as unknown as ArgumentsHost);

    return status.mock.calls[0][0];
  };

  const validation = (code: TurnkeyValidationCode): TurnkeyValidationError =>
    new TurnkeyValidationError([{ code, message: 'm' }]);

  it('maps validation and print errors to HTTP statuses', () => {
    expect(statusOf(validation(TurnkeyValidationCode.SUBMISSION_NOT_FOUND))).toBe(404);
    expect(statusOf(validation(TurnkeyValidationCode.EXTERNAL_ID_CONFLICT))).toBe(409);
    expect(statusOf(validation(TurnkeyValidationCode.INVALID_STATE))).toBe(422);
    expect(statusOf(new TurnkeyPrintError(TurnkeyPrintErrorCode.RENDERER_UNAVAILABLE, 'm'))).toBe(501);
  });
});
