import { InjectionToken, Provider } from '@angular/core';
import type { FleetPlugin } from './plugin.models';

/**
 * Multi token used by PluginRegistryService. Each plugin is provided
 * individually so additional plugins can be registered from other modules.
 */
export const FLEET_PLUGINS = new InjectionToken<readonly FleetPlugin[]>('FLEET_PLUGINS', {
  factory: () => [],
});

/** Registers a set of feature plugins with the application. */
export function provideFleetPlugins(plugins: readonly FleetPlugin[]): Provider[] {
  return plugins.map((plugin) => ({
    provide: FLEET_PLUGINS,
    useValue: plugin,
    multi: true,
  }));
}
