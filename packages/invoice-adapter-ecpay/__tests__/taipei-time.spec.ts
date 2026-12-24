import axios from 'axios';
import { createCipheriv } from 'crypto';
import { TaxType } from '@rytass/invoice';
import { ECPayInvoice, ECPayInvoiceGateway } from '../src';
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

const respond = (payload: Record<string, unknown>): { data: { TransCode: number; Data: string } } => {
  const cipher = createCipheriv('aes-128-cbc', 'ejCk326UnaZWKisg', 'q9jcZX8Ib9LM8wYk');
  const plain = encodeURIComponent(JSON.stringify(payload));

  return { data: { TransCode: 1, Data: cipher.update(plain, 'utf8', 'base64') + cipher.final('base64') } };
};

describe('ECPay invoice Taipei time', () => {
  it('reads list dates as Taipei time', async () => {
    jest.spyOn(axios, 'post').mockResolvedValue(
      respond({
        RtnCode: 1,
        InvoiceData: [{ IIS_Number: 'FJ20004474', IIS_Tax_Type: '1', IIS_Create_Date: '2026-01-02 01:30:00' }],
      }),
    );

    const [invoice] = await new ECPayInvoiceGateway().list({ startDate: '2026-01-01', endDate: '2026-01-31' });

    expect(invoice.issuedOn.toISOString()).toBe('2026-01-01T17:30:00.000Z');
  });

  it('writes InvoiceDate in Taipei time when voiding', async () => {
    const post = jest.spyOn(axios, 'post').mockResolvedValue(respond({ RtnCode: 1 }));
    const gateway = new ECPayInvoiceGateway();
    const encrypt = jest.spyOn(gateway as unknown as { encrypt(data: object): string }, 'encrypt');

    await gateway.void(
      new ECPayInvoice({
        items: [],
        issuedOn: new Date('2025-12-31T17:00:00Z'),
        invoiceNumber: 'FJ20004474',
        randomCode: '1234',
        orderId: 'ORDER1',
        taxType: TaxType.TAXED,
      }),
      { reason: 'test' },
    );

    expect(post).toHaveBeenCalledTimes(1);
    expect(encrypt.mock.calls[0][0]).toMatchObject({ InvoiceDate: '2026-01-01' });
  });
});
