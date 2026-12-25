/**
 * @jest-environment node
 */

import { OrderState } from '@rytass/payments';
import crypto, { createHash } from 'crypto';
import { EventEmitter } from 'events';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import request from 'supertest';
import { App } from 'supertest/types';
import { HwaNanPayment } from '../src';

const IDENTIFIER = '8949bf87c8d710a0';
const CALLBACK_PATH = '/payments/hwanan/callback';

const createPayment = (): HwaNanPayment =>
  new HwaNanPayment({
    merchantId: '326650918560582',
    terminalId: '87345985',
    merID: '22343',
    merchantName: 'Rytass Shop',
    identifier: IDENTIFIER,
  });

const sign = (lidm: string): string =>
  createHash('md5')
    .update(`${createHash('md5').update(`${IDENTIFIER}|${lidm}`).digest('hex')}|0|00|A1|20|X1`)
    .digest('hex')
    .substring(16);

const callbackBody = (lidm: string, checkValue: string): string =>
  `status=0&errcode=00&authCode=A1&authAmt=20&xid=X1&lidm=${lidm}&Last4digitPAN=1234&checkValue=${checkValue}`;

const listen = (payment: HwaNanPayment): Server =>
  createServer((req, res) => {
    payment.defaultServerListener(req, res);
  });

const items = [{ name: 'Pencil', unitPrice: 10, quantity: 2 }];

describe('HwaNan hardening', () => {
  it('should answer 404 instead of rejecting for the checkout page of a finished order', async () => {
    const payment = createPayment();
    const order = await payment.prepare({ id: 'finished1', items });

    order.fail('01', 'declined');

    const res = { writeHead: jest.fn(), end: jest.fn() };

    await payment.defaultServerListener(
      { method: 'GET', url: '/payments/hwanan/checkout/finished1', on: jest.fn() } as unknown as IncomingMessage,
      res as unknown as ServerResponse,
    );

    expect(res.writeHead).toHaveBeenCalledWith(404);
  });

  it('should reject oversized callback bodies', async () => {
    const req = Object.assign(new EventEmitter(), { method: 'POST', url: CALLBACK_PATH });
    const res = { writeHead: jest.fn(), end: jest.fn() };

    await createPayment().defaultServerListener(req as unknown as IncomingMessage, res as unknown as ServerResponse);

    req.emit('data', Buffer.alloc(1024 * 1024 + 1));
    req.emit('data', Buffer.alloc(16));
    req.emit('end');

    expect(res.writeHead).toHaveBeenCalledTimes(1);
    expect(res.writeHead).toHaveBeenCalledWith(413);
  });

  it('should parse a callback with many fields without quadratic cost', async () => {
    const body = Array.from({ length: 15000 }, (_, index) => `k${index}=1`).join('&');
    const startedAt = Date.now();

    await request(listen(createPayment()) as App)
      .post(CALLBACK_PATH)
      .send(body)
      .expect(400);

    expect(Date.now() - startedAt).toBeLessThan(2000);
  }, 120000);

  it('should compare the check value in constant time', async () => {
    const payment = createPayment();
    const spy = jest.spyOn(crypto, 'timingSafeEqual');
    const order = await payment.prepare({ id: 'signed1', items });

    order.form;

    await request(listen(payment) as App)
      .post(CALLBACK_PATH)
      .send(callbackBody('signed1', sign('signed1')))
      .expect(200);

    expect(spy).toHaveBeenCalled();

    await request(listen(payment) as App)
      .post(CALLBACK_PATH)
      .send(callbackBody('signed1', 'short'))
      .expect(400, 'Checksum Invalid');

    spy.mockRestore();
  });

  it('should keep a quote in a value inside its attribute', async () => {
    const order = await createPayment().prepare({ id: 'a"><script>x</script>', items });

    expect(order.formHTML).toContain('value="a&quot;><script>x</script>"');
    expect(order.formHTML).not.toContain('value="a">');
  });

  it('should keep a committed order when a failure notice arrives late', async () => {
    const payment = createPayment();
    const order = await payment.prepare({ id: 'late1', items });

    order.form;

    await request(listen(payment) as App)
      .post(CALLBACK_PATH)
      .send(callbackBody('late1', sign('late1')))
      .expect(200);

    const failedValue = createHash('md5')
      .update(`${createHash('md5').update(`${IDENTIFIER}|late1`).digest('hex')}|1|05|A1|20|X1`)
      .digest('hex')
      .substring(16);

    await request(listen(payment) as App)
      .post(CALLBACK_PATH)
      .send(`status=1&errcode=05&authCode=A1&authAmt=20&xid=X1&lidm=late1&checkValue=${failedValue}`)
      .expect(200);

    expect(order.state).toBe(OrderState.COMMITTED);
  });
});
