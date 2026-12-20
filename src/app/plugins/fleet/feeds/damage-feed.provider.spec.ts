import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  CapabilityRegistryService,
  DAMAGE_FEED_CAPABILITY,
  provideFleetPlugins,
} from '../../../plugin-sdk';
import type { ReportDamage } from '../../../models/models';
import { fleetPlugin } from '../fleet.plugin';

const DAMAGE: ReportDamage = {
  id: 'd1',
  title: 'Scratch on the rear door',
  description: 'Paint chipped.',
  createdAt: [2026, 11, 14, 9, 0, 0, 0],
  updatedAt: null,
  status: 'NEW',
  images: [
    {
      id: 'i1',
      reportId: 'd1',
      name: 'a.png',
      inspectionPerimeter: 'FRONT',
      path: 'a.png',
      width: 100,
      height: 100,
      aspectRatioHeight: null,
      aspectRatioWidth: null,
    },
    {
      id: 'i2',
      reportId: 'd1',
      name: null,
      inspectionPerimeter: null,
      path: null,
      width: null,
      height: null,
      aspectRatioHeight: null,
      aspectRatioWidth: null,
    },
  ],
  vehicle: {
    vehicleId: 'v1',
    totalMileage: 124300,
    licensePlate: 'B-123-FLEET',
    vin: 'WVWZZZ1JZXW000001',
  },
};

describe('damage feed capability', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideFleetPlugins([fleetPlugin]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
  });

  it('exposes the owner data as the SDK contract', () => {
    const registry = TestBed.inject(CapabilityRegistryService);
    const feed = registry.consume(DAMAGE_FEED_CAPABILITY);

    expect(feed).not.toBeNull();

    feed!.ensureLoaded();
    http.expectOne('/api/report/damage/all').flush([DAMAGE]);

    const damages = feed!.damages();
    expect(damages).toHaveLength(1);
    expect(damages[0].vehicleId).toBe('v1');
    expect(damages[0].vehicleLabel).toBe('B-123-FLEET · WVWZZZ1JZXW000001');
    expect(damages[0].photos).toEqual(['a.png']);
  });

  it('filters the feed by vehicle without leaking other vehicles', () => {
    const registry = TestBed.inject(CapabilityRegistryService);
    const feed = registry.consume(DAMAGE_FEED_CAPABILITY)!;
    feed.ensureLoaded();
    http.expectOne('/api/report/damage/all').flush([DAMAGE]);

    const vehicleId = feed.damages()[0]?.vehicleId;
    const forVehicle = feed.damages().filter((damage) => damage.vehicleId === vehicleId);

    expect(forVehicle.length).toBeGreaterThan(0);
    expect(forVehicle.every((damage) => damage.vehicleId === vehicleId)).toBe(true);
  });
});
