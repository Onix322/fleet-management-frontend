import {Signal, computed, signal} from '@angular/core';
import {BehaviorSubject, Observable, Subject, Subscribable, Subscription, Unsubscribable} from 'rxjs';

export interface LazyDataStoreOptions {
  /** Optional sessionStorage key. Cached data survives a page reload. */
  cacheKey?: string | ((param?: any) => string | undefined);
  /** How long cached data is trusted before a background refresh. */
  maxAgeMs?: number;
}

interface CachedEntry {
  data: unknown;
  savedAt: number;
}

const DEFAULT_MAX_AGE_MS = 5 * 60 * 1000;

/**
 * Small cache for plugin data.
 *
 * - nothing is fetched until `ensureLoaded()` is called
 * - the first successful fetch is cached in memory and, when `cacheKey` is
 *   set, in sessionStorage as well
 * - `initialLoading` is only true while there is no data, so revisiting a page
 *   never shows the skeleton again
 * - stale data is shown immediately and refreshed in the background
 * - `set()` lets an observer/polling/websocket push a new value; every change
 *   bumps `version`, which components use to replay their update animation
 */
export class LazyDataStore<T> {
  private readonly _data = signal<T | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<unknown>(null);
  private readonly _version = signal(0);
  private loadPromise: Unsubscribable | undefined;
  private readonly cacheKeyOption: string | ((param?: any) => string | undefined) | undefined;
  private readonly maxAgeMs: number;
  private savedAt = 0;
  private param: unknown = undefined;
  private hydrated = false;
  private loadToken = 0;

  readonly data = this._data.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly version = this._version.asReadonly();

  readonly hasData = computed(() => this._data() !== null);
  /** Show skeletons only while there is no cached data, never on revisits. */
  readonly initialLoading = computed(() => this._loading() && !this.hasData());
  /** A background refresh with cached data still on screen. */
  readonly refreshing = computed(() => this._loading() && this.hasData());

  constructor(
    private readonly loader: (param?: any) => Subscribable<T>,
    options?: LazyDataStoreOptions,
  ) {
    this.cacheKeyOption = options?.cacheKey;
    this.maxAgeMs = options?.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
    // Hydration is deferred to ensureLoaded(): a key built from the param is
    // not resolvable until the param is known.
  }

  ensureLoaded(param?: any): void {
    const changed = param !== this.param;
    this.param = param;

    if (changed) {
      // A different resource was requested: drop the in-flight request and
      // the previous resource's data so it never shows under the new id.
      this.loadPromise?.unsubscribe();
      this.loadPromise = undefined;
      this._loading.set(false);
      this._data.set(null);
      this._error.set(null);
      this.savedAt = 0;
    }

    // The cache key may depend on the param, so hydrate once it is known.
    if (changed || !this.hydrated) {
      this.hydrated = true;
      this.hydrate();
    }

    if (this.hasData() && !this.isStale()) {
      return;
    }

    if (this._loading()) {
      return;
    }

    void this.load();
  }

  refresh(): Unsubscribable {
    return this.load();
  }

  /** Drop cached data (memory + sessionStorage) so the next read refetches. */
  invalidate(param?: any): void {
    const target = param === undefined ? this.param : param;
    const key = this.resolveCacheKey(target);
    if (key && typeof sessionStorage !== 'undefined') {
      try {
        sessionStorage.removeItem(key);
      } catch {
        // Ignore storage failures.
      }
    }

    if (param !== undefined && param !== this.param && this.param !== undefined) {
      return;
    }

    ++this.loadToken;
    this.loadPromise?.unsubscribe();
    this.loadPromise = undefined;
    this._loading.set(false);
    this._data.set(null);
    this._error.set(null);
    this.savedAt = 0;
    this.hydrated = false;
  }

  /** Push a value from an observer, polling loop or websocket. */
  set(data: T): void {
    this._data.set(data);
    this._error.set(null);
    this.savedAt = Date.now();
    this.persist(data);
    this._version.update((version) => version + 1);
  }

  private load(): Unsubscribable {
    const token = ++this.loadToken;
    this.loadPromise?.unsubscribe();
    this._loading.set(true);

    this.loadPromise = this.loader(this.param).subscribe({
      next: (data) => {
        if (token === this.loadToken) this.set(data);
      },
      error: (error) => {
        if (token === this.loadToken) this._error.set(error);
      },
      complete: () => {
        if (token === this.loadToken) {
          this._loading.set(false);
          this.loadPromise = undefined;
        }
      },
    });

    return this.loadPromise;
  }


  private isStale(): boolean {
    return this.savedAt === 0 || Date.now() - this.savedAt > this.maxAgeMs;
  }

  /** Resolves the sessionStorage key for the current param, if any. */
  private cacheKey(): string | undefined {
    return this.resolveCacheKey(this.param);
  }

  private resolveCacheKey(param: unknown): string | undefined {
    if (!this.cacheKeyOption) {
      return undefined;
    }

    return typeof this.cacheKeyOption === 'function'
      ? this.cacheKeyOption(param)
      : this.cacheKeyOption;
  }

  private hydrate(): void {
    const key = this.cacheKey();
    if (!key || typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) {
        return;
      }

      const parsed: unknown = JSON.parse(raw);
      if (!this.isCachedEntry(parsed)) {
        return;
      }

      this._data.set(parsed.data as T);
      this.savedAt = parsed.savedAt;
      this._version.set(1);
    } catch {
      // Ignore corrupt cache entries and fall back to a normal fetch.
    }
  }

  private persist(data: T): void {
    const key = this.cacheKey();
    if (!key || typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({data, savedAt: this.savedAt} satisfies CachedEntry),
      );
    } catch {
      // A full or blocked storage must never break the UI.
    }
  }

  private isCachedEntry(value: unknown): value is CachedEntry {
    return (
      typeof value === 'object' &&
      value !== null &&
      'data' in value &&
      'savedAt' in value &&
      typeof (value as { savedAt: unknown }).savedAt === 'number'
    );
  }
}
