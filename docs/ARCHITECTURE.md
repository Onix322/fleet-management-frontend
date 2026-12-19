# Architecture — how everything works

> Part of the docs: [Index](./README.md) · [Plugin SDK](./PLUGIN-SDK.md) ·
> [Development](./DEVELOPMENT.md).

This document explains the **full chain**: from the entry file to the pixels on
screen, through plugins, the dashboard, data, caching, settings and
cross-plugin communication.

> If you only need the SDK contract (what you can use when writing a plugin),
> see [`PLUGIN-SDK.md`](./PLUGIN-SDK.md). This document explains **why** the
> pieces exist and **how they fit together**.

---

## 1. What the application is

- **Angular 22**, standalone components, no NgModules.
- **No backend**: data comes from mock files (`*.data.ts`) behind a `Promise`
  with an artificial delay so loading states are visible.
- Core idea: the app is not a set of hardcoded pages, but an **empty shell** +
  **plugins** that register themselves. The shell does not know which plugins
  exist; it discovers them at startup.

Practical consequence: to add a new feature (e.g. "Drivers") you **do not
modify the shell, the routes or the dashboard**. You add a plugin and put it in
the list in `app.config.ts`.

---

## 2. Application startup, step by step

```
main.ts
  └─ bootstrapApplication(App, appConfig)
       ├─ appConfig.providers
       │    ├─ provideRouter(routes)
       │    └─ provideFleetPlugins([dashboard, reports, alerts, fleet])
       │         └─ each plugin becomes a value on the FLEET_PLUGINS token
       │
       └─ <app-shell>
            ├─ constructor: inject(PluginRuntimeService).start()
            │    └─ for each plugin: plugin.activate(context)
            │         (event subscriptions; runs EXACTLY ONCE)
            ├─ <app-topbar/>
            ├─ <app-sidebar/>        ← reads navItems from PluginRegistryService
            └─ <router-outlet/>      ← the plugin page renders here
```

### 2.1 `provideFleetPlugins` — what "registration" means

```ts
// app.config.ts
provideFleetPlugins([dashboardPlugin, reportsPlugin, alertsPlugin, fleetPlugin])
```

The function turns each plugin object into a `multi` provider on the
`FLEET_PLUGINS` token. Nothing else happens yet: a plugin is just a **passive
definition** (data + references to components). No services are instantiated,
no data is loaded.

### 2.2 `PluginRuntimeService.start()` — activation

It runs in the shell constructor, i.e. after Angular is ready. For each plugin
that has `activate`, it builds a `PluginContext` and calls it inside the
platform injection context. Errors are caught **per plugin**: one broken plugin
cannot stop the application.

```ts
activate: (context) => {
  context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
    void context.navigate(`/plugins/fleet/vehicle/${vehicleId}`);
  });
}
```

`activate` is the place for **one-time side effects**: event-bus subscriptions,
warming up services. It is not the place for rendering.

---

## 3. Routing and the shell

Routes are intentionally generic — the shell does not know about plugins:

```ts
{ path: '', redirectTo: '/plugins/dashboard', pathMatch: 'full' },
{ path: 'settings', component: SettingsComponent },
{ path: 'plugins/:pluginId', component: PluginPageHostComponent },
{ path: 'plugins/:pluginId/:pageId', component: PluginPageHostComponent },
{ path: 'plugins/:pluginId/:pageId/:detailId', component: PluginPageHostComponent },
{ path: '**', redirectTo: '/plugins/dashboard' },
```

**A single component** (`PluginPageHostComponent`) serves every plugin page. It:

1. reads `pluginId`, `pageId`, `detailId` from the URL (as signals);
2. asks `PluginRegistryService.getPage(pluginId, pageId)`;
3. computes `inputs` (including `buildInputs(detailId)` for detail pages, e.g.
   `/plugins/fleet/vehicle/v1` → `{ vehicleId: 'v1' }`);
4. renders the page component with `NgComponentOutlet`.

So there is **no route per plugin**. You add a new page purely by declaring it
in the plugin's `pages`.

---

## 4. The plugin contract (`FleetPlugin`)

A plugin is a plain object created with `definePlugin` (type safety only). The
main fields:

| Field | Purpose |
| --- | --- |
| `id`, `name`, `version`, `sdk` | identity + SDK contract version |
| `pages` | at least one; **the first is the plugin home page** |
| `pages[].nav` | when present, the page appears in the nav bar |
| `dashboardSummary` | how it participates in the summary area (`auto`/`custom`/`none`) |
| `requires` | capabilities consumed (validated in dev) |
| `provides` | capabilities published to other plugins (instantiated lazily) |
| `dashboard` | own dashboard sections, ordered by `order` |
| `settings` | fields shown automatically on the Settings page |
| `activate` | one-time side effects at startup |

