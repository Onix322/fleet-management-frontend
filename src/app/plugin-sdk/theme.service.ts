import { DOCUMENT, inject, Service, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

export const DEFAULT_THEME: ThemeMode = 'light';

const STORAGE_PREFIX = 'fleet-management.theme';

/**
 * Applies the color theme and remembers it per user.
 *
 * Until accounts exist, everyone shares the default scope
 * (`fleet-management.theme`). When multi-user support lands, call
 * `useUser(userId)` after sign-in: the service then reads and writes
 * `fleet-management.theme.<userId>`, so each account keeps its own choice.
 *
 * The CSS side lives in `plugin-sdk/styles/colors.css`; this service only
 * sets `data-theme` on <html> and lets CSS pick the matching palette.
 */
@Service()
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly scope = signal<string | null>(null);
  private readonly current = signal<ThemeMode>(DEFAULT_THEME);

  /** The active theme. Drives the Settings UI in the future. */
  readonly mode = this.current.asReadonly();

  constructor() {
    this.apply(this.read(this.scope()));
  }

  /**
   * Scopes the theme to a user. Pass `null` to go back to the shared default
   * (for example on sign-out, before the next user signs in).
   */
  useUser(userId: string | null): void {
    this.scope.set(userId);
    this.apply(this.read(userId));
  }

  setMode(mode: ThemeMode): void {
    this.current.set(mode);
    this.persist(this.scope(), mode);
    this.apply(mode);
  }

  toggle(): void {
    this.setMode(this.current() === 'dark' ? 'light' : 'dark');
  }

  private apply(mode: ThemeMode): void {
    this.current.set(mode);

    const root = this.document.documentElement;
    root.dataset['theme'] = mode;
    root.style.colorScheme = mode;
  }

  private read(userId: string | null): ThemeMode {
    if (typeof localStorage === 'undefined') {
      return DEFAULT_THEME;
    }

    try {
      const value = localStorage.getItem(this.storageKey(userId));
      return value === 'dark' ? 'dark' : DEFAULT_THEME;
    } catch {
      return DEFAULT_THEME;
    }
  }

  private persist(userId: string | null, mode: ThemeMode): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    try {
      localStorage.setItem(this.storageKey(userId), mode);
    } catch {
      // A full or blocked storage must never break the UI.
    }
  }

  private storageKey(userId: string | null): string {
    return userId ? `${STORAGE_PREFIX}.${userId}` : STORAGE_PREFIX;
  }
}
