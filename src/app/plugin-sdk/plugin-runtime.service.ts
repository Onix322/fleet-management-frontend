import {
  EnvironmentInjector,
  Injectable,
  inject,
  runInInjectionContext,
} from '@angular/core';
import { Router } from '@angular/router';
import { CapabilityRegistryService } from './capability-registry.service';
import { FLEET_PERMISSIONS, PluginContext } from './plugin-context';
import { PlatformBusService } from './platform-bus';
import { FLEET_PLUGINS } from './provide-plugins';
import { PluginSettingsService } from './plugin-settings.service';
import { SDK_VERSION } from './sdk-version';

/**
 * Starts the installed plugins once the shell is live.
 *
 * Plugins stay passive definitions until this point; activation is where
 * they subscribe to platform events or warm up their own services. Failures
 * are isolated per plugin.
 */
@Injectable({ providedIn: 'root' })
export class PluginRuntimeService {
  private readonly plugins = inject(FLEET_PLUGINS);
  private readonly injector = inject(EnvironmentInjector);
  private readonly capabilities = inject(CapabilityRegistryService);
  private readonly bus = inject(PlatformBusService);
  private readonly settings = inject(PluginSettingsService);
  private readonly router = inject(Router);
  private readonly permissions = inject(FLEET_PERMISSIONS);
  private started = false;

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;

    for (const plugin of this.plugins) {
      if (!plugin.activate) {
        continue;
      }

      try {
        runInInjectionContext(this.injector, () =>
          plugin.activate?.(this.contextFor(plugin.id)),
        );
      } catch (error) {
        console.error(
          `[plugin-sdk] Plugin "${plugin.id}" failed to activate.`,
          error,
        );
      }
    }
  }

  private contextFor(pluginId: string): PluginContext {
    return {
      pluginId,
      sdkVersion: SDK_VERSION,
      capabilities: this.capabilities,
      bus: this.bus,
      settings: {
        get: <T>(key: string, fallback: T) =>
          this.settings.get(pluginId, key, fallback),
        set: (key: string, value: unknown) =>
          this.settings.set(pluginId, key, value),
      },
      navigate: (route: string) => this.router.navigateByUrl(route),
      permissions: this.permissions,
    };
  }
}
