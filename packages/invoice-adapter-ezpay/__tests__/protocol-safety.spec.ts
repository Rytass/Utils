import axios from 'axios';
import { createCipheriv } from 'crypto';
import { EZPayInvoiceGateway } from '../src';

const AES_IV = 'CrJMQLwDF6zKOeaP';
const AES_KEY = 'yoRs5AfTfAWe9HI4DlEYKRorr9YvV3Kr';

// ezPay pads to 32-byte blocks with PKCS7
function encryptResult(plain: string): string {
  const padLength = 32 - (Buffer.byteLength(plain) % 32);
  const cipher = createCipheriv('aes-256-cbc', AES_KEY, AES_IV);

  cipher.setAutoPadding(false);

  return cipher.update(plain + String.fromCharCode(padLength).repeat(padLength), 'utf8', 'hex') + cipher.final('hex');
}

describe('EZPayInvoiceGateway protocol safety', () => {
  const post = jest.spyOn(axios, 'post');
  const gateway = new EZPayInvoiceGateway();

  afterEach(() => {
    post.mockReset();
  });

  const padLengths = Array.from({ length: 32 }, (_, index) => index + 1);

  it.each(padLengths)('reads a barcode validation result padded with %i bytes', async padLength => {
    const base = 'IsExist=Y';
    const prefix = 'CellphoneBarcode=';
    const code = 'A'.repeat((((32 - padLength - prefix.length - base.length - 1) % 32) + 32) % 32);
    const plain = `${prefix}${code}&${base}`;

    expect(32 - (plain.length % 32)).toBe(padLength);

    post.mockResolvedValueOnce({ data: { Status: 'SUCCESS', Result: encryptResult(plain) } });

    await expect(gateway.isMobileBarcodeValid('/ABC1234')).resolves.toBe(true);
  });
});
