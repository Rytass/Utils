import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

const FLAG = {
  userPresent: 0x01,
  userVerified: 0x04,
  backupEligible: 0x08,
  backedUp: 0x10,
  attestedCredential: 0x40,
} as const;

const sha256 = (input: string | Buffer): Buffer => createHash('sha256').update(input).digest();

/** CBOR byte string header, for the lengths used here. */
const byteString = (value: Buffer): Buffer =>
  value.length < 256
    ? Buffer.concat([Buffer.from([0x58, value.length]), value])
    : Buffer.concat([Buffer.from([0x59, value.length >> 8, value.length & 0xff]), value]);

const textString = (value: string): Buffer => Buffer.concat([Buffer.from([0x60 + value.length]), Buffer.from(value)]);

export interface AuthenticatorOptions {
  origin: string;
  rpId: string;
  /** A synced passkey, whose counter never moves. default: true */
  synced?: boolean;
  /** default: true */
  userVerified?: boolean;
}

/**
 * An authenticator and the browser in front of it, with real keys and real
 * signatures, so that what is under test is verified by the WebAuthn library
 * rather than by a stand-in for it.
 */
export class SoftwareAuthenticator {
  readonly credentialId = randomBytes(32);
  private readonly keys = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  private userHandle = '';
  private counter = 0;

  constructor(readonly options: AuthenticatorOptions) {}

  create(creation: unknown): Record<string, unknown> {
    const { challenge, user } = creation as { challenge: string; user: { id: string } };

    this.userHandle = user.id;

    const credential = Buffer.concat([
      Buffer.alloc(16),
      Buffer.from([0, this.credentialId.length]),
      this.credentialId,
      this.cosePublicKey(),
    ]);

    const authData = Buffer.concat([this.authData(FLAG.attestedCredential), credential]);

    const attestationObject = Buffer.concat([
      Buffer.from([0xa3]),
      textString('fmt'),
      textString('none'),
      textString('attStmt'),
      Buffer.from([0xa0]),
      textString('authData'),
      byteString(authData),
    ]);

    return this.credential({
      clientDataJSON: this.clientData('webauthn.create', challenge).toString('base64url'),
      attestationObject: attestationObject.toString('base64url'),
      transports: ['internal'],
    });
  }

  get(request: unknown, overrides: { userHandle?: string | null } = {}): Record<string, unknown> {
    const { challenge } = request as { challenge: string };

    if (this.options.synced === false) this.counter += 1;

    const authData = this.authData(0);
    const clientData = this.clientData('webauthn.get', challenge);
    const userHandle = overrides.userHandle === undefined ? this.userHandle : overrides.userHandle;

    return this.credential({
      clientDataJSON: clientData.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      signature: sign('sha256', Buffer.concat([authData, sha256(clientData)]), this.privateKey).toString('base64url'),
      ...(userHandle === null ? {} : { userHandle }),
    });
  }

  private get privateKey(): KeyObject {
    return this.keys.privateKey;
  }

  private credential(response: Record<string, unknown>): Record<string, unknown> {
    const id = this.credentialId.toString('base64url');

    return { id, rawId: id, type: 'public-key', clientExtensionResults: {}, response };
  }

  private clientData(type: string, challenge: string): Buffer {
    return Buffer.from(JSON.stringify({ type, challenge, origin: this.options.origin, crossOrigin: false }));
  }

  private authData(extraFlags: number): Buffer {
    const counter = Buffer.alloc(4);

    counter.writeUInt32BE(this.counter);

    const flags =
      FLAG.userPresent |
      (this.options.userVerified === false ? 0 : FLAG.userVerified) |
      (this.options.synced === false ? 0 : FLAG.backupEligible | FLAG.backedUp) |
      extraFlags;

    return Buffer.concat([sha256(this.options.rpId), Buffer.from([flags]), counter]);
  }

  /** {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y} */
  private cosePublicKey(): Buffer {
    const { x, y } = this.keys.publicKey.export({ format: 'jwk' }) as { x: string; y: string };

    return Buffer.concat([
      Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]),
      byteString(Buffer.from(x, 'base64url')),
      Buffer.from([0x22]),
      byteString(Buffer.from(y, 'base64url')),
    ]);
  }
}
