import 'reflect-metadata';
import { createTurnkeyController } from '../src/turnkey.controller';

interface Controller {
  findInvoiceByExternalId(companyTaxId: string, externalId: unknown): Promise<unknown>;
  findSubmission(companyTaxId: string, submissionId: string): Promise<unknown>;
}

const create = (): { controller: Controller; lookup: jest.Mock } => {
  const lookup = jest.fn(async () => ({}));
  const ControllerClass = createTurnkeyController('turnkey', {
    allowAllCompanies: true,
    decorateRoute: () => [],
  }) as new (...args: unknown[]) => Controller;

  const controller = new ControllerClass({ findByExternalId: lookup }, {}, { findById: lookup });

  return { controller, lookup };
};

describe('REST query input guards', () => {
  it('rejects an externalId that was parsed into an array or object', async () => {
    const { controller, lookup } = create();

    await expect(controller.findInvoiceByExternalId('12345675', ['a', 'b'])).rejects.toMatchObject({ status: 400 });
    await expect(controller.findInvoiceByExternalId('12345675', { a: 'b' })).rejects.toMatchObject({ status: 400 });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('answers 404 for a submission id that is not a uuid', async () => {
    const { controller, lookup } = create();

    await expect(controller.findSubmission('12345675', '-'.repeat(36))).rejects.toMatchObject({ status: 404 });
    expect(lookup).not.toHaveBeenCalled();

    await controller.findSubmission('12345675', '00000000-0000-4000-8000-000000000001');
    expect(lookup).toHaveBeenCalledTimes(1);
  });
});
