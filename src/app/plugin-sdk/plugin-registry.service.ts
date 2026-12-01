import { computed, inject, isDevMode, Service } from '@angular/core';
import { CapabilityRegistryService } from './capability-registry.service';
import { FLEET_PLUGINS } from './provide-plugins';
import {
  FleetPlugin,
  PluginDashboardWidget,
  PluginPage,
  PluginSettingsContribution,
} from './plugin.models';
import { PluginSummary, SUMMARY_CAPABILITY, SummaryProvider } from './summary';
import {of, Subscription} from 'rxjs';

/** A navigation entry already resolved to a router link. */
export interface ShellNavChild {
  id: string;
  label: string;
  icon: string;
  link: string;
  order: number;
}

/** A navigation entry already resolved to a router link. */
export interface ShellNavItem {
  id: string;
  label: string;
  icon: string;
  /** Absent for a group parent, which only toggles its submenu. */
  link?: string;
  order: number;
  /** Present when the plugin contributes several nav pages. */
  children?: ShellNavChild[];
}

export interface RegisteredDashboardWidget extends PluginDashboardWidget {
  pluginId: string;
}

export interface RegisteredSettingsSection extends PluginSettingsContribution {
  pluginId: string;
}

/**
 * One card on the dashboard.
 *
 * `auto` is true when the SDK built the card from the plugin's nav entry
 * because the plugin did not publish a summary itself.
 */
export interface DashboardSummary {
  pluginId: string;
  value: SummaryProvider;
  auto: boolean;
}

@Service()
export class PluginRegistryService {
  private readonly plugins = inject(FLEET_PLUGINS);
  private readonly capabilities = inject(CapabilityRegistryService);

  readonly all = this.plugins;

  /**
   * Pages that opted into the nav pill, sorted by their preferred order.
   *
   * A plugin with one nav page is a flat entry, as before. A plugin with
   * several nav pages renders a single parent entry that expands into its
   * pages, so the shell never grows one top-level icon per subpage.
   */
  readonly navItems = computed<ShellNavItem[]>(() => {
    const items: ShellNavItem[] = [];

    for (const plugin of this.plugins) {
      const navPages = plugin.pages.filter((page) => page.nav != null);
      if (navPages.length === 0) {
        continue;
      }

      const linkFor = (page: PluginPage): string =>
        // The first page is the plugin home, so link to /plugins/:id.
        // This also keeps the nav item active on detail pages such as
        // /plugins/fleet/vehicle/v1.
        plugin.pages[0] === page ? `/plugins/${plugin.id}` : this.pageLink(plugin.id, page.id);

      if (navPages.length === 1) {
        const page = navPages[0];
        items.push({
          id: `${plugin.id}:${page.id}`,
          label: page.nav!.label,
          icon: page.nav!.icon,
          link: linkFor(page),
          order: page.nav!.order ?? 100,
        });
        continue;
      }

      const children: ShellNavChild[] = navPages
        .map((page) => ({
          id: `${plugin.id}:${page.id}`,
          label: page.nav!.label,
          icon: page.nav!.icon,
          link: linkFor(page),
          order: page.nav!.order ?? 100,
        }))
        .sort((a, b) => a.order - b.order);

      const parent = plugin.navGroup ?? navPages[0].nav!;

      items.push({
        id: plugin.id,
        label: parent.label,
        icon: parent.icon,
        order: parent.order ?? children[0].order,
        children,
      });
    }

    return items.sort((a, b) => a.order - b.order);
  });

  readonly dashboardWidgets = computed<RegisteredDashboardWidget[]>(() =>
    this.plugins
      .flatMap((plugin) =>
        (plugin.dashboard ?? []).map((widget) => ({ ...widget, pluginId: plugin.id })),
      )
      .sort((a, b) => (a.order ?? 100) - (b.order ?? 100)),
  );

