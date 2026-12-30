/**
 * @jest-environment node
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Every8DDeliveryStatus, Every8DRequestError, SMSServiceEvery8D } from '../src';

const BATCH_ID = 'f370a403-df23-4122-a7e6-261563a071cd';

interface Received {
  readonly path: string | undefined;
  readonly params: Record<string, string>;
}

/** A real HTTP server: how axios treats a body and a timeout is part of what is tested. */
describe('SMSServiceEvery8D queries', () => {
  let server: Server;
  let service: SMSServiceEvery8D;
  let baseUrl: string;
  let received: readonly Received[] = [];
  let answer: string | null = null;

  beforeAll(async () => {
    server = createServer((request: IncomingMessage, response: ServerResponse): void => {
      const chunks: Buffer[] = [];

      request.on('data', (chunk: Buffer) => chunks.push(chunk));
      request.on('end', () => {
        received = [
          ...received,
          {
            path: request.url,
            params: Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString())),
          },
        ];

        if (answer !== null) response.end(answer);
      });
    });

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));

    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    service = new SMSServiceEvery8D({ username: 'user', password: 'pass', baseUrl });
  });

  beforeEach(() => {
    received = [];
    answer = null;
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });

  describe('timeout', () => {
    it('should give up on a server that never answers', async () => {
      const impatient = new SMSServiceEvery8D({ username: 'user', password: 'pass', baseUrl, timeout: 50 });

      await expect(impatient.send({ mobile: '0987654321', text: 'hi' })).rejects.toMatchObject({
        code: 'ECONNABORTED',
      });

      await expect(impatient.getCredit()).rejects.toMatchObject({ code: 'ECONNABORTED' });
    });

    it.each([-1, 1.5, Number.NaN, Infinity, 2_147_483_648])('should refuse a timeout of %s', timeout => {
      expect(() => new SMSServiceEvery8D({ username: 'user', password: 'pass', timeout })).toThrow('timeout');
    });
  });

  describe('getCredit', () => {
    it('should return the balance as a number', async () => {
      answer = '1000.00';

      await expect(service.getCredit()).resolves.toBe(1000);
      expect(received).toEqual([{ path: '/API21/HTTP/GetCredit.ashx', params: { UID: 'user', PWD: 'pass' } }]);
    });

    it('should reject with the code and message Every8D gives', async () => {
      answer = '-99,發生不明錯誤';

      const error = await service.getCredit().catch((reason: unknown) => reason);

      expect(error).toBeInstanceOf(Every8DRequestError);
      expect(error).toMatchObject({ code: -99, message: '發生不明錯誤' });
    });

    it.each(['', '<html></html>'])('should reject an answer that is not a balance: %p', async body => {
      answer = body;

      await expect(service.getCredit()).rejects.toBeInstanceOf(Every8DRequestError);
    });
  });

  describe('getDeliveryStatus', () => {
    const row = {
      MR: '1',
      NAME: 'Test01',
      MOBILE: '+886900000001',
      SEND_TIME: '2021-12-16 16:09:06',
      COST: '1.00',
      STATUS: '100',
      REAL_COST: '1.00',
      RECEIVED_TIME: '2021-12-16 16:09:06',
    };

    it('should read the documented answer', async () => {
      answer = JSON.stringify({
        SMS_COUNT: 1002,
        BID: BATCH_ID,
        DATA: [row, { ...row, NAME: '', MOBILE: '+14155550100', STATUS: '0', RECEIVED_TIME: '', REAL_COST: '' }],
      });

      await expect(service.getDeliveryStatus(BATCH_ID, { page: 2 })).resolves.toEqual({
        messageId: BATCH_ID,
        total: 1002,
        records: [
          {
            mobile: '0900000001',
            status: Every8DDeliveryStatus.DELIVERED,
            name: 'Test01',
            sentAt: '2021-12-16 16:09:06',
            receivedAt: '2021-12-16 16:09:06',
            cost: 1,
            realCost: 1,
          },
          {
            mobile: '+14155550100',
            status: Every8DDeliveryStatus.SENT_TO_CARRIER,
            name: undefined,
            sentAt: '2021-12-16 16:09:06',
            receivedAt: undefined,
            cost: 1,
            realCost: undefined,
          },
        ],
      });

      expect(received).toEqual([
        {
          path: '/API21/HTTP/GetDeliveryStatus.ashx',
          params: { UID: 'user', PWD: 'pass', BID: BATCH_ID, PNO: '2', RESPFORMAT: '1' },
        },
      ]);
    });

    it('should return no records for a batch Every8D has none of', async () => {
      answer = JSON.stringify({ SMS_COUNT: 0, BID: BATCH_ID });

      await expect(service.getDeliveryStatus(BATCH_ID)).resolves.toEqual({
        messageId: BATCH_ID,
        total: 0,
        records: [],
      });
    });

    it('should keep a status it does not know', async () => {
      answer = JSON.stringify({ SMS_COUNT: 1, DATA: [{ ...row, STATUS: '777' }] });

      expect((await service.getDeliveryStatus(BATCH_ID)).records[0].status).toBe(777);
    });

    it.each(['-99,發生不明錯誤', 'not json', '3', '{"SMS_COUNT":1,"DATA":"x"}', '{"SMS_COUNT":1,"DATA":[{}]}', '{}'])(
      'should reject an answer it cannot read: %s',
      async body => {
        answer = body;

        await expect(service.getDeliveryStatus(BATCH_ID)).rejects.toBeInstanceOf(Every8DRequestError);
      },
    );

    it('should refuse an empty id or an impossible page without asking', async () => {
      await expect(service.getDeliveryStatus('')).rejects.toThrow('message id');
      await expect(service.getDeliveryStatus(BATCH_ID, { page: 0 })).rejects.toThrow('page');
      expect(received).toEqual([]);
    });
  });
});