### 4.1 Lifecycle

```
definePlugin()  ──>  provideFleetPlugins()  ──>  FLEET_PLUGINS (token)
                                                        │
             ┌──────────────────────────────────────────┤
             ▼                      ▼                   ▼
   PluginRegistryService    PluginRuntimeService   CapabilityRegistry
   (nav, dashboard,          (activate() at         (provides lazy,
    settings, pages)          startup)               requires in dev)
```

- `PluginRegistryService` **reads** the definitions and builds derived lists
  (nav, dashboard sections, settings sections).
- `PluginRuntimeService` **executes** `activate`.
- `CapabilityRegistryService` **resolves** capabilities on demand.

---

## 5. Installing an internal plugin

An **internal** plugin is a plugin that lives in this repository, under
`src/app/plugins/<id>/`. "Installing" it means registering its definition with
the application. There is no package to fetch, no build step and no route to
add.

### 5.1 One-line install

```ts
// src/app/app.config.ts
import { provideFleetPlugins } from './plugin-sdk';
import { myPlugin } from './plugins/my-plugin/my.plugin';

export const appConfig: ApplicationConfig = {
  providers: [
    /* ... */
    provideFleetPlugins([
      dashboardPlugin,
      reportsPlugin,
      alertsPlugin,
      fleetPlugin,
      myPlugin, // <- add the new plugin here
    ]),
  ],
};
```

### 5.2 What "installed" gives you automatically

Once the plugin is in that list, the shell derives everything from its
definition:

| You declared | You automatically get |
| --- | --- |
| `pages` | routes under `/plugins/<id>/...` (no route changes) |
| `nav` on a page | an entry in the sidebar, sorted by `order` |
| `dashboard` | a full-width section on the dashboard |
| `dashboardSummary` + `provides` | a summary card and hero KPIs |
| `settings` | a section on the Settings page |
| `activate` | called once at startup with a `PluginContext` |

### 5.3 Install checklist

1. The plugin folder is `src/app/plugins/<id>/`, and `<id>.plugin.ts` exports
   the result of `definePlugin({ ... })`.
2. `provideFleetPlugins([...])` in `src/app/app.config.ts` includes it.
3. `id` is unique and `sdk: SDK_VERSION`.
4. There is at least one page; the first one is the plugin home page.
5. If the plugin is in the nav, it declares `dashboardSummary`
   (`custom` / `auto` / `none`).
6. Run `ng serve` — the plugin appears without touching the shell, the routes
   or the dashboard.

### 5.4 Uninstalling

Remove the plugin from `provideFleetPlugins([...])`. Its routes, nav entry,
dashboard section and settings disappear automatically, because the registry
only knows what is registered. No other file needs to change.

---

## 6. Navigation (sidebar)

`SidebarComponent` combines two sources:

```ts
[...registry.navItems(), ...CORE_NAV].sort((a, b) => a.order - b.order)
```

- `navItems` = every page with `nav` from every plugin, sorted by `order`.
- `CORE_NAV` = the fixed "Settings" entry (order 1000, so last).

For a plugin's first page, the link is `/plugins/:id` (without `pageId`), so it
stays active on detail pages too. For the other pages, the link is
`/plugins/:id/:pageId`.

A plugin with `navGroup` (or with several nav pages) becomes a **group**: one
parent entry that expands into its pages. A page can also join another plugin's
group explicitly:

```ts
nav: { label: 'Damages', icon: 'assets/img/damage.svg', order: 11, group: 'reports' }
```

This keeps a full plugin inside a sibling's submenu without adding a top-level
icon. If the target group is not installed, the page falls back to a flat
entry, so it never disappears.

Current order: Dashboard (0) → Reports (10, containing Inspections and
Damages) → Alerts (20) → Fleet (30) → Settings (1000).

---

## 7. The dashboard — the heart of composition

The Dashboard page (`plugins/dashboard`) **imports no plugin**. It reads
everything through the registry and the summary capability.

### 7.1 Three layers on the dashboard

