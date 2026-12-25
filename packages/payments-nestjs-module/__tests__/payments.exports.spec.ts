import { Inject, Injectable, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PaymentGateway } from '@rytass/payments';
import { PaymentsModule } from '../src/payments.module';
import { PAYMENTS_GATEWAY } from '../src/typings/symbol';

jest.mock('@rytass/member-base-nestjs-module', () => ({
  IsPublic: () => (): void => {},
}));

@Injectable()
class Consumer {
  constructor(@Inject(PAYMENTS_GATEWAY) readonly gateway: PaymentGateway) {}
}

@Module({ providers: [Consumer], exports: [Consumer] })
class FeatureModule {}

describe('PaymentsModule exports', () => {
  const paymentGateway = {} as PaymentGateway;

  it.each([
    ['forRoot', PaymentsModule.forRoot({ paymentGateway })],
    ['forRootAsync', PaymentsModule.forRootAsync({ useFactory: () => ({ paymentGateway }) })],
  ])('makes PAYMENTS_GATEWAY injectable in other modules with %s', async (_name, paymentsModule) => {
    const moduleRef = await Test.createTestingModule({ imports: [paymentsModule, FeatureModule] }).compile();

    expect(moduleRef.get(Consumer).gateway).toBe(paymentGateway);
  });
});
