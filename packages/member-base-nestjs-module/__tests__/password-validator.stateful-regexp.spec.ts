import type { Repository } from 'typeorm';
import type { MemberPasswordHistoryEntity } from '../src/models/member-password-history.entity';
import { PasswordValidatorService } from '../src/services/password-validator.service';

describe('a stateful password policy expression', () => {
  it.each([/^[a-z]{8}$/g, /[a-z]{8}/y])('should give %s the same answer every time', async expression => {
    const validator = new PasswordValidatorService(
      false,
      false,
      false,
      false,
      8,
      expression,
      undefined,
      {} as unknown as Repository<MemberPasswordHistoryEntity>,
      undefined,
    );

    await expect(validator.validatePassword('abcdefgh')).resolves.toBe(true);
    await expect(validator.validatePassword('abcdefgh')).resolves.toBe(true);
  });
});