```
┌────────────────────────────────────────────────────────────┐
│  HERO  — KPIs aggregated from all summaries                │
│  (fleet.total, fleet.active, reports.damages, ...)         │
├────────────────────────────────────────────────────────────┤
│  SECTIONS — plugin-owned components                        │
│  ordered by `order`:                                       │
│    10 Alerts   · 20 Reports   · 30 Fleet                   │
├────────────────────────────────────────────────────────────┤
│  FALLBACK — summary cards for plugins that participate     │
│  but have no section of their own                          │
└────────────────────────────────────────────────────────────┘
```

Relevant code in `dashboard-page.component.ts`:

```ts
readonly sections = this.registry.dashboardWidgets;        // full-width sections
private readonly summaries = this.registry.dashboardSummaries(); // all summaries
readonly fallbackSummaries = computed(() => {
  const withSection = new Set(this.sections().map((s) => s.pluginId));
  return this.summaries.filter((s) => !withSection.has(s.pluginId));
});
```

Sections are placed by `PluginDashboardComponent` via `NgComponentOutlet`. The
SDK guarantees only the **slot** and spacing; content and states (loading,
empty, error) belong to the plugin.

### 7.2 The hero and the KPI catalog

The hero doesn't know where the numbers come from. The dashboard keeps a
catalog:

```ts
const HERO_KPI_CATALOG = {
  'fleet.total':   { label: 'Fleet Total', unit: 'Vehicles' },
  'fleet.active':  { label: 'Fleet Active Vehicles', unit: 'Vehicles' },
  'reports.damages': { label: 'Total Damages', unit: 'Damages' },
  // ...
};

const HERO_KPIS = ['fleet.total', 'fleet.active', 'reports.damages']; // display order
```

The value is read through `findSummaryMetric(summaries, key)`. If missing, the
hero shows `'—'`, not `0` — "no data" and "zero" must look different.

To swap a KPI: change the key in `HERO_KPIS`.
To add one: add an entry to the catalog + the key to the list. **You do not
modify `HeroComponent`.**

---

## 8. Cross-plugin communication

There are exactly two mechanisms, with different roles:

| Need | Mechanism | Direction | What it carries |
| --- | --- | --- | --- |
| "Give me your summary" | capability | pull, `Signal` | read-only projected data |
| "X happened, react" | event bus | push | intent + ids only |

### 8.1 Capabilities (pull)

A capability is a **typed contract** defined in the SDK, e.g.
`SUMMARY_CAPABILITY`.

- The provider declares `provides: [{ ref, use: () => provider }]`.
- `use` runs **lazily**, the first time somebody consumes the capability, inside
  the platform injector — so the provider can inject its own services
  (`inject(FleetDataService)`).
- The consumer sees only the contract: `capabilities.all(SUMMARY_CAPABILITY)`.
  It doesn't know who provides it and never imports the provider's service or
  components.
- A provider that throws during initialization is reported **once** and
  ignored; the rest of the dashboard keeps working.

Real example (`fleet-summary.provider.ts`): it projects `FleetDataService`
into `SummaryProvider` (loading, version, summary, ensureLoaded, refresh). Only
that file knows fleet data exists.

### 8.2 Event bus (push)

Events carry **intent and identifiers, never business data**. Data is read
through capabilities.

```ts
// Alerts publishes the intent (it doesn't know the Fleet route):
bus.publish('fleet:open-vehicle', { vehicleId: alert.vehicleId });

// Fleet, in activate, knows its own route:
context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
  void context.navigate(`/plugins/fleet/vehicle/${vehicleId}`);
});
```

Known events are declared centrally in `PlatformEvents`
(`fleet:open-vehicle`, `reports:open`, `data:invalidated`) so they are typed.

### 8.3 Dashboard policy (`dashboardSummary`)

So a plugin never disappears silently from the dashboard, the choice is
explicit:

| Value | Behavior |
| --- | --- |
| `custom` | uses `SUMMARY_CAPABILITY`; if missing → dev error, plugin not shown |
| `auto` | uses the summary if present; otherwise the SDK builds a minimal card from the nav |
| `none` | never on the dashboard, even if it publishes a summary |

If a plugin is in the nav and doesn't declare the policy → dev warning,
`none` is applied.

---

## 9. Data, cache and loading (`LazyDataStore`)

Every plugin has a data service that wraps a `LazyDataStore<T>`.

```
ensureLoaded()  ──> if fresh data exists: do nothing
                └─> otherwise: loading = true → loader() → set(data)
set(data)       ──> memory + sessionStorage + version++
```

Properties offered:

