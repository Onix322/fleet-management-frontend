import { InjectionToken, Signal, signal } from '@angular/core';
import type { CapabilityApi } from './capability-registry.service';
import type { EventBusApi } from './platform-bus';

/** Settings scoped to the calling plugin; keys of other plugins are unreachable. */
export interface PluginSettingsApi {
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
}

/**
 * What a plugin receives when the platform activates it.
 *
 * This is the plugin's whole contact surface with the platform: no global
 * service lookups, no imports from the shell, no imports from other plugins.
 */
export interface PluginContext {
  readonly pluginId: string;
  readonly sdkVersion: string;
  readonly capabilities: CapabilityApi;
  readonly bus: EventBusApi;
  readonly settings: PluginSettingsApi;
  navigate(route: string): Promise<boolean>;
  readonly permissions: Signal<ReadonlySet<string>>;
}

/**
 * Permissions are a platform concern; a plugin only reads the set it gets.
 * The default is intentionally permissive until real roles are wired in.
 */
export const FLEET_PERMISSIONS = new InjectionToken<Signal<ReadonlySet<string>>>(
  'FLEET_PERMISSIONS',
  {
    factory: () =>
      signal<ReadonlySet<string>>(new Set(['*'])).asReadonly(),
  },
);
