import { Assertion, DefaultRoleManager, Enforcer, Model, type RoleManager } from 'casbin';

/** Reloads thrown away because a rule was changed in this process while the storage was being read. */
const MAX_RELOAD_ATTEMPTS = 5;

/** The definition of a model without its rules. */
const withoutPolicy = (source: Model): Model => {
  const copy = new Model();

  copy.model = new Map(
    [...source.model].map(([section, assertions]): [string, Map<string, Assertion>] => [
      section,
      section === 'p' || section === 'g'
        ? new Map(
            [...assertions].map(([key, assertion]): [string, Assertion] => [
              key,
              Object.assign(new Assertion(), assertion, { policy: [] }),
            ]),
          )
        : assertions,
    ]),
  );

  return copy;
};

/**
 * An empty role manager with the same matching functions. One of the
 * application's own cannot be copied, so it is reused and rebuilt in place,
 * which is what casbin does with every one of them.
 */
const emptyRoleManager = async (source: RoleManager): Promise<RoleManager> => {
  if (source.constructor !== DefaultRoleManager) return source;

  const copy: RoleManager = Object.assign(new DefaultRoleManager(10), source);

  // Replaces the copy's map of links rather than emptying the one it shares.
  await copy.clear();

  return copy;
};

const policyFingerprint = (model: Model): string =>
  JSON.stringify(
    ['p', 'g'].map(section => [...(model.model.get(section) ?? [])].map(([key, { policy }]) => [key, policy])),
  );

/**
 * An enforcer whose `loadPolicy()` can run while requests are being checked.
 *
 * casbin's own empties the rules, then reads the storage, then fills them back
 * in: every check made meanwhile is denied, and if the read fails everything
 * stays denied. Here the rules are read into a copy that replaces the current
 * ones in one step, and a failed read changes nothing.
 */
export class ReloadableEnforcer extends Enforcer {
  private running: Promise<void> = Promise.resolve();

  private queued: Promise<void> | null = null;

  /**
   * One at a time. A call made while a reload is running gets one that starts
   * after it, since the running one may have read the storage too early to see
   * what the caller is asking for.
   */
  override loadPolicy(): Promise<void> {
    this.queued ??= this.running
      .catch((): undefined => undefined)
      .then((): Promise<void> => {
        this.queued = null;
        this.running = this.reload(MAX_RELOAD_ATTEMPTS);

        return this.running;
      });

    return this.queued;
  }

  private async reload(attemptsLeft: number): Promise<void> {
    if (attemptsLeft === 0) {
      throw new Error('[MemberBase] Casbin rules kept changing while they were being reloaded; the current ones stay.');
    }

    const current = this.model;
    const before = policyFingerprint(current);

    // casbin's own loadPolicy, run on an object that reads through to this
    // enforcer for everything but the two things it fills in.
    const next = Object.create(this) as this;

    next.model = withoutPolicy(current);
    next.rmMap = new Map(
      await Promise.all(
        [...this.rmMap].map(async ([key, manager]): Promise<[string, RoleManager]> => [
          key,
          await emptyRoleManager(manager),
        ]),
      ),
    );

    await super.loadPolicy.call(next);

    // A rule added or removed here since the read began may be missing from
    // what was read, and putting that in place would undo it: a role just
    // taken away would be back.
    if (this.model !== current || policyFingerprint(current) !== before) return this.reload(attemptsLeft - 1);

    this.model = next.model;
    this.rmMap = next.rmMap;
  }
}
