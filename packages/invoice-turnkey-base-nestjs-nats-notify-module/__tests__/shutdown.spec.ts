/**
 * @jest-environment node
 */

import { EventEmitter } from 'events';
import type { TurnkeyEvent } from '@rytass/invoice-turnkey-base-nestjs-module';
import { TurnkeyNatsPublisherService } from '../src/services/turnkey-nats-publisher.service';
import type { NatsTransport } from '../src/transport/nats-transport';

describe('TurnkeyNatsPublisherService shutdown', () => {
  it('stops after the event being published instead of draining the whole backlog', async () => {
    const backlog = Array.from(
      { length: 250 },
      (_, index) =>
        ({ id: String(index + 1), type: 'invoice.issued', companyTaxId: '12345675', data: {} }) as TurnkeyEvent,
    );

    const advanced: string[] = [];
    let shutdown: Promise<void> | null = null;

    const send = (): void => {
      shutdown ??= service.onApplicationShutdown();
    };

    const transport = {
      publish: async (): Promise<void> => send(),
      close: async (): Promise<void> => undefined,
    } as unknown as NatsTransport;

    const service: TurnkeyNatsPublisherService = new TurnkeyNatsPublisherService(
      {} as never,
      {
        emitter: new EventEmitter(),
        getCursor: async () => null,
        listAfter: async (
          cursor: string | null,
          limit = 100,
        ): Promise<{ events: TurnkeyEvent[]; nextCursor: string | null }> => ({
          events: backlog.slice(Number(cursor ?? 0), Number(cursor ?? 0) + limit),
          nextCursor: cursor,
        }),
        advanceCursor: async (_channel: string, sequence: string): Promise<void> => {
          advanced.push(sequence);
        },
      },
      { acquire: async () => true, release: async () => undefined },
      async () => transport,
    );

    await service.tick();
    await shutdown;

    expect(advanced).toEqual(['1']);
  });
});
