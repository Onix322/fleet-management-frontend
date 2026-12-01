import { Signal } from '@angular/core';
import { Unsubscribable } from 'rxjs';
import { createCapability } from './capability';

/**
 * Lifecycle of a damage once it reaches the fleet office.
 *
 * The SDK keeps its own projection so it never depends on the application
 * domain models. Providers and consumers map to/from their own contracts.
 */
export type DamageItemStatus = 'NEW' | 'ACKNOWLEDGED' | 'REPAIRED' | 'CHARGED';

/**
 * A self-describing damage that does not leak the owner's internal model.
 * This is the shape exchanged between the plugin that owns damages and the
 * plugins that display them (for example the vehicle page).
 */
export interface DamageItem {
  id: string;
  vehicleId: string;
  /** Denormalised vehicle identity so a list can lead with it. */
  plate: string;
  vin: string;
  occurredAt: number | null;
  reportedAt: number;
  reportedBy: string;
  mileage: number;
  /** Side/perimeter of the vehicle, as reported by the owner. */
  side: string;
  description: string;
  status: DamageItemStatus;
  photos: readonly string[];
}

/**
 * The contract a plugin implements to expose its damage feed.
 * It is read-only: consumers can display and filter, never mutate.
 */
export interface DamageFeedProvider {
  readonly loading: Signal<boolean>;
  readonly version: Signal<number>;
  readonly damages: Signal<readonly DamageItem[]>;
  /** Called by the consumer on page entry, so data is fetched lazily. */
  ensureLoaded(): void;
  refresh(): Unsubscribable;
}

export const DAMAGE_FEED_CAPABILITY = createCapability<DamageFeedProvider>('damages.feed', 1);
