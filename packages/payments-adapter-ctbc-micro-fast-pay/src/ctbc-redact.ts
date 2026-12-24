const CARD_FIELDS = new Set(['pan', 'panmask', 'expdate']);

/** Serialises a bank response for logging without card holder data. */
export function redactCardData(value: unknown): string {
  return JSON.stringify(value, (key, field) => (CARD_FIELDS.has(key.toLowerCase()) && field ? '[REDACTED]' : field));
}

/** SOAP / HTTP errors carry the whole request and response, so only the message may be logged. */
export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
