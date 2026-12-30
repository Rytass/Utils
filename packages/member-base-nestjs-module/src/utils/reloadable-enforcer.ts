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

/** One of the application's own, subclasses included, cannot be copied. */
const isCopyable = (manager: RoleManager): boolean => manager.constructor === DefaultRoleManager;

/** An empty role manager with the same matching functions. */
const emptyCopyOf = async (source: RoleManager): Promise<RoleManager> => {
  const copy: RoleManager = Object.assign(new DefaultRoleManager(10), source);

  // Replaces the copy's map of links rather than emptying the one it shares.
  await copy.clear();

  return copy;
};

const isUnchanged = (before: readonly unknown[], after: readonly unknown[]): boolean =>
  before.length === after.length && before.every((value, index) => value === after[index]);

/**
 * An enforcer whose `loadPolicy()` can run while requests are being checked.
 *
 * casbin's own empties the rules, then reads the storage, then fills them back
 * in: every check made meanwhile is denied, and if the read fails everything
 * stays denied. Here the rules are read into a copy that replaces the current
 * ones in one step, and a failed read changes nothing.
 */
export class ReloadableEnforcer extends Enforcer {
  /** The last load asked for, of either kind. They run one at a time. */
  private lastLoad: Promise<unknown> = Promise.resolve();

  private queuedReload: Promise<void> | null = null;

  /** Another object for every load with a filter asked for, null once all rules are loaded again. */
  private filterRequest: object | null = null;

  /** Another object for every rule rewritten in place, which leaves nothing else to tell it by. */
  private rewrite: object = {};

  /**
   * Whether the application chose to load only some of the rules. The adapter
   * cannot tell: it knows only once the load is done, and typeorm-adapter's
   * never forgets.
   */
  get holdsFilteredPolicy(): boolean {
    return this.filterRequest !== null;
  }

  /**
   * A call made while a reload is running gets one that starts after it, since
   * the running one may have read the storage too early to see what the caller
   * is asking for.
   */
  override loadPolicy(): Promise<void> {
    const { filterRequest } = this;

    this.queuedReload ??= this.enqueue(async (): Promise<void> => {
      this.queuedReload = null;

      await this.reload(MAX_RELOAD_ATTEMPTS);

      if (this.filterRequest === filterRequest) this.filterRequest = null;
    });

    return this.queuedReload;
  }

  override loadFilteredPolicy(filter: unknown): Promise<boolean> {
    return this.enqueueFiltered((target): Promise<boolean> => super.loadFilteredPolicy.call(target, filter));
  }

  override loadIncrementalFilteredPolicy(filter: unknown): Promise<boolean> {
    return this.enqueueFiltered((target): Promise<boolean> => super.loadIncrementalFilteredPolicy.call(target, filter));
  }

  override async updatePolicyInternal(...args: Parameters<Enforcer['updatePolicyInternal']>): Promise<boolean> {
    this.rewrite = {};

    return super.updatePolicyInternal(...args);
  }

  private enqueueFiltered(load: (target: this) => Promise<boolean>): Promise<boolean> {
    this.filterRequest = {};
    // A reload asked for from now on belongs after this load.
    this.queuedReload = null;

    // casbin's loadFilteredPolicy goes on to call the incremental one, which
    // would wait in line behind itself.
    const target = Object.create(this) as this;

    target.loadIncrementalFilteredPolicy = (filter: unknown): Promise<boolean> =>
      super.loadIncrementalFilteredPolicy.call(target, filter);

    return this.enqueue((): Promise<boolean> => load(target));
  }

  private enqueue<Result>(load: () => Promise<Result>): Promise<Result> {
    const result = this.lastLoad.catch((): undefined => undefined).then(load);

    this.lastLoad = result;

    return result;
  }

  /**
   * Everything a reload replaces or copies, to be compared by identity. By
   * content, a rule added and taken away again would look like no change,
   * while the storage may have been read in between.
   */
  private fingerprint(): readonly unknown[] {
    const assertions = ['p', 'g'].flatMap(section => [...(this.model.model.get(section)?.values() ?? [])]);

    return [
      this.rewrite,
      this.model,
      ...assertions.flatMap(({ policy }) => [policy, ...policy]),
      ...[...this.rmMap].flatMap(([key, manager]) => [
        key,
        manager,
        ...(isCopyable(manager) ? Object.values(manager) : []),
      ]),
    ];
  }

  private async reload(attemptsLeft: number): Promise<void> {
    if (attemptsLeft === 0) {
      throw new Error('[MemberBase] Casbin rules kept changing while they were being reloaded; the current ones stay.');
    }

    const before = this.fingerprint();
    const copiesManagers = this.autoBuildRoleLinks && [...this.rmMap.values()].every(isCopyable);

    // casbin's own loadPolicy, run on an object that reads through to this
    // enforcer for everything but what it fills in. Links are left for later:
    // a role manager in use must not see rules that may yet be thrown away.
    const next = Object.create(this) as this;

    next.model = withoutPolicy(this.model);
    next.autoBuildRoleLinks = false;

    await super.loadPolicy.call(next);

    if (copiesManagers) {
      next.rmMap = new Map(
        await Promise.all(
          [...this.rmMap].map(async ([key, manager]): Promise<[string, RoleManager]> => [
            key,
            await emptyCopyOf(manager),
          ]),
        ),
      );

      await next.buildRoleLinks();
    }

    // A rule added or removed here since the read began may be missing from
    // what was read, and putting that in place would undo it: a role just
    // taken away would be back.
    if (!isUnchanged(before, this.fingerprint())) return this.reload(attemptsLeft - 1);

    this.model = next.model;

    if (copiesManagers) {
      this.rmMap = next.rmMap;
    } else if (this.autoBuildRoleLinks) {
      await this.rebuildLinksInPlace();
    }
  }

  /** Again if a rule changed meanwhile, which the rebuild may have missed or undone. */
  private async rebuildLinksInPlace(): Promise<void> {
    const policies = (): readonly unknown[] =>
      [...(this.model.model.get('g')?.values() ?? [])].flatMap(({ policy }) => [policy, ...policy]);

    const before = policies();

    await this.buildRoleLinks();

    if (!isUnchanged(before, policies())) await this.rebuildLinksInPlace();
  }
}