| Property | Meaning |
| --- | --- |
| `data` | current data (or `null`) |
| `hasData` | data already exists |
| `initialLoading` | `true` only on the **first** fetch (no cache) → skeleton |
| `refreshing` | background refresh with old data still on screen |
| `version` | increments on every change → replays animations |

Important behaviors:

- **lazy**: nothing loads until `ensureLoaded()` is called (on page entry / when
  the widget appears);
- **cache**: data lives in memory and in `sessionStorage`; on revisit the
  skeleton does **not** appear again;
- **stale-while-revalidate**: stale data (`maxAgeMs`, default 5 min) is shown
  immediately and refreshed in the background;
- **external push**: `store.set(next)` allows updates from polling/websockets
  and bumps `version`.

In components: `[appAnimateOnChange]="version()"` replays the animation, and
`AnimatedNumberComponent` transitions the numbers.

---

## 10. Settings

Settings are declarative. A plugin declares fields:

```ts
settings: {
  title: 'Fleet',
  fields: [
    { key: 'distanceUnit', label: 'Distance unit', type: 'select', defaultValue: 'km',
      options: [{ label: 'Kilometres', value: 'km' }, { label: 'Miles', value: 'mi' }] },
    { key: 'workshopThreshold', label: 'Workshop warning after (days)', type: 'text' },
  ],
}
```

- `PluginRegistryService.settingsSections` collects them all;
- the `Settings` page renders them automatically with
  `PluginSettingsPanelComponent`;
- `PluginSettingsService` persists values in `localStorage` under
  `fleet-management.plugin-settings`;
- a plugin reads in isolation: `context.settings.get('enabled', true)` (or
  `PluginSettingsService.get(pluginId, key, fallback)`).
- full/blocked storage never breaks the UI (errors are intentionally swallowed).

---

## 11. The component SDK (theme + UI kit)

The SDK is a developer kit: generic components **and** the theme they need, so
a plugin built only against `plugin-sdk/index.ts` looks like the rest of the
app.

- **Colors**: `plugin-sdk/styles/colors.css` — the single source of truth for
  every color, with one block per theme (`:root` / `[data-theme='light']` and
  `[data-theme='dark']`). Components only consume the semantic `--color-*`
  tokens; raw values live nowhere else.
- **Theme**: `plugin-sdk/styles/theme.css` — non-color design tokens,
  breakpoints, the `data-updated` keyframe and the reduced-motion policy.
  `src/styles.css` imports it (and it imports `colors.css`), so the app and the
  SDK share exactly one theme.
- **Theme switching**: `ThemeService` (exported from the SDK) sets
  `data-theme` on `<html>`, persists the choice in `localStorage` and scopes it
  per user. Until accounts exist everyone shares `fleet-management.theme`;
  after sign-in call `theme.useUser(userId)` and the key becomes
  `fleet-management.theme.<userId>`.
- **Page**: `PageHeaderComponent`, `SectionHeaderComponent`
- **Dashboard**: `PluginDashboardComponent`, `PluginSummaryGridComponent`,
  `PluginSummaryCardComponent`, `WidgetCardComponent`, `WidgetStatComponent`,
  `PluginWidgetGridComponent`
- **Data**: `SkeletonComponent`, `SkeletonRowComponent`, `LoadingComponent`,
  `AnimatedNumberComponent`, `AnimateOnChangeDirective`, `MediaCarouselComponent`,
  `ConfirmDialogComponent`
- **Rows/theme**: `CapsuleComponent`, `RowComponent`, `ExpandableRowComponent`,
  `StatItemComponent`, `HeroComponent`, `PillComponent`
- **Forms**: `InputFieldComponent`, `SelectFieldComponent`, `FileFieldComponent`
- **Settings**: `PluginSettingsPanelComponent`

The SDK is **domain-free**. `RowComponent` and `ExpandableRowComponent` accept
small local models (`RowCell`, `ExpandableRowModel`); plugins map their own API
contracts (`Vehicle`, `Report`, `Alert`) to them:

```ts
readonly cells = computed<RowCell[]>(() => [
  { primary: this.vehicle().licensePlate, secondary: this.vehicle().vin },
  { primary: this.vehicle().status },
  { primary: `${this.vehicle().mileageKm} km`, align: 'end' },
]);
```

```html
<app-row [cells]="cells()" [interactive]="true" (rowClick)="open()" />
```

Consequences:

- a change in the API contract never requires touching the SDK;
- `src/app/models/` remains the backend contract and is **not** exported by the
  SDK;
- a plugin imports only its own files, `plugin-sdk` and `models/`.

---

## 12. How to add a new plugin (recipe)

