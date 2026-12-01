import { TestBed } from '@angular/core/testing';
import { createCapability } from './capability';
import { CapabilityRegistryService } from './capability-registry.service';
import type { FleetPlugin } from './plugin.models';
import { provideFleetPlugins } from './provide-plugins';
import { alertsPlugin } from '../plugins/alerts/alerts.plugin';
import { damagesPlugin } from '../plugins/damages/damages.plugin';
import { dashboardPlugin } from '../plugins/dashboard/dashboard.plugin';
import { fleetPlugin } from '../plugins/fleet/fleet.plugin';
import { reportsPlugin } from '../plugins/reports/reports.plugin';
import { SUMMARY_CAPABILITY } from './summary';
import { DAMAGE_FEED_CAPABILITY } from './damage-feed';

function plugin(definition: Partial<FleetPlugin> & Pick<FleetPlugin, 'id'>): FleetPlugin {
  return {
    name: definition.id,
    version: '1.0.0',
    sdk: '1.0.0',
    pages: [],
    ...definition,
  };
}

describe('CapabilityRegistryService', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('registers providers from plugin definitions', () => {
    const capability = createCapability<number>('test.number');

    TestBed.configureTestingModule({
      providers: [
        provideFleetPlugins([
          plugin({
            id: 'a',
            provides: [{ ref: capability, use: () => 1 }],
          }),
        ]),
      ],
    });

    const registry = TestBed.inject(CapabilityRegistryService);
    const providers = registry.all(capability);

    expect(providers).toHaveLength(1);
    expect(providers[0].pluginId).toBe('a');
    expect(providers[0].value).toBe(1);
  });

  it('instantiates providers lazily and only once', () => {
    const capability = createCapability<string>('test.greeting');
    let created = 0;

    TestBed.configureTestingModule({
      providers: [
        provideFleetPlugins([
          plugin({
            id: 'a',
            provides: [
              {
                ref: capability,
                use: () => {
                  created += 1;
                  return 'hello';
                },
              },
            ],
          }),
        ]),
      ],
    });

    const registry = TestBed.inject(CapabilityRegistryService);

    expect(created).toBe(0);
    expect(registry.all(capability).map((entry) => entry.value)).toEqual(['hello']);
    expect(registry.all(capability).map((entry) => entry.value)).toEqual(['hello']);
    expect(created).toBe(1);
  });

  it('isolates a provider that fails to initialize', () => {
    const capability = createCapability<string>('test.failing');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    TestBed.configureTestingModule({
      providers: [
        provideFleetPlugins([
          plugin({
            id: 'broken',
            provides: [
              {
                ref: capability,
                use: () => {
                  throw new Error('boom');
                },
              },
            ],
          }),
          plugin({
            id: 'healthy',
            provides: [{ ref: capability, use: () => 'ok' }],
          }),
        ]),
      ],
    });

    const registry = TestBed.inject(CapabilityRegistryService);
    const providers = registry.all(capability);

    expect(providers.map((entry) => entry.pluginId)).toEqual(['healthy']);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    // A failed provider is not retried on every read.
    registry.all(capability);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    errorSpy.mockRestore();
  });

  it('satisfies the requirements of every installed plugin', () => {
    TestBed.configureTestingModule({
      providers: [
        provideFleetPlugins([
          dashboardPlugin,
          reportsPlugin,
          damagesPlugin,
          alertsPlugin,
          fleetPlugin,
        ]),
      ],
    });

    const registry = TestBed.inject(CapabilityRegistryService);

    for (const installed of [
      dashboardPlugin,
      reportsPlugin,
      damagesPlugin,
      alertsPlugin,
      fleetPlugin,
    ]) {
      for (const required of installed.requires ?? []) {
        expect(registry.has(required), `${installed.id} requires ${required.id}`).toBe(true);
      }
    }

    expect(registry.has(SUMMARY_CAPABILITY)).toBe(true);
    expect(registry.has(DAMAGE_FEED_CAPABILITY)).toBe(true);
  });
});
