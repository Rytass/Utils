import { Logger } from '@nestjs/common';
import { type Adapter, DefaultRoleManager, Helper, type Model, newModelFromString, type Watcher } from 'casbin';
import { CASBIN_MODEL } from '../src/constants/casbin-models/rbac-with-domains';
import { CasbinPolicySyncService } from '../src/services/casbin-policy-sync.service';
import type { MemberBaseModuleOptionsDTO } from '../src/typings/member-base-module-options.dto';
import { ReloadableEnforcer } from '../src/utils/reloadable-enforcer';

const DOMAIN = 'd';

/** A policy table two processes can share, whose reads can be held and made to fail. */
class SharedTable {
  rules: readonly string[] = [];

  failing = false;

  reads = 0;

  private gate: Promise<void> = Promise.resolve();

  hold(): () => void {
    let release: () => void = () => undefined;

    this.gate = new Promise(resolve => {
      release = resolve;
    });

    return release;
  }

  adapter(): Adapter & Record<string, unknown> {
    const line = (ptype: string, rule: string[]): string => [ptype, ...rule].join(', ');

    return {
      loadPolicy: async (model: Model): Promise<void> => {
        this.reads += 1;

        // As a database would: what is returned is what was there when asked.
        const snapshot = this.rules;

        await this.gate;

        if (this.failing) throw new Error('connection lost');

        snapshot.forEach(rule => Helper.loadPolicyLine(rule, model));
      },
      savePolicy: async (): Promise<boolean> => true,
      addPolicy: async (_section: string, ptype: string, rule: string[]): Promise<void> => {
        this.rules = [...this.rules, line(ptype, rule)];
      },
      removePolicy: async (_section: string, ptype: string, rule: string[]): Promise<void> => {
        this.rules = this.rules.filter(existing => existing !== line(ptype, rule));
      },
      removeFilteredPolicy: async (): Promise<void> => undefined,
      updatePolicy: async (_section: string, ptype: string, from: string[], to: string[]): Promise<void> => {
        this.rules = this.rules.map(rule => (rule === line(ptype, from) ? line(ptype, to) : rule));
      },
      loadFilteredPolicy: async (model: Model, text: string): Promise<void> => {
        await this.gate;
        this.rules.filter(rule => rule.includes(text)).forEach(rule => Helper.loadPolicyLine(rule, model));
      },
      // As typeorm-adapter's once a filter was used: true for good.
      isFiltered: (): boolean => true,
    };
  }
}

const createEnforcer = async (table: SharedTable): Promise<ReloadableEnforcer> => {
  const enforcer = new ReloadableEnforcer();

  await enforcer.initWithModelAndAdapter(newModelFromString(CASBIN_MODEL), table.adapter());

  return enforcer;
};

const settle = (): Promise<void> => new Promise(resolve => setImmediate(resolve));

