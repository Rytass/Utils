import { timingSafeEqual } from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';

// 內建 callback server 的 body 上限；藍新通知僅數 KB，超過即視為惡意請求。
const MAX_CALLBACK_BODY_BYTES = 1024 * 1024;

export function isSameHash(expected: string, received: unknown): boolean {
  if (typeof received !== 'string') return false;

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);

  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}

// 依長度截斷但不切開 surrogate pair；孤立的 high surrogate 會讓 encodeURIComponent 拋 URIError
export function truncate(value: string, maxLength: number): string {
  return value.substring(0, maxLength).replace(/[\uD800-\uDBFF]$/, '');
}

export function readCallbackBody(req: IncomingMessage, res: ServerResponse, onBody: (body: Buffer) => void): void {
  const chunks: Buffer[] = [];
  let receivedBytes = 0;

  req.on('data', (chunk: Buffer) => {
    if (receivedBytes > MAX_CALLBACK_BODY_BYTES) return;

    receivedBytes += chunk.length;

    if (receivedBytes > MAX_CALLBACK_BODY_BYTES) {
      chunks.length = 0;
      res.writeHead(413, { Connection: 'close' });
      res.end();

      return;
    }

    chunks.push(chunk);
  });

  req.on('end', () => {
    if (receivedBytes > MAX_CALLBACK_BODY_BYTES) return;

    onBody(Buffer.concat(chunks));
  });
}
