import { Component, computed, inject } from '@angular/core';
import {
  HeroComponent,
  KpiItem,
  PluginDashboardComponent,
  PluginRegistryService,
  findSummaryMetric,
} from '../../plugin-sdk';

/**
 * Every metric the hero can show. The key is the `key` published by the
 * plugin's summary provider, so a plugin can change its values without the
 * dashboard knowing anything about it.
 */
const HERO_KPI_CATALOG = {
  'fleet.total': { label: 'Fleet Total', unit: 'Vehicles' },
  'fleet.active': { label: 'Fleet Active Vehicles', unit: 'Vehicles' },
  'fleet.workshop': { label: 'In Workshop', unit: 'Vehicles' },
  'fleet.averageDamage': {
    label: 'Average Damage Per Vehicle',
    unit: 'Damages',
    decimals: 1,
  },
  'reports.total': { label: 'Reports', unit: 'Total' },
  'reports.damages': { label: 'Total Damages', unit: 'Damages' },
  'reports.inProgress': { label: 'Reports In Progress', unit: 'Reports' },
  'alerts.total': { label: 'Open Alerts', unit: 'Alerts' },
  'alerts.tuv': { label: 'Expiring TÜV', unit: 'Vehicles' },
  'alerts.damages': { label: 'New Damage Alerts', unit: 'Alerts' },
} satisfies Record<string, Omit<KpiItem, 'value'>>;

type HeroKpiKey = keyof typeof HERO_KPI_CATALOG;

/**
 * Curated hero content, in display order. Change a key here to swap a KPI,
 * add one to grow the row; the hero wraps after three.
 */
const HERO_KPIS: readonly HeroKpiKey[] = [
  'fleet.total',
  'fleet.active',
  'reports.damages',
];

@Component({
  selector: 'app-dashboard-page',
  imports: [HeroComponent, PluginDashboardComponent],
  templateUrl: './dashboard-page.component.html',
  styleUrl: './dashboard-page.component.css',
})
export class DashboardPageComponent {
  private readonly registry = inject(PluginRegistryService);

  /** Plugin-owned sections, ordered by the plugin's `order`. */
  readonly sections = this.registry.dashboardWidgets;

  /** Every participating plugin summary, used by the hero and as fallback cards. */
  private readonly summaries = this.registry.dashboardSummaries();

  /** Plugins that opted in but contributed no section of their own. */
  readonly fallbackSummaries = computed(() => {
    const withSection = new Set(this.sections().map((section) => section.pluginId));
    return this.summaries.filter((summary) => !withSection.has(summary.pluginId));
  });

  /** Skeletons only until every participating plugin delivered its first summary. */
  readonly loading = computed(() =>
    this.summaries.some(
      (provider) => provider.value.summary() === null && provider.value.loading(),
    ),
  );

  /**
   * The hero reads metrics published by other plugins. A missing metric
   * renders as `'—'`, so "no data" never looks like zero.
   */
  readonly kpis = computed<readonly KpiItem[]>(() =>
    HERO_KPIS.map((key) => {
      const definition: Omit<KpiItem, 'value'> = HERO_KPI_CATALOG[key];
      const value = this.metricValue(key);

      return {
        label: definition.label,
        unit: definition.unit,
        decimals: definition.decimals ?? 0,
        value: value ?? '—',
      };
    }),
  );

  constructor() {
    // Page entry: ask each plugin for its data. Cached plugins answer instantly.
    for (const provider of this.summaries) {
      provider.value.ensureLoaded();
    }
  }

  private metricValue(key: string): number | null {
    const value = findSummaryMetric(this.summaries, key)?.value;
    return typeof value === 'number' ? value : null;
  }
}