  /**
   * One card per plugin that participates in the dashboard, honouring the
   * plugin's `dashboardSummary` policy:
   *
   * - `custom`: its summary capability, or nothing when it forgot to provide one
   * - `auto`: its summary capability, otherwise a minimal SDK-built card
   * - `none`: never shown on the dashboard
   */
  readonly dashboardSummaries = computed<DashboardSummary[]>(() => {
    const providers = new Map(
      this.capabilities
        .all(SUMMARY_CAPABILITY)
        .map((provider) => [provider.pluginId, provider.value] as const),
    );

    const summaries: DashboardSummary[] = [];

    for (const plugin of this.plugins) {
      const mode = plugin.dashboardSummary ?? 'none';

      if (mode === 'none') {
        continue;
      }

      const provider = providers.get(plugin.id);
      if (provider) {
        summaries.push({ pluginId: plugin.id, value: provider, auto: false });
        continue;
      }

      if (mode === 'auto') {
        summaries.push({
          pluginId: plugin.id,
          value: this.createAutoSummary(plugin),
          auto: true,
        });
      }
    }

    return summaries;
  });

  readonly settingsSections = computed<RegisteredSettingsSection[]>(() =>
    this.plugins
      .filter((plugin) => plugin.settings != null)
      .map((plugin) => ({ ...plugin.settings!, pluginId: plugin.id })),
  );

  constructor() {
    if (isDevMode()) {
      this.validateDashboardPolicies();
    }
  }

  getPlugin(pluginId: string): FleetPlugin | undefined {
    return this.plugins.find((plugin) => plugin.id === pluginId);
  }

  getPage(pluginId: string, pageId?: string | null): PluginPage | undefined {
    const plugin = this.getPlugin(pluginId);
    if (!plugin) {
      return undefined;
    }

    return plugin.pages.find((page) => page.id === pageId) ?? plugin.pages[0];
  }

  pageLink(pluginId: string, pageId: string): string {
    return `/plugins/${pluginId}/${pageId}`;
  }

  pluginHomeLink(plugin: FleetPlugin): string | undefined {
    return plugin.pages.length > 0 ? `/plugins/${plugin.id}` : undefined;
  }

  /**
   * Fallback card for `dashboardSummary: 'auto'` plugins that publish no
   * metrics. It is still useful: it keeps the dashboard in sync with the nav.
   */
  private createAutoSummary(plugin: FleetPlugin): SummaryProvider {
    const nav = plugin.pages.find((page) => page.nav)?.nav;

    const summary = computed<PluginSummary>(() => ({
      title: nav?.label ?? plugin.name,
      icon: nav?.icon ?? 'assets/img/dashboard-layout.png',
      route: `/plugins/${plugin.id}`,
      note: 'No summary published yet.',
      metrics: [],
      updatedAt: 0,
    }));

    return {
      loading: computed(() => false),
      version: computed(() => 0),
      summary,
      ensureLoaded: () => undefined,
      refresh: () => new Subscription()
    };
  }

  private validateDashboardPolicies(): void {
    for (const plugin of this.plugins) {
      const mode = plugin.dashboardSummary;
      const inNav = plugin.pages.some((page) => page.nav);
      const providesSummary = (plugin.provides ?? []).some(
        (contribution) =>
          contribution.ref.id === SUMMARY_CAPABILITY.id &&
          contribution.ref.version === SUMMARY_CAPABILITY.version,
      );

      if (!mode && inNav) {
        console.warn(
          `[plugin-sdk] Plugin "${plugin.id}" is in the nav but does not declare ` +
            `dashboardSummary ('auto' | 'none' | 'custom'). Defaulting to 'none'.`,
        );
      }

      if (mode === 'custom' && !providesSummary) {
        console.error(
          `[plugin-sdk] Plugin "${plugin.id}" declares dashboardSummary: 'custom' ` +
            `but publishes no "${SUMMARY_CAPABILITY.id}@${SUMMARY_CAPABILITY.version}" capability.`,
        );
      }
    }
  }
}
