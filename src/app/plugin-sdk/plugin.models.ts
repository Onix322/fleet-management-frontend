import { Type } from '@angular/core';
import type { CapabilityRef } from './capability';
import type { PluginContext } from './plugin-context';

/** How much of the dashboard grid a plugin widget occupies. */
export type PluginWidgetSize = 'small' | 'medium' | 'large' | 'full';

/**
 * A quick-info widget a plugin contributes to the main dashboard.
 * The plugin owns the component; the SDK owns the slot and the sizing.
 */
export interface PluginDashboardWidget {
  id: string;
  size?: PluginWidgetSize;
  /** Position on the dashboard. Lower first; defaults to 100. */
  order?: number;
  component: Type<unknown>;
  inputs?: Record<string, unknown>;
}

/** A capability the plugin publishes to the platform. */
export interface PluginCapabilityContribution<T = unknown> {
  ref: CapabilityRef<T>;
  /**
   * Instantiated lazily, inside the platform injector, the first time a
   * consumer asks for the capability. Use `inject()` inside it to reach the
   * plugin's own services.
   */
  use: () => T;
}

/** A page entry in the shell navigation. */
export interface PluginNavItem {
  label: string;
  icon: string;
  order?: number;
  /**
   * Render this page inside another plugin's nav group (the owning plugin's
   * id, e.g. `'reports'`) instead of as its own top-level entry. When the
   * target group does not exist the page falls back to a flat entry, so it
   * never disappears.
   */
  group?: string;
}

/** One page owned by a plugin. */
export interface PluginPage {
  id: string;
  title: string;
  component: Type<unknown>;
  inputs?: Record<string, unknown>;
  /**
   * Maps the optional detail segment of a plugin URL to component inputs.
   * Used for detail pages such as /plugins/fleet/vehicle/v1.
   */
  buildInputs?: (detailId: string | null) => Record<string, unknown>;
  /** When present, the page appears in the nav pill. */
  nav?: PluginNavItem;
}export type PluginSettingFieldType = 'toggle' | 'text' | 'select';

export interface PluginSettingOption {
  label: string;
  value: string;
}

/** A setting a plugin adds to the settings area. */
export interface PluginSettingField {
  key: string;
  label: string;
  type: PluginSettingFieldType;
  description?: string;
  defaultValue?: string | boolean;
  options?: PluginSettingOption[];
}

export interface PluginSettingsContribution {
  title: string;
  description?: string;
  fields: PluginSettingField[];
}

/**
 * How a plugin participates in the dashboard summary area.
 *
 * - `custom`: publish a `SUMMARY_CAPABILITY`; required, validated in dev
 * - `auto`: publish one, or let the SDK build a minimal card from the nav entry
 * - `none`: opt out explicitly, even if a summary is published
 */
export type PluginDashboardSummaryPolicy = 'auto' | 'none' | 'custom';

/** The public contract every feature plugin implements. */
export interface FleetPlugin {
  id: string;
  name: string;
  /** Version of the plugin itself. */
  version: string;
  /** SDK contract version the plugin was built against. */
  sdk: string;
  description?: string;
  /** At least one page. The first page is the plugin home. */
  pages: PluginPage[];
  /**
   * Identity of the plugin in the shell nav when it has more than one page in
   * the nav. The nav then renders a single parent entry that expands into the
   * page entries. Falls back to the first page's `nav` when omitted.
   */
  navGroup?: PluginNavItem;
  /**
   * Dashboard participation. Missing means `'none'` with a dev warning for
   * nav plugins, so the choice is always explicit.
   */
  dashboardSummary?: PluginDashboardSummaryPolicy;
  /** Capabilities this plugin consumes. Validated at startup in dev mode. */
  requires?: readonly CapabilityRef<unknown>[];
  /** Capabilities this plugin publishes for other plugins. */
  provides?: readonly PluginCapabilityContribution[];
  /** Quick-info widgets for the main dashboard. */
  dashboard?: PluginDashboardWidget[];
  /** Settings shown under Settings. */
  settings?: PluginSettingsContribution;
  /**
   * Runs once when the platform starts, before any page is rendered.
   * The place for event subscriptions and other side effects.
   */
  activate?: (context: PluginContext) => void;
}

/** Identity helper that keeps plugin definitions type-checked without a class. */
export function definePlugin(plugin: FleetPlugin): FleetPlugin {
  return plugin;
}
