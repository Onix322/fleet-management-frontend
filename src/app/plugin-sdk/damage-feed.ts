import { Signal } from '@angular/core';
import { Unsubscribable } from 'rxjs';
import { createCapability } from './capability';

/**
 * A self-describing damage that does not leak the owner's internal model.
 * This is the shape exchanged between the plugin that owns damages and the
 * plugins that display them (for example the vehicle page).
 *
 * It mirrors the fields the backend exposes for a damage report; the owner
 * maps its `ReportDamage` DTO into this projection at the plugin boundary.
 */
export interface DamageItem {
  id: string;
  /** Owning vehicle, when the report carries one. */
  vehicleId: string | null;
  /** Denormalised vehicle identity so a list can lead with it. */
  vehicleLabel: string;
  title: string;
  description: string | null;
  type: string | null;
  status: string | null;
  /** When the damage was reported (epoch milliseconds). */
  reportedAt: number | null;
  /** When the report was last updated (epoch milliseconds). */
  updatedAt: number | null;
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

export const DAMAGE_FEED_CAPABILITY = createCapability<DamageFeedProvider>('damages.feed', 2);
