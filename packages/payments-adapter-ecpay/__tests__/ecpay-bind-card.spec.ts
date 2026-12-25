/**
 * @jest-environment node
 */

import request from 'supertest';
import http, { createServer } from 'http';
import { LRUCache } from 'lru-cache';
import axios from 'axios';
import { ECPayPayment } from '../src/ecpay-payment';
import { ECPayBindCardRequest } from '../src/ecpay-bind-card-request';
import { ECPayBindCardRequestState, ECPayCheckoutWithBoundCardRequestPayload } from '../src/typings';
import { App } from 'supertest/types';
import { DateTime, Settings } from 'luxon';

// Expected values are Taipei time, which the adapter must use on any host.
Settings.defaultZone = 'Asia/Taipei';

const BASE_URL = 'https://payment-stage.ecpay.com.tw';
const MERCHANT_ID = '2000214';
const HASH_KEY = '5294y06JbISpM5x9';
const HASH_IV = 'v77hoKGq4kWxNNIS';
const MEMBER_ID = 'rytass';

describe('ECPayPayment Card Binding', () => {
  const originCreateServer = createServer;
  const mockedCreateServer = jest.spyOn(http, 'createServer');

  mockedCreateServer.mockImplementation(requestHandler => {
    const mockServer = originCreateServer(requestHandler);

    const mockedListen = jest.spyOn(mockServer, 'listen');

    mockedListen.mockImplementationOnce((_port?: number, _hostname?: string, listeningListener?: () => void) => {
      mockServer.listen(0, listeningListener);

      return mockServer;
    });

    const mockedClose = jest.spyOn(mockServer, 'close');

    mockedClose.mockImplementationOnce(onClosed => {
      mockServer.close(onClosed);

      return mockServer;
    });

    return mockServer;
  });

  afterAll(() => {
    mockedCreateServer.mockRestore();
  });

  it('should card binding fail', done => {
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      onServerListen: async (): Promise<void> => {
        const bindCardRequest = await payment.prepareBindCard('rytass');

        bindCardRequest.formHTML;

        const successfulResponse = {
          RtnCode: '-1',
          RtnMsg: 'Failed',
          MerchantID: MERCHANT_ID,
          MerchantMemberID: `${MERCHANT_ID}${MEMBER_ID}`,
          CardID: '187794',
          Card6No: '431195',
          Card4No: '2222',
          BindingDate: '2023/11/25 19:42:31',
          CheckMacValue: 'A44745C8EF1FCE3741F17CEA9FE6C7D33F502FFF633291DFC6F3B885D0309796',
        };

        request(payment._server as App)
          .post('/payments/ecpay/bound-card-finished')
          .send(new URLSearchParams(successfulResponse).toString())
          .expect('Content-Type', 'text/plain')
          .expect(200)
          .then(res => {
            expect(res.text).toEqual('1|OK');

            expect(bindCardRequest.state).toEqual(ECPayBindCardRequestState.FAILED);
            expect(bindCardRequest.failedMessage).not.toBeNull();

            payment._server?.close(done);
          });
      },
    });
  });

  it('should card binding fail with card already exists (RtnCode 10100112)', done => {
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      onServerListen: async (): Promise<void> => {
        const bindCardRequest = await payment.prepareBindCard('rytass');

        bindCardRequest.formHTML;

        // RtnCode 10100112 means card number already exists
        const cardExistsResponse = {
          RtnCode: '10100112',
          RtnMsg: 'CardNo is existed',
          MerchantID: MERCHANT_ID,
          MerchantMemberID: `${MERCHANT_ID}${MEMBER_ID}`,
          CardID: '187794',
          Card6No: '431195',
          Card4No: '2222',
          BindingDate: '2023/11/25 19:42:31',
          CheckMacValue: '9067C1EEA39B0C398D8BBE584694FCB6D9718EEB67A04F31074BECD85085D8B1',
        };

        request(payment._server as App)
          .post('/payments/ecpay/bound-card-finished')
          .send(new URLSearchParams(cardExistsResponse).toString())
          .expect('Content-Type', 'text/plain')
          .expect(200)
          .then(res => {
            expect(res.text).toEqual('1|OK');

            expect(bindCardRequest.state).toEqual(ECPayBindCardRequestState.FAILED);
            expect(bindCardRequest.failedMessage).not.toBeNull();
            expect(bindCardRequest.failedMessage?.code).toEqual('10100112');
            // When RtnCode is 10100112, additionalPayload is passed to fail()
            // This covers lines 147-150 in ecpay-bind-card-request.ts
            expect(bindCardRequest.cardId).toEqual('187794');
            expect(bindCardRequest.cardNumberPrefix).toEqual('431195');
            expect(bindCardRequest.cardNumberSuffix).toEqual('2222');

            payment._server?.close(done);
          });
      },
    });
  });

  it('should card binding finish', done => {
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      boundCardFinishPath: '/payments/ecpay/bound-card-finished',
      onServerListen: async (): Promise<void> => {
        const bindCardRequest = await payment.prepareBindCard('rytass');

        bindCardRequest.formHTML;

        expect(() => bindCardRequest.formHTML).toThrow();

        const successfulResponse = {
          RtnCode: '1',
          RtnMsg: 'Succeeded',
          MerchantID: MERCHANT_ID,
          MerchantMemberID: `${MERCHANT_ID}${MEMBER_ID}`,
          CardID: '187794',
          Card6No: '431195',
          Card4No: '2222',
          BindingDate: '2023/11/25 19:42:31',
          CheckMacValue: '2C35D59EB0BF5EBA4A5FCA37D6AA697D66B708C98244A061AD4EA9896E30B8C2',
        };

        request(payment._server as App)
          .post('/payments/ecpay/bound-card-finished')
          .send(new URLSearchParams(successfulResponse).toString())
          .expect('Content-Type', 'text/plain')
          .expect(200)
          .then(res => {
            expect(res.text).toEqual('1|OK');

            expect(bindCardRequest.memberId).toEqual(MEMBER_ID);
            expect(bindCardRequest.cardId).toEqual('187794');
            expect(bindCardRequest.cardNumberPrefix).toEqual('431195');
            expect(bindCardRequest.cardNumberSuffix).toEqual('2222');
            expect(bindCardRequest.bindingDate?.getTime()).toEqual(
              DateTime.fromFormat('2023/11/25 19:42:31', 'yyyy/MM/dd HH:mm:ss').toMillis(),
            );

            expect(bindCardRequest.state).toEqual(ECPayBindCardRequestState.BOUND);
            expect(bindCardRequest.failedMessage).toBeNull();

            payment._server?.close(done);
          });
      },
    });
  });

  it('should card binding with bound card background path', done => {
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      boundCardPath: '/payments/ecpay/bound-card',
      onServerListen: async (): Promise<void> => {
        const bindCardRequest = await payment.prepareBindCard('rytass');

        bindCardRequest.formHTML;

        const successfulResponse = {
          RtnCode: '1',
          RtnMsg: 'Succeeded',
          MerchantID: MERCHANT_ID,
          MerchantMemberID: `${MERCHANT_ID}${MEMBER_ID}`,
          CardID: '187794',
          Card6No: '431195',
          Card4No: '2222',
          BindingDate: '2023/11/25 19:42:31',
          CheckMacValue: '2C35D59EB0BF5EBA4A5FCA37D6AA697D66B708C98244A061AD4EA9896E30B8C2',
        };

        request(payment._server as App)
          .post('/payments/ecpay/bound-card')
          .send(new URLSearchParams(successfulResponse).toString())
          .expect('Content-Type', 'text/plain')
          .expect(200)
          .then(res => {
            expect(res.text).toEqual('1|OK');

            expect(bindCardRequest.memberId).toEqual(MEMBER_ID);
            expect(bindCardRequest.cardId).toEqual('187794');

            payment._server?.close(done);
          });
      },
    });
  });

  it('should fail on bind card form not inited', done => {
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      boundCardPath: '/payments/ecpay/bound-card',
      onServerListen: (): void => {
        payment.prepareBindCard('rytass');

        const successfulResponse = {
          RtnCode: '1',
          RtnMsg: 'Succeeded',
          MerchantID: MERCHANT_ID,
          MerchantMemberID: `${MERCHANT_ID}${MEMBER_ID}`,
          CardID: '187794',
          Card6No: '431195',
          Card4No: '2222',
          BindingDate: '2023/11/25 19:42:31',
          CheckMacValue: '2C35D59EB0BF5EBA4A5FCA37D6AA697D66B708C98244A061AD4EA9896E30B8C2',
        };

        request(payment._server as App)
          .post('/payments/ecpay/bound-card')
          .send(new URLSearchParams(successfulResponse).toString())
          .expect('Content-Type', 'text/plain')
          .expect(400)
          .then(res => {
            expect(res.text).toEqual('0|RequestNotFound');

            payment._server?.close(done);
          });
      },
    });
  });

  it('should pass custom cache store', async () => {
    const cache = new LRUCache<string, ECPayBindCardRequest>({
      ttlAutopurge: true,
      max: 100,
    });

    const payment = new ECPayPayment({
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      bindCardRequestsCache: {
        get: async (key: string): Promise<ECPayBindCardRequest | undefined> => cache.get(key),
        set: async (key: string, value: ECPayBindCardRequest): Promise<void> => {
          cache.set(key, value);
        },
      },
    });

    const bindCardRequest = await payment.prepareBindCard('rytass');

    bindCardRequest.formHTML;

    expect(bindCardRequest).toEqual(cache.get(MEMBER_ID));
  });

  it('should checkout with bound card', async () => {
    const payment = new ECPayPayment({
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
    });

    const mockPost = jest.spyOn(axios, 'post');

    mockPost.mockImplementationOnce(async (url: string, data: string) => {
      expect(url).toBe(`${BASE_URL}/MerchantMember/AuthCardID/V2`);

      const payload = Array.from(new URLSearchParams(data).entries()).reduce(
        (vars, [key, value]) => ({
          ...vars,
          [key]: value,
        }),
        {},
      ) as ECPayCheckoutWithBoundCardRequestPayload;

      expect(payload.MerchantID).toBe(MERCHANT_ID);
      expect(payload.MerchantMemberID).toBe(`${MERCHANT_ID}${MEMBER_ID}`);
      expect(payload.TotalAmount).toBe('15');

      return {
        data: 'RtnCode=1&RtnMsg=Succeeded&MerchantID=2000214&MerchantTradeNo=77b408aa812d0df16b66&AllpayTradeNo=2311252334204234&gwsr=12970067&process_date=2023/11/25 23:34:22&auth_code=777777&amount=15&card6no=431195&card4no=2222&stage=0&stast=0&staed=0&eci=0&CheckMacValue=575DC850D9AB96134F7EB44FC355704D71EAEF50094B5D3EA6592B0163FC266C',
      };
    });

    const response = await payment.checkoutWithBoundCard({
      memberId: MEMBER_ID,
      cardId: '187794',
      description: 'Test',
      amount: 15,
      items: [
        {
          name: 'Test Item',
          unitPrice: 15,
          quantity: 1,
        },
      ],
    });

    expect(response.totalPrice).toBe(15);
  });

  it('should throw when checkout with bound card received invalid checksum', async () => {
    const payment = new ECPayPayment({
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
    });

    const mockPost = jest.spyOn(axios, 'post');

    mockPost.mockImplementationOnce(async (url: string, data: string) => {
      expect(url).toBe(`${BASE_URL}/MerchantMember/AuthCardID/V2`);

      const payload = Array.from(new URLSearchParams(data).entries()).reduce(
        (vars, [key, value]) => ({
          ...vars,
          [key]: value,
        }),
        {},
      ) as ECPayCheckoutWithBoundCardRequestPayload;

      expect(payload.MerchantID).toBe(MERCHANT_ID);
      expect(payload.MerchantMemberID).toBe(`${MERCHANT_ID}${MEMBER_ID}`);
      expect(payload.TotalAmount).toBe('15');

      return {
        data: 'RtnCode=1&RtnMsg=Succeeded&MerchantID=2000214&MerchantTradeNo=77b408aa812d0df16b66&AllpayTradeNo=2311252334204234&gwsr=12970067&process_date=2023/11/25 23:34:22&auth_code=777777&amount=15&card6no=431195&card4no=2222&stage=0&stast=0&staed=0&eci=0&CheckMacValue=575DC850D9AB96134F7EB44FC355704D71EAEF50094B5D3EA6592B0163FC266A',
      };
    });

    expect(() =>
      payment.checkoutWithBoundCard({
        memberId: MEMBER_ID,
        cardId: '187794',
        description: 'Test',
        amount: 15,
        items: [
          {
            name: 'Test Item',
            unitPrice: 15,
            quantity: 1,
          },
        ],
      }),
    ).rejects.toThrow();
  });

  it('should throw when checkout with bound card received error', async () => {
    const payment = new ECPayPayment({
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
    });

    const mockPost = jest.spyOn(axios, 'post');

    mockPost.mockImplementationOnce(async (url: string, data: string) => {
      expect(url).toBe(`${BASE_URL}/MerchantMember/AuthCardID/V2`);

      const payload = Array.from(new URLSearchParams(data).entries()).reduce(
        (vars, [key, value]) => ({
          ...vars,
          [key]: value,
        }),
        {},
      ) as ECPayCheckoutWithBoundCardRequestPayload;

      expect(payload.MerchantID).toBe(MERCHANT_ID);
      expect(payload.MerchantMemberID).toBe(`${MERCHANT_ID}${MEMBER_ID}`);
      expect(payload.TotalAmount).toBe('15');

      return {
        data: 'RtnCode=99999&RtnMsg=Failed&MerchantID=2000214&MerchantTradeNo=77b408aa812d0df16b66&AllpayTradeNo=2311252334204234&gwsr=12970067&process_date=2023/11/25 23:34:22&auth_code=777777&amount=15&card6no=431195&card4no=2222&stage=0&stast=0&staed=0&eci=0&CheckMacValue=37F112488F86A58705566967A9B8EAD0951B40D0C6D91F6B096E4FAB579D52BC',
      };
    });

    expect(() =>
      payment.checkoutWithBoundCard({
        memberId: MEMBER_ID,
        cardId: '187794',
        description: 'Test',
        amount: 15,
        items: [
          {
            name: 'Test Item',
            unitPrice: 15,
            quantity: 1,
          },
        ],
      }),
    ).rejects.toThrow();
  });

  it('should throw when checkout with bound card has zero total amount', async () => {
    const payment = new ECPayPayment({
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
    });

    await expect(
      payment.checkoutWithBoundCard({
        memberId: MEMBER_ID,
        cardId: '187794',
        description: 'Test',
        amount: 0,
        items: [
          {
            name: 'Test Item',
            unitPrice: 0,
            quantity: 1,
          },
        ],
      }),
    ).rejects.toThrow('Total amount should be greater than 0');
  });

  it('should get binding url', done => {
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      bindCardPath: '/payments/ecpay/bind-card',
      boundCardPath: '/payments/ecpay/bound-card',
      onServerListen: async (): Promise<void> => {
        const bindRequest = await payment.prepareBindCard('rytass');

        const url = bindRequest.bindingURL;

        expect(url).toEqual('http://localhost:3333/payments/ecpay/bind-card/rytass');

        request(payment._server as App)
          .get('/payments/ecpay/bind-card/rytass')
          .expect('Content-Type', 'text/html; charset=utf-8')
          .expect(200)
          .then(res => {
            expect(res.text).toMatch(/BindingCardID/);

            payment._server?.close(done);
          });
      },
    });
  });

  it('should throw when get binding url without server mode', async () => {
    const payment = new ECPayPayment({
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
      bindCardPath: '/payments/ecpay/bind-card',
      boundCardPath: '/payments/ecpay/bound-card',
    });

    const bindRequest = await payment.prepareBindCard('rytass');

    expect(() => bindRequest.bindingURL).toThrow();
  });

  it('should throw error when prepareBindCard is called before gateway is ready', async () => {
    // Create payment with withServer but without waiting for server to be ready
    const payment = new ECPayPayment({
      withServer: true,
      serverHost: 'http://localhost:3333',
      merchantId: MERCHANT_ID,
      hashKey: HASH_KEY,
      hashIv: HASH_IV,
      baseUrl: BASE_URL,
    });

    // Call prepareBindCard immediately before server is ready
    await expect(payment.prepareBindCard('rytass')).rejects.toThrow(/Gateway is not ready yet/);

    // Clean up
    if (payment._server) {
      payment._server.close();
    }
  });
});
