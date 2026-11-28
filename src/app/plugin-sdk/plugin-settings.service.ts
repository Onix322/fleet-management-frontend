import { Injectable, signal } from '@angular/core';

type PluginSettingsState = Record<string, Record<string, unknown>>;

const STORAGE_KEY = 'fleet-management.plugin-settings';

/**
 * Shared settings store. Plugins can read their values from this service and
 * the Settings page writes through the same service.
 */
@Injectable({ providedIn: 'root' })
export class PluginSettingsService {
  private readonly state = signal<PluginSettingsState>(this.read());

  get<T>(pluginId: string, key: string, fallback: T): T {
    const plugin = this.state()[pluginId];
    const value = plugin?.[key];
    return (value ?? fallback) as T;
  }

  set(pluginId: string, key: string, value: unknown): void {
    this.state.update((state) => {
      const next: PluginSettingsState = {
        ...state,
        [pluginId]: {
          ...(state[pluginId] ?? {}),
          [key]: value,
        },
      };

      this.persist(next);
      return next;
    });
  }

  private read(): PluginSettingsState {
    if (typeof localStorage === 'undefined') {
      return {};
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {};
      }

      const parsed: unknown = JSON.parse(raw);
      if (!this.isRecord(parsed)) {
        return {};
      }

      const state: PluginSettingsState = {};
      for (const [pluginId, pluginValue] of Object.entries(parsed)) {
        if (this.isRecord(pluginValue)) {
          state[pluginId] = pluginValue;
        }
      }
      return state;
    } catch {
      return {};
    }
  }

  private persist(state: PluginSettingsState): void {
    if (typeof localStorage === 'undefined') {
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // A full or blocked storage must never break the UI.
    }
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
  }
}
