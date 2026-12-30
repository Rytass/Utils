/** Every8D answered a query with an error instead of a result. */
export class Every8DRequestError extends Error {
  override readonly name = 'Every8DRequestError';

  /** Every8D's own code, e.g. `-99`. Undefined when the answer had none, or could not be read at all. */
  readonly code?: number;

  constructor(message: string, code?: number) {
    super(message);

    this.code = code;
  }
}
