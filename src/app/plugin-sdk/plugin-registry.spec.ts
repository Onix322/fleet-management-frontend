import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import type { FleetPlugin, PluginPage } from './plugin.models';
import { PluginRegistryService } from './plugin-registry.service';
import { provideFleetPlugins } from './provide-plugins';
import { SUMMARY_CAPABILITY, SummaryProvider } from './summary';

class StubPage {}

const page: PluginPage = {
  id: 'overview',
  title: 'Overview',
  component: StubPage,
  nav: { label: 'Stub', icon: 'assets/img/icon.png', order: 1 },
};

function plugin(definition: Partial<FleetPlugin> & Pick<FleetPlugin, 'id'>): FleetPlugin {
  return {
    name: definition.id,
    version: '1.0.0',
    sdk: '1.0.0',
    pages: [page],
    ...definition,
  };
}

function staticProvider(summaryTitle: string): SummaryProvider {
  return {
    loading: signal(false).asReadonly(),
    version: signal(1).asReadonly(),
    summary: computed(() => ({
      title: summaryTitle,
      icon: 'assets/img/icon.png',
      route: '/plugins/stub',
      metrics: [{ key: 'stub.total', label: 'Items', value: 3 }],
      updatedAt: 1,
    })),
    ensureLoaded: () => undefined,
    refresh: () => ({ unsubscribe: () => undefined }),
  };
}

function registryWith(plugins: FleetPlugin[]): PluginRegistryService {
  TestBed.configureTestingModule({
    providers: [provideFleetPlugins(plugins)],
  });

  return TestBed.inject(PluginRegistryService);
}

describe('PluginRegistryService nav items', () => {
  const damagesPage: PluginPage = {
    id: 'damages',
    title: 'Damages',
    component: StubPage,
    nav: { label: 'Damages', icon: 'assets/img/damage.svg', order: 11 },
  };

  it('keeps a plugin with one nav page as a flat item', () => {
    const registry = registryWith([plugin({ id: 'solo' })]);

    const [item] = registry.navItems();
    expect(item.children).toBeUndefined();
    expect(item.link).toBe('/plugins/solo');
    expect(item.label).toBe('Stub');
  });

  it('groups several nav pages under a single parent entry', () => {
    const registry = registryWith([
      plugin({
        id: 'reports',
        name: 'Reports',
        navGroup: { label: 'Reports', icon: 'assets/img/graph-report.png', order: 10 },
        pages: [page, damagesPage],
      }),
    ]);

    const [item] = registry.navItems();
    expect(item.id).toBe('reports');
    expect(item.label).toBe('Reports');
    expect(item.icon).toBe('assets/img/graph-report.png');
    expect(item.link).toBeUndefined();
    expect(item.children?.map((child) => child.label)).toEqual(['Stub', 'Damages']);
    expect(item.children?.[0].link).toBe('/plugins/reports');
    expect(item.children?.[1].link).toBe('/plugins/reports/damages');
  });

  it('falls back to the first nav page when no nav group is declared', () => {
    const registry = registryWith([plugin({ id: 'plain', pages: [page, damagesPage] })]);

    const [item] = registry.navItems();
    expect(item.label).toBe('Stub');
    expect(item.icon).toBe('assets/img/icon.png');
    expect(item.children).toHaveLength(2);
  });

  it('attaches a page from another plugin to an existing group', () => {
    const damagesOverview: PluginPage = {
      id: 'overview',
      title: 'Damage Reports',
      component: StubPage,
      nav: { label: 'Damages', icon: 'assets/img/damage.svg', order: 11, group: 'reports' },
    };

    const registry = registryWith([
      plugin({
        id: 'reports',
        navGroup: { label: 'Reports', icon: 'assets/img/graph-report.png', order: 10 },
        pages: [page],
      }),
      plugin({ id: 'damages', pages: [damagesOverview] }),
    ]);

    const [item] = registry.navItems();
    expect(item.id).toBe('reports');
    expect(item.link).toBeUndefined();
    expect(item.children?.map((child) => child.label)).toEqual(['Stub', 'Damages']);
    expect(item.children?.[1].link).toBe('/plugins/damages');
  });

  it('keeps a page reachable when the target group is missing', () => {
    const registry = registryWith([
      plugin({
        id: 'damages',
        pages: [
          {
            ...page,
            nav: { ...page.nav!, group: 'reports' },
          },
        ],
      }),
    ]);

    const items = registry.navItems();
    expect(items).toHaveLength(1);
    expect(items[0].link).toBe('/plugins/damages');
  });
});

describe('PluginRegistryService dashboard summaries', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
  });

  it('skips plugins that opt out', () => {
    const registry = registryWith([plugin({ id: 'hidden', dashboardSummary: 'none' })]);

    expect(registry.dashboardSummaries()).toEqual([]);
  });

  it('builds a minimal card for auto plugins without a published summary', () => {
    const registry = registryWith([plugin({ id: 'auto', dashboardSummary: 'auto' })]);
    const [entry] = registry.dashboardSummaries();

    expect(entry.pluginId).toBe('auto');
    expect(entry.auto).toBe(true);
    expect(entry.value.summary()?.route).toBe('/plugins/auto');
    expect(entry.value.summary()?.metrics).toEqual([]);
    expect(entry.value.summary()?.note).toBeTruthy();
    expect(entry.value.loading()).toBe(false);
  });

  it('uses the published summary for custom plugins', () => {
    const capability = SUMMARY_CAPABILITY;

    const registry = registryWith([
      plugin({
        id: 'custom',
        dashboardSummary: 'custom',
        provides: [{ ref: capability, use: () => staticProvider('Custom') }],
      }),
    ]);

    const [entry] = registry.dashboardSummaries();

    expect(entry.auto).toBe(false);
    expect(entry.value.summary()?.title).toBe('Custom');
    expect(entry.value.summary()?.metrics[0].value).toBe(3);
  });

  it('omits custom plugins that forgot to publish a summary', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const registry = registryWith([plugin({ id: 'broken', dashboardSummary: 'custom' })]);

    expect(registry.dashboardSummaries()).toEqual([]);
    expect(errorSpy).toHaveBeenCalled();
  });

  it('warns when a nav plugin does not declare a policy', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const registry = registryWith([plugin({ id: 'undeclared' })]);
    registry.dashboardSummaries();

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('does not declare dashboardSummary'),
    );
  });
});
