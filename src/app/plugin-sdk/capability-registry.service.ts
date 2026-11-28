import {
  EnvironmentInjector,
  Injectable,
  inject,
  isDevMode,
  runInInjectionContext,
} from '@angular/core';
import { CapabilityRef, Provided } from './capability';
import { FLEET_PLUGINS } from './provide-plugins';

/**
 * The part of the registry plugins receive through their context.
 * Kept as an interface so a plugin cannot reach into registry internals.
 */
export interface CapabilityApi {
  /** Every provider of the capability, in plugin registration order. */
  all<T>(ref: CapabilityRef<T>): Provided<T>[];
  /** The first provider of the capability, or null when nobody provides it. */
  consume<T>(ref: CapabilityRef<T>): T | null;
  has(ref: CapabilityRef<unknown>): boolean;
}

interface Registration {
  pluginId: string;
  ref: CapabilityRef<unknown>;
  factory: () => unknown;
  resolved: boolean;
  failed: boolean;
  value: unknown;
}

/**
 * Runtime registry of plugin capabilities.
 *
 * Providers are registered from the plugin definitions but instantiated
 * lazily, inside the platform injector, the first time somebody consumes
 * them. That keeps bootstrap order irrelevant and lets a provider inject its
 * own plugin services without the platform knowing about them.
 *
 * A broken provider is isolated: it is reported once and simply omitted from
 * the results, so one plugin cannot take the dashboard down.
 */
@Injectable({ providedIn: 'root' })
export class CapabilityRegistryService implements CapabilityApi {
  private readonly plugins = inject(FLEET_PLUGINS);
  private readonly injector = inject(EnvironmentInjector);
  private readonly registrations: Registration[] = [];

  constructor() {
    for (const plugin of this.plugins) {
      for (const contribution of plugin.provides ?? []) {
        this.registrations.push({
          pluginId: plugin.id,
          ref: contribution.ref,
          factory: contribution.use,
          resolved: false,
          failed: false,
          value: undefined,
        });
      }
    }

    if (isDevMode()) {
      this.validate();
    }
  }

  all<T>(ref: CapabilityRef<T>): Provided<T>[] {
    const providers: Provided<T>[] = [];

    for (const registration of this.registrations) {
      if (
        registration.ref.id !== ref.id ||
        registration.ref.version !== ref.version
      ) {
        continue;
      }

      const value = this.resolve(registration, ref.version);
      if (value != null) {
        providers.push({ pluginId: registration.pluginId, value: value as T });
      }
    }

    return providers;
  }

  consume<T>(ref: CapabilityRef<T>): T | null {
    return this.all(ref)[0]?.value ?? null;
  }

  has(ref: CapabilityRef<unknown>): boolean {
    return this.registrations.some(
      (registration) =>
        registration.ref.id === ref.id && registration.ref.version === ref.version,
    );
  }

  private resolve(registration: Registration, version: number): unknown {
    if (registration.resolved) {
      return registration.failed ? null : registration.value;
    }

    registration.resolved = true;

    try {
      registration.value = runInInjectionContext(this.injector, registration.factory);
    } catch (error) {
      registration.failed = true;
      console.error(
        `[plugin-sdk] Plugin "${registration.pluginId}" failed to provide ` +
          `"${registration.ref.id}@${version}".`,
        error,
      );
    }

    return registration.value;
  }

  /** Dev-only diagnostics: duplicates and unsatisfied requirements. */
  private validate(): void {
    const seen = new Set<string>();

    for (const registration of this.registrations) {
      const key = `${registration.pluginId}:${registration.ref.id}@${registration.ref.version}`;
      if (seen.has(key)) {
        console.error(
          `[plugin-sdk] Plugin "${registration.pluginId}" declares ` +
            `"${registration.ref.id}@${registration.ref.version}" more than once.`,
        );
      }
      seen.add(key);
    }

    for (const plugin of this.plugins) {
      for (const required of plugin.requires ?? []) {
        const satisfied = this.registrations.some(
          (registration) =>
            registration.pluginId !== plugin.id &&
            registration.ref.id === required.id &&
            registration.ref.version === required.version,
        );

        if (!satisfied) {
          console.error(
            `[plugin-sdk] Plugin "${plugin.id}" requires ` +
              `"${required.id}@${required.version}", but no installed plugin provides it.`,
          );
        }
      }
    }
  }
}