Example: a "Drivers" plugin.

1. **Create the folder** `src/app/plugins/drivers/`.
2. **Model + data**: add the type in `models/models.ts` (if it's shared
   domain) and a `drivers.data.ts` with mocks.
3. **Data service** with `LazyDataStore`:

   ```ts
   @Injectable({ providedIn: 'root' })
   export class DriversDataService {
     private readonly store = new LazyDataStore<readonly Driver[]>(
       () => this.fetchDrivers(),
       { cacheKey: 'fleet.plugin.drivers' },
     );
     readonly loading = this.store.initialLoading;
     readonly drivers = computed(() => this.store.data() ?? []);
     ensureLoaded() { this.store.ensureLoaded(); }
     refresh() { return this.store.refresh(); }
   }
   ```

4. **(Optional) summary provider** that projects the data into
   `SummaryProvider` and exports a `PluginCapabilityContribution`.
5. **Page** (`DriversPageComponent`) importing from `plugin-sdk`.
6. **(Optional) dashboard section** (`DriversDashboardSectionComponent`).
7. **Plugin definition**:

   ```ts
   export const driversPlugin = definePlugin({
     id: 'drivers',
     name: 'Drivers',
     version: '1.0.0',
     sdk: SDK_VERSION,
     dashboardSummary: 'custom',
     pages: [{ id: 'overview', title: 'Drivers', component: DriversPageComponent,
       nav: { label: 'Drivers', icon: 'assets/img/...png', order: 25 } }],
     provides: [driversSummaryContribution],
     dashboard: [{ id: 'drivers-section', order: 25, component: DriversDashboardSectionComponent }],
   });
   ```

8. **Install it** — add it to `provideFleetPlugins([...])` in
   `app.config.ts` (see [section 5](#5-installing-an-internal-plugin)):

   ```ts
   provideFleetPlugins([dashboardPlugin, reportsPlugin, alertsPlugin, fleetPlugin, driversPlugin])
   ```

9. **(Optional) hero KPI**: add the key to `HERO_KPI_CATALOG` and to
   `HERO_KPIS` in `dashboard-page.component.ts`.

Done — the shell, routes and dashboard were not touched.

---

## 13. Boundaries and automated checks

- **`plugin-boundaries.spec.ts`** statically verifies that each plugin imports
  only from its own folder, from `plugin-sdk` and from `models/`.
- **`sdk-boundaries.spec.ts`** verifies that the SDK is self-contained (no
  import escapes `plugin-sdk/`) and domain-free (no reference to `Vehicle`,
  `Report`, `Alert` or `models/`).
- **`capability-registry.spec.ts`** and **`plugin-registry.spec.ts`** test
  capability resolution and dashboard policies.
- In **dev mode** (`isDevMode()`):
  - required but unprovided capabilities → `console.error`;
  - duplicate providers → `console.error`;
  - `dashboardSummary: 'custom'` without a capability → `console.error`;
  - plugin in the nav without a policy → `console.warn`.

Run the tests with `ng test` (Vitest).

---

## 14. How to run and debug

```bash
cd fleet-management
npm install          # if needed
npm start            # ng serve → http://localhost:4200
npm run build        # production build into dist/
npm test             # unit tests (Vitest)
```

Debugging entry points:

- "It's not in the sidebar" → does the page have `nav`? is the plugin in
  `provideFleetPlugins`?
- "It's not on the dashboard" → what is `dashboardSummary`? does it publish
  `SUMMARY_CAPABILITY`? does it have a `dashboard` section?
- "KPI shows —" → the key in `HERO_KPIS` isn't among the published metrics.
- "Skeleton stuck" → `ensureLoaded()` isn't called, or the loader throws (see
  `store.error`).
- "The setting isn't remembered" → `localStorage` blocked, or the key differs.

---

## 15. Glossary

| Term | Meaning |
| --- | --- |
| **Shell** | the fixed frame: topbar, sidebar, workspace |
| **Plugin** | a `FleetPlugin` definition registered in `FLEET_PLUGINS` |
| **Page** | an Angular component declared in `pages`, rendered by the host |
| **Dashboard section** | a full-width component contributed by a plugin |
| **Summary** | a read-only projection of a plugin's data for the dashboard |
| **Capability** | a typed contract, consumed via pull, resolved lazily |
| **Event bus** | a push channel for intents between plugins |
| **`LazyDataStore`** | lazy fetch + cache + versioning for a plugin's data |
| **Dashboard policy** | `auto` / `custom` / `none` |
