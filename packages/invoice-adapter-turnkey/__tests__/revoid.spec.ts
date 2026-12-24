/**
 * @jest-environment node
 */

import axios, { AxiosResponse } from 'axios';
import { TurnkeyInvoice, TurnkeyInvoiceGateway } from '../src';
import { BASE_URL, httpError, invoiceAwareGet, invoiceResponse, okResponse } from './helpers';

const replayed = <T>(data: T): AxiosResponse<T> => ({
  ...okResponse(data),
  headers: { 'idempotent-replayed': 'true' },
});

const submission = (status: string): Record<string, string> => ({ id: 'sub-1', messageType: 'F0501', status });

describe('void after the platform rejected a previous void', () => {
  const post = jest.spyOn(axios, 'post');
  const get = jest.spyOn(axios, 'get');
  const gateway = new TurnkeyInvoiceGateway({ baseUrl: BASE_URL, companyTaxId: '12345675' });

  const loadInvoice = async (): Promise<TurnkeyInvoice> => {
    get.mockResolvedValueOnce(okResponse(invoiceResponse(), 200));

    return gateway.query({ invoiceNumber: 'AB12345678' });
  };

  const submissionsAre = (rows: unknown[]): void => {
    get.mockImplementation(url =>
      url.endsWith('/submissions') ? Promise.resolve(okResponse(rows)) : invoiceAwareGet(url),
    );
  };

  const keys = (): unknown[] => post.mock.calls.map(call => call[2]?.headers?.['Idempotency-Key']);

  beforeEach(() => {
    post.mockReset();
    get.mockReset();
    get.mockImplementation(invoiceAwareGet);
  });

  afterAll(() => {
    post.mockRestore();
    get.mockRestore();
  });

  it('sends a new void when the replayed one had been rejected', async () => {
    const invoice = await loadInvoice();

    submissionsAre([submission('REJECTED')]);
    post
      .mockResolvedValueOnce(replayed(invoiceResponse()))
      .mockResolvedValueOnce(okResponse(invoiceResponse({ status: 'VOIDED' })));

    const result = await gateway.void(invoice, { reason: 'r' });

    expect(keys()).toEqual(['void:AB12345678', 'void:AB12345678:sub-1']);
    expect(result.turnkeyStatus).toBe('VOIDED');
  });

  it('sends a new void when a changed reason conflicts with the rejected one', async () => {
    const invoice = await loadInvoice();

    submissionsAre([submission('FAILED')]);
    post
      .mockRejectedValueOnce(httpError(409, { code: 'IDEMPOTENCY_KEY_REUSED', message: 'reused' }))
      .mockResolvedValueOnce(okResponse(invoiceResponse({ status: 'VOIDED' })));

    await gateway.void(invoice, { reason: 'other' });

    expect(keys()).toEqual(['void:AB12345678', 'void:AB12345678:sub-1']);
  });

  it('keeps the replay while the void is still pending, and the conflict error when nothing was rejected', async () => {
    const invoice = await loadInvoice();

    submissionsAre([submission('WRITTEN')]);
    post.mockResolvedValueOnce(replayed(invoiceResponse()));
    await gateway.void(invoice, { reason: 'r' });
    expect(post).toHaveBeenCalledTimes(1);

    post.mockRejectedValueOnce(httpError(409, { code: 'IDEMPOTENCY_KEY_REUSED', message: 'reused' }));
    await expect(gateway.void(invoice, { reason: 'other' })).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });
});
