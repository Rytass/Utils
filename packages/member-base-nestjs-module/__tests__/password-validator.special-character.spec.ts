import type { Repository } from 'typeorm';
import type { MemberPasswordHistoryEntity } from '../src/models/member-password-history.entity';
import { PasswordValidatorService } from '../src/services/password-validator.service';

const buildValidator = (): PasswordValidatorService =>
  new PasswordValidatorService(
    true,
    true,
    true,
    true,
    8,
    undefined,
    undefined,
    {} as unknown as Repository<MemberPasswordHistoryEntity>,
    undefined,
  );

describe('PasswordValidatorService special characters', () => {
  it('should not take digits or uppercase letters for special characters', async () => {
    await expect(buildValidator().validatePassword('Abcd1234')).resolves.toBe(false);
  });

  it.each([...'!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'])('should accept %s', async character => {
    await expect(buildValidator().validatePassword(`Abc${character}1234`)).resolves.toBe(true);
  });
});
