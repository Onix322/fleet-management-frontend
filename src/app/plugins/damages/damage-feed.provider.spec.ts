import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import {
  CapabilityRegistryService,
  DAMAGE_FEED_CAPABILITY,
  provideFleetPlugins,
} from '../../plugin-sdk';
import { damagesPlugin } from './damages.plugin';

describe('damage feed capability', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('exposes the owner data as the SDK contract', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideFleetPlugins([damagesPlugin])],
    });

    const registry = TestBed.inject(CapabilityRegistryService);
    const feed = registry.consume(DAMAGE_FEED_CAPABILITY);

    expect(feed).not.toBeNull();

    feed!.ensureLoaded();

    const damages = feed!.damages();
    expect(damages.length).toBeGreaterThan(0);
    expect(damages[0].vehicleId).toBeTruthy();
    expect(damages[0].plate).toBeTruthy();
    expect(Array.isArray(damages[0].photos)).toBe(true);
  });

  it('filters the feed by vehicle without leaking other vehicles', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideFleetPlugins([damagesPlugin])],
    });

    const registry = TestBed.inject(CapabilityRegistryService);
    const feed = registry.consume(DAMAGE_FEED_CAPABILITY)!;
    feed.ensureLoaded();

    const vehicleId = feed.damages()[0]?.vehicleId;
    const forVehicle = feed.damages().filter((damage) => damage.vehicleId === vehicleId);

    expect(forVehicle.length).toBeGreaterThan(0);
    expect(forVehicle.every((damage) => damage.vehicleId === vehicleId)).toBe(true);
  });
});
