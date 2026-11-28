import { Signal, computed, signal } from '@angular/core';

export interface LazyDataStoreOptions {
  /** Optional sessionStorage key. Cached data survives a page reload. */
  cacheKey?: string;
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
  private loadPromise: Promise<void> | null = null;
  private readonly cacheKey: string | undefined;
  private readonly maxAgeMs: number;
  private savedAt = 0;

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
    private readonly loader: () => Promise<T>,
    options?: LazyDataStoreOptions,
  ) {
    this.cacheKey = options?.cacheKey;
    this.maxAgeMs = options?.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
    this.hydrate();
  }

  ensureLoaded(): void {
    if (this._loading()) {
      return;
    }

    if (this.hasData() && !this.isStale()) {
      return;
    }

    void this.load();
  }

  refresh(): Promise<void> {
    return this.load();
  }

  /** Push a value from an observer, polling loop or websocket. */
  set(data: T): void {
    this._data.set(data);
    this._error.set(null);
    this.savedAt = Date.now();
    this.persist(data);
    this._version.update((version) => version + 1);
  }

  private load(): Promise<void> {
    if (this.loadPromise) {
      return this.loadPromise;
    }

    this._loading.set(true);
    this.loadPromise = this.loader()
      .then((data) => this.set(data))
      .catch((error: unknown) => this._error.set(error))
      .finally(() => {
        this._loading.set(false);
        this.loadPromise = null;
      });

    return this.loadPromise;
  }

  private isStale(): boolean {
    return this.savedAt === 0 || Date.now() - this.savedAt > this.maxAgeMs;
  }

  private hydrate(): void {
    if (!this.cacheKey || typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      const raw = sessionStorage.getItem(this.cacheKey);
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
    if (!this.cacheKey || typeof sessionStorage === 'undefined') {
      return;
    }

    try {
      sessionStorage.setItem(
        this.cacheKey,
        JSON.stringify({ data, savedAt: this.savedAt } satisfies CachedEntry),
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
