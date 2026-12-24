import { NewebPayBindCardRequest } from '../src/newebpay-bind-card-request';
import { Settings } from 'luxon';

// A non-Taipei default zone, so the assertions do not depend on the host time zone.
beforeAll(() => {
  Settings.defaultZone = 'America/New_York';
  jest.useFakeTimers({ now: new Date('2026-01-01T17:30:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
});

afterAll(() => {
  Settings.defaultZone = 'system';
  jest.useRealTimers();
});

afterEach(() => jest.restoreAllMocks());

describe('NewebPay Taipei time', () => {
  it('reads bind card dates as Taipei time', () => {
    const request = new NewebPayBindCardRequest({
      id: 'order',
      memberId: 'member',
      form: {},
      gateway: { emitter: { emit: (): boolean => true } },
    } as never);

    request.bound({ PayTime: '2026-01-02 01:30:00', Exp: '2601', TokenValue: 't' } as never);

    expect(request.bindingDate?.toISOString()).toBe('2026-01-01T17:30:00.000Z');
    expect(request.expireDate?.toISOString()).toBe('2026-01-31T15:59:59.999Z');
  });
});
