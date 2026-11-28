import { Injectable, Signal, WritableSignal, signal } from '@angular/core';

/**
 * Events carry intent and identifiers, never business data. Data is read
 * through capabilities; the bus only says that something happened.
 */
export interface PlatformEvents {
  'fleet:open-vehicle': { vehicleId: string };
  'reports:open': { reportId: string };
  'data:invalidated': { owner: string; scope?: string };
}

export type PlatformEventName = keyof PlatformEvents;

export type PlatformEventListener<K extends PlatformEventName> = (
  payload: PlatformEvents[K],
) => void;

export interface EventBusApi {
  publish<K extends PlatformEventName>(name: K, payload: PlatformEvents[K]): void;
  /** Signal holding the latest payload; useful inside computed/effect. */
  last<K extends PlatformEventName>(name: K): Signal<PlatformEvents[K] | null>;
  /** Imperative subscription. Returns an unsubscribe function. */
  on<K extends PlatformEventName>(
    name: K,
    listener: PlatformEventListener<K>,
  ): () => void;
}

/**
 * Cross-plugin event bus.
 *
 * Plugins never import each other to react to an action: the sender publishes
 * an intent, and any plugin that cares subscribes. Subscriptions are owned by
 * the plugin that created them (usually in `activate`).
 */
@Injectable({ providedIn: 'root' })
export class PlatformBusService implements EventBusApi {
  private readonly streams = new Map<PlatformEventName, WritableSignal<unknown>>();
  private readonly listeners = new Map<
    PlatformEventName,
    Set<(payload: unknown) => void>
  >();

  publish<K extends PlatformEventName>(name: K, payload: PlatformEvents[K]): void {
    this.streamFor(name).set(payload);

    for (const listener of this.listeners.get(name) ?? []) {
      listener(payload);
    }
  }

  last<K extends PlatformEventName>(name: K): Signal<PlatformEvents[K] | null> {
    return this.streamFor(name).asReadonly() as Signal<PlatformEvents[K] | null>;
  }

  on<K extends PlatformEventName>(
    name: K,
    listener: PlatformEventListener<K>,
  ): () => void {
    const listeners = this.listeners.get(name) ?? new Set<(payload: unknown) => void>();
    const wrapped = listener as (payload: unknown) => void;

    listeners.add(wrapped);
    this.listeners.set(name, listeners);

    return () => listeners.delete(wrapped);
  }

  private streamFor(name: PlatformEventName): WritableSignal<unknown> {
    let stream = this.streams.get(name);

    if (!stream) {
      stream = signal<unknown>(null);
      this.streams.set(name, stream);
    }

    return stream;
  }
}