describe('reloading Casbin rules', () => {
  let table: SharedTable;
  let enforcer: ReloadableEnforcer;

  const allowed = (user: string): Promise<boolean> => enforcer.enforce(user, DOMAIN, 'doc', 'read');

  beforeEach(async () => {
    table = new SharedTable();
    table.rules = ['p, reader, d, doc, read', 'g, alice, reader, d'];
    enforcer = await createEnforcer(table);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('should pick up what another process granted and revoked', async () => {
    const other = await createEnforcer(table);

    await other.addGroupingPolicy('bob', 'reader', DOMAIN);
    await other.removeGroupingPolicy('alice', 'reader', DOMAIN);

    expect([await allowed('alice'), await allowed('bob')]).toEqual([true, false]);

    await enforcer.loadPolicy();

    expect([await allowed('alice'), await allowed('bob')]).toEqual([false, true]);
  });

  it('should keep answering with the current rules while the storage is read', async () => {
    const release = table.hold();
    const reload = enforcer.loadPolicy();

    await settle();

    expect(await allowed('alice')).toBe(true);
    expect(enforcer.enforceSync('alice', DOMAIN, 'doc', 'read')).toBe(true);

    release();
    await reload;

    expect(await allowed('alice')).toBe(true);
  });

  it('should keep the current rules when the storage cannot be read, and recover', async () => {
    table.failing = true;

    await expect(enforcer.loadPolicy()).rejects.toThrow('connection lost');
    expect(await allowed('alice')).toBe(true);

    table.failing = false;
    table.rules = [];
    await enforcer.loadPolicy();

    expect(await allowed('alice')).toBe(false);
  });

  it('should not undo a change made here while the storage was being read', async () => {
    const release = table.hold();
    const reload = enforcer.loadPolicy();

    await settle();
    await enforcer.removeGroupingPolicy('alice', 'reader', DOMAIN);
    await enforcer.addGroupingPolicy('bob', 'reader', DOMAIN);
    release();
    await reload;

    expect([await allowed('alice'), await allowed('bob')]).toEqual([false, true]);
  });

  it('should not bring back a role granted and revoked while the storage was being read', async () => {
    const before = enforcer.getAdapter();
    const reading = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();

    enforcer.setAdapter({
      ...before,
      loadPolicy: async (model: Model): Promise<void> => {
        await reading.promise;
        await before.loadPolicy(model);
        await release.promise;
      },
    } as Adapter);

    const reload = enforcer.loadPolicy();

    await settle();
    await enforcer.addGroupingPolicy('bob', 'reader', DOMAIN);
    reading.resolve();
    await settle();
    await enforcer.removeGroupingPolicy('bob', 'reader', DOMAIN);
    release.resolve();
    await reload;

    expect([await allowed('alice'), await allowed('bob')]).toEqual([true, false]);
  });

  it('should not bring back a role given back and forth with the same arrays', async () => {
    const adapter = enforcer.getAdapter();
    const [alice, carol] = [
      ['alice', 'reader', DOMAIN],
      ['carol', 'reader', DOMAIN],
    ];

    await enforcer.updateGroupingPolicy(alice, carol);

    const toRead = Promise.withResolvers<void>();
    const toFinish = Promise.withResolvers<void>();

    enforcer.setAdapter({
      ...adapter,
      loadPolicy: async (model: Model): Promise<void> => {
        await toRead.promise;
        await adapter.loadPolicy(model);
        await toFinish.promise;
      },
    } as Adapter);

    const reload = enforcer.loadPolicy();

    await settle();
    await enforcer.updateGroupingPolicy(carol, alice);
    toRead.resolve();
    await settle();
    await enforcer.updateGroupingPolicy(alice, carol);
    toFinish.resolve();
    await reload;

    expect([await allowed('alice'), await allowed('carol')]).toEqual([false, true]);
  });

  it('should not bring back a revoked role through a role manager of the application', async () => {
    class OwnRoleManager extends DefaultRoleManager {}

    enforcer.setRoleManager(new OwnRoleManager(10));
    await enforcer.buildRoleLinks();

    const release = table.hold();
    const reload = enforcer.loadPolicy();

    await settle();
    await enforcer.removeGroupingPolicy('alice', 'reader', DOMAIN);
    table.failing = true;
    release();

    await expect(reload).rejects.toThrow('connection lost');
    expect(await allowed('alice')).toBe(false);
  });

  it('should keep a matching function set during a reload', async () => {
    const release = table.hold();
    const reload = enforcer.loadPolicy();

    await settle();
    await enforcer.addNamedMatchingFunc('g', (name, pattern) => pattern === '*' || name === pattern);
    table.rules = ['p, reader, d, doc, read', 'g, *, reader, d'];
    release();
    await reload;

    expect(await allowed('anyone')).toBe(true);
  });

  it('should leave the links to an application that builds them itself', async () => {
    enforcer.enableAutoBuildRoleLinks(false);
    table.rules = [...table.rules, 'g, bob, reader, d'];
    await enforcer.loadPolicy();

    expect([await allowed('alice'), await allowed('bob')]).toEqual([true, false]);

    await enforcer.buildRoleLinks();

    expect([await allowed('alice'), await allowed('bob')]).toEqual([true, true]);
  });

  it('should answer a call made during a reload with one that starts after it', async () => {
    const before = table.reads;
    const release = table.hold();
    const first = enforcer.loadPolicy();

    await settle();
    table.rules = [];

    const second = enforcer.loadPolicy();
    const third = enforcer.loadPolicy();

    release();
    await Promise.all([first, second, third]);

    expect(await allowed('alice')).toBe(false);
    expect(table.reads - before).toBe(2);
  });

  it('should keep the matching functions and role managers the application set', async () => {
    await enforcer.addNamedMatchingFunc('g', (name, pattern) => pattern === '*' || name === pattern);
    table.rules = ['p, reader, d, doc, read', 'g, *, reader, d'];
    await enforcer.loadPolicy();

    expect(await allowed('anyone')).toBe(true);

    class OwnRoleManager extends DefaultRoleManager {}

    const own = new OwnRoleManager(10);

    enforcer.setRoleManager(own);
    table.rules = ['p, reader, d, doc, read', 'g, carol, reader, d'];
    await enforcer.loadPolicy();

    expect(enforcer.getRoleManager()).toBe(own);
    expect([await allowed('carol'), await allowed('anyone')]).toEqual([true, false]);
  });

  describe('CasbinPolicySyncService', () => {
    const create = (
      options: MemberBaseModuleOptionsDTO,
      target: ReloadableEnforcer | null = enforcer,
    ): CasbinPolicySyncService => new CasbinPolicySyncService(target, options);

    const createWatcher = (
      update: () => Promise<boolean> = async () => true,
    ): { watcher: Watcher; notify: () => void } => {
      const callbacks: (() => void)[] = [];

      return {
        watcher: {
          setUpdateCallback: (callback: () => void) => callbacks.push(callback),
          update,
        } as unknown as Watcher,
        notify: (): void => callbacks.forEach(callback => callback()),
      };
    };

    it('should do nothing unless asked to', () => {
      const setInterval = jest.spyOn(global, 'setInterval');

      create({}).onApplicationBootstrap();
      create({}, null).onApplicationBootstrap();

      expect(setInterval).not.toHaveBeenCalled();
    });

    it('should reload at the interval, survive a failure, and stop with the module', async () => {
      jest.useFakeTimers({ doNotFake: ['setImmediate'] });

      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const service = create({ casbinPolicyReloadSeconds: 5 });

      service.onApplicationBootstrap();
      table.failing = true;
      jest.advanceTimersByTime(5000);
      await settle();

      expect(error).toHaveBeenCalledWith(expect.stringContaining('connection lost'));
      expect(await allowed('alice')).toBe(true);

      table.failing = false;
      table.rules = [];
      jest.advanceTimersByTime(5000);
      await settle();

      expect(await allowed('alice')).toBe(false);

      const { reads } = table;

      service.onModuleDestroy();
      jest.advanceTimersByTime(60_000);
      await settle();

      expect(table.reads).toBe(reads);
    });

    it('should reload when the watcher says so, and tell it of a change made here', async () => {
      const update = jest.fn(async () => true);
      const { watcher, notify } = createWatcher(update);

      create({ casbinWatcher: watcher });
      table.rules = [];
      notify();
      await settle();

      expect(await allowed('alice')).toBe(false);

      await enforcer.addGroupingPolicy('bob', 'reader', DOMAIN);

      expect(update).toHaveBeenCalledTimes(1);
    });

    it('should not replace rules being loaded with a filter, until all are loaded again', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const { watcher, notify } = createWatcher();

      table.rules = ['p, alice, d, doc, read', 'p, bob, d, doc, read'];
      create({ casbinWatcher: watcher });

      const release = table.hold();
      const load = enforcer.loadFilteredPolicy('alice');

      await settle();
      notify();
      release();
      await load;
      notify();
      await settle();

      expect([await allowed('alice'), await allowed('bob')]).toEqual([true, false]);
      expect(warn).toHaveBeenCalledTimes(1);

      await enforcer.loadPolicy();
      expect(await allowed('bob')).toBe(true);

      table.rules = [];
      notify();
      await settle();
      expect(await allowed('bob')).toBe(false);
    });

    it('should not lose a filter asked for during a reload', async () => {
      table.rules = ['p, alice, d, doc, read', 'p, bob, d, doc, read'];

      const release = table.hold();
      const reload = enforcer.loadPolicy();

      await settle();

      const load = enforcer.loadFilteredPolicy('alice');

      release();
      await Promise.all([reload, load]);

      expect(enforcer.holdsFilteredPolicy).toBe(true);
      expect([await allowed('alice'), await allowed('bob')]).toEqual([true, false]);
    });

    it('should not let a broken watcher end the process or fail the change', async () => {
      const error = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      const { watcher } = createWatcher(async () => {
        throw new Error('redis is gone');
      });

      create({ casbinWatcher: watcher });

      await expect(enforcer.addGroupingPolicy('bob', 'reader', DOMAIN)).resolves.toBe(true);
      await settle();

      expect(error).toHaveBeenCalledWith(expect.stringContaining('redis is gone'));
    });

    it.each([0, -1, Number.NaN, Infinity, 2_147_484])('should refuse an interval of %s seconds', seconds => {
      expect(() => create({ casbinPolicyReloadSeconds: seconds })).toThrow('casbinPolicyReloadSeconds');
    });

    it('should refuse to be asked for without an enforcer', () => {
      expect(() => create({ casbinPolicyReloadSeconds: 5 }, null)).toThrow('casbinAdapterOptions');
    });
  });
});
