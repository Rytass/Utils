import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import type { ReloadableEnforcer } from '../utils/reloadable-enforcer';
import type { MemberBaseModuleOptionsDTO } from '../typings/member-base-module-options.dto';
import { CASBIN_ENFORCER, MEMBER_BASE_MODULE_OPTIONS } from '../typings/member-base.tokens';

/** Longest delay a Node.js timer takes; anything above fires at once. */
const MAX_TIMER_SECONDS = 2_147_483;

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Keeps the Casbin rules of this process in step with the storage, when
 * `casbinWatcher` or `casbinPolicyReloadSeconds` asks for it.
 */
@Injectable()
export class CasbinPolicySyncService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CasbinPolicySyncService.name);

  private hasWarnedOfFilter = false;

  private timer: NodeJS.Timeout | null = null;

  constructor(
    @Inject(CASBIN_ENFORCER)
    private readonly enforcer: ReloadableEnforcer | null,
    @Inject(MEMBER_BASE_MODULE_OPTIONS)
    private readonly options: MemberBaseModuleOptionsDTO | undefined,
  ) {
    const { casbinWatcher: watcher, casbinPolicyReloadSeconds: seconds } = options ?? {};

    if (watcher === undefined && seconds === undefined) return;

    if (!enforcer) {
      throw new Error('[MemberBase] casbinWatcher and casbinPolicyReloadSeconds need casbinAdapterOptions.');
    }

    if (seconds !== undefined && (typeof seconds !== 'number' || !(seconds > 0) || seconds > MAX_TIMER_SECONDS)) {
      throw new Error(
        `[MemberBase] casbinPolicyReloadSeconds must be a number of seconds above 0 and up to ${MAX_TIMER_SECONDS}, ` +
          `but got: ${String(seconds)}`,
      );
    }

    if (!watcher) return;

    // casbin neither awaits update() nor catches what the callback throws, so
    // a lost connection would end the process as an unhandled rejection.
    enforcer.setWatcher({
      setUpdateCallback: (): void => watcher.setUpdateCallback((): void => void this.reload()),
      update: async (): Promise<boolean> => {
        try {
          return await watcher.update();
        } catch (error) {
          this.logger.error(`Other processes could not be told of a Casbin rule change: ${reasonOf(error)}`);

          return false;
        }
      },
    });
  }

  onApplicationBootstrap(): void {
    const seconds = this.options?.casbinPolicyReloadSeconds;

    if (seconds === undefined) return;

    this.timer = setInterval((): void => void this.reload(), seconds * 1000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async reload(): Promise<void> {
    // Reloading would replace the part the application chose to load by everything.
    if (this.enforcer?.holdsFilteredPolicy) {
      if (!this.hasWarnedOfFilter) {
        this.logger.warn('Casbin rules were loaded with a filter and are not reloaded automatically.');
        this.hasWarnedOfFilter = true;
      }

      return;
    }

    try {
      await this.enforcer?.loadPolicy();
    } catch (error) {
      this.logger.error(`Casbin rules could not be reloaded; the ones already loaded stay in use: ${reasonOf(error)}`);
    }
  }
}
