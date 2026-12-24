import { createHash } from 'crypto';
import { HappyCardPayment } from '../src/happy-card-payment';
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

describe('Happy Card Taipei time', () => {
  it('signs and dates requests with the Taipei day', () => {
    const data = new HappyCardPayment({ cSource: 'source', key: 'key' }).getBaseData();

    expect(data.createdate).toBe('2026-01-02T01:30:00.000');
    expect(data.check).toBe(createHash('md5').update('key?source?999999?20260102').digest('hex').toUpperCase());
  });
});
