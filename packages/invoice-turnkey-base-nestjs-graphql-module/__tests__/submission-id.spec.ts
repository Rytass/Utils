import 'reflect-metadata';
import { createTurnkeyMutationResolver } from '../src/mutations/turnkey.mutations';

interface Resolver {
  retryTurnkeySubmission(context: unknown, companyTaxId: string, submissionId: string, key: string): Promise<unknown>;
}

describe('retryTurnkeySubmission', () => {
  it('treats a non-uuid submission id as not found without touching the database', async () => {
    const run = jest.fn();
    const ResolverClass = createTurnkeyMutationResolver({
      allowAllCompanies: true,
      decorateRoute: () => [],
    }) as new (...args: unknown[]) => Resolver;

    const resolver = new ResolverClass({}, {}, {}, {}, {}, { run });

    await expect(resolver.retryTurnkeySubmission({ req: {} }, '12345675', '-'.repeat(36), 'key')).rejects.toMatchObject(
      { extensions: { code: 'SUBMISSION_NOT_FOUND' } },
    );

    expect(run).not.toHaveBeenCalled();
  });
});
