# Plugin SDK — the contract for writing a plugin

> Part of the docs: [Index](./README.md) · [Architecture](./ARCHITECTURE.md) ·
> [Development](./DEVELOPMENT.md). The source of truth is
> `src/app/plugin-sdk/index.ts`.

A plugin is a `FleetPlugin` object that describes pages, capabilities,
dashboard widgets and the nav pill entry. A plugin may import its own
files, the components/contracts exported by `src/app/plugin-sdk/index.ts` and
the domain contracts in `src/app/models/` (which the SDK intentionally does not
re-export). Plugins communicate with each other exclusively through
capabilities and events.

## Contract

```ts
import {
  definePlugin,
  SDK_VERSION,
  SUMMARY_CAPABILITY,
} from '../../plugin-sdk';

export const myPlugin = definePlugin({
  id: 'my-plugin',
  name: 'My Plugin',
  version: '1.0.0',
  sdk: SDK_VERSION,
  description: 'What the plugin does.',

  // How it participates in the dashboard summary area:
  // 'custom' = publishes SUMMARY_CAPABILITY (required, validated in dev)
  // 'auto'   = publishes a summary, or the SDK builds a minimal card from the nav
  // 'none'   = does not appear on the dashboard (explicit opt-out)
  dashboardSummary: 'custom',

  // Capabilities it consumes. Validated at startup in dev mode.
  requires: [SUMMARY_CAPABILITY],

  // Capabilities it publishes for the other plugins.
  // `use` runs lazily, inside the platform injector, on first consumption.
  provides: [
    {
      ref: SUMMARY_CAPABILITY,
      use: () => createMySummaryProvider(),
    },
  ],

  // Runs exactly once when the platform starts: event subscriptions.
  activate: (context) => {
    context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
      void context.navigate(`/plugins/my-plugin/detail/${vehicleId}`);
    });
  },

  // One or more pages. The first one is the plugin's home page.
  pages: [
    {
      id: 'overview',
      title: 'My Plugin',
      component: MyPluginPageComponent,
      // The presence of `nav` adds the page to the nav pill.
      // `group` renders it inside another plugin's submenu instead.
      nav: { label: 'My Plugin', icon: 'assets/img/icon.png', order: 40 },
    },
  ],

  // The plugin's own dashboard section. `order` decides its position among
  // sections. The component brings its own header and content; the SDK only
  // places it in the workspace, full-width, with the spacing between sections.
  dashboard: [
    {
      id: 'my-plugin-section',
      order: 40,
      component: MyPluginDashboardSectionComponent,
    },
  ],

});
```

For code-split pages, provide `loadComponent` instead of `component`:

```ts
{
  id: 'heavy-page',
  title: 'Heavy Page',
  loadComponent: () =>
    import('./heavy-page/heavy-page.component').then((m) => m.HeavyPageComponent),
}
```

The shell shows a loading indicator while the chunk resolves. Either
`component` or `loadComponent` is required for every page.

## Registration

```ts
// src/app/app.config.ts
providers: [
  provideFleetPlugins([fleetPlugin, myPlugin]),
];
```

## Pages

A page is a standalone Angular component that imports components from the SDK.
The application shell (topbar, logo, user pill, nav pill, workspace) already
wraps it, so the plugin does not recreate it.

```ts
@Component({
  selector: 'app-my-plugin-page',
  imports: [PageHeaderComponent, SectionHeaderComponent, StatItemComponent],
  templateUrl: './my-plugin-page.component.html',
})
export class MyPluginPageComponent {}
```

Page components offered by the SDK:

- `PageHeaderComponent` – hero-style header for the plugin page
- `SectionHeaderComponent` – section title + optional internal link
- `CapsuleComponent`, `StatItemComponent`
- `LoadingComponent` – rotating spinner with a customizable `message` to its right
- `ConfirmDialogComponent` – native modal confirmation prompt for destructive
  or reusable confirm actions; `message` overrides the default text, otherwise
  `item` is appended to `Are you sure you want to delete: {item}?`, and
  `confirmed` / `cancelled` report the user's choice
- `RowComponent` – generic row fed with `RowCell[]`
- `ExpandableRowComponent` – expandable row fed with `ExpandableRowModel`
- `ImageComponent` – generic image with a skeleton while loading, a placeholder
  on error/timeout (`placeholder`, `loadTimeoutMs`) and optional full-screen preview
  (wheel zoom on mouse; two-finger pinch zoom and one-finger pan on touch, without zooming
  the page; `autoOpen` opens the preview once the image loads; projected `[image-preview]`
  content renders below the image as preview actions)
- `MediaCarouselComponent`
- `PillComponent` – shared pill surface used by nav groups, button groups and toolbars
- `InputFieldComponent`, `SelectFieldComponent`, `FileFieldComponent` – themed
  form controls with label, required marker, hint and `ControlValueAccessor`
  support, so they work with `ngModel` and reactive forms
  (`FileFieldComponent` also supports a locked upload-preview mode via
  `preview`, `previewSrc`, `previewAlt`, `previewName`, `previewMeta`, and
  `previewUploading`; the preview image opens the SDK full-screen viewer once
  `previewUploading` is false)

Rows are generic: the plugin formats its own data and maps it to `RowCell`
(`{ primary, secondary?, align?, chevron? }`) or `ExpandableRowModel`. The SDK
never imports the application models, so an API contract change stays inside
the plugin. The theme (tokens, breakpoints, motion) is part of the SDK in
`plugin-sdk/styles/theme.css`, and every color — including the dark palette —
is in `plugin-sdk/styles/colors.css`. Use the `--color-*` variables instead of
raw values so plugins follow the active theme automatically.

## Reusable flows

Camera-first multi-step sessions are driven by the generic
`FlowRunnerComponent`. A flow is a declarative `FlowDefinition`: an ordered
list of `scan`, `photo` and `review` steps plus a `FlowPersistence` adapter
supplied by the plugin. The SDK owns the camera, QR scanning, capture preview,
uploads, gestures and success view; it never knows the domain.

```ts
import { FlowDefinition } from '../../plugin-sdk';

const flow: FlowDefinition = {
  id: 'inspection',
  steps: [
    {
      kind: 'scan',
      id: 'vin',
      title: 'Scan VIN',
      resolve: async (vin) => {
        const vehicle = await lookup(vin);
        return { context: { vehicle } };
      },
    },
    {
      kind: 'photo',
      id: 'photos',
      title: 'Walk-around photos',
      targets: [
        { id: 'LEFT', label: 'Left' },
        { id: 'FRONT', label: 'Front' },
      ],
    },
    {
      kind: 'review',
      id: 'details',
      title: 'Finish inspection',
      photosFrom: 'photos',
      fields: [{ id: 'notes', label: 'Notes (optional)' }],
      summary: (values, context) => ({ title: 'Vehicle summary' }),
    },
  ],
  persistence: {
    uploadPhoto: (stepId, targetId, file, previousImageId, onProgress) => ...,
    deletePhoto: (stepId, targetId, imageId) => ...,
    complete: (values, context) => ...,
    cancel: (values, context) => ...,
  },
  success: {
    title: 'Inspection complete',
    primaryAction: { label: 'Open vehicle', icon: 'assets/img/car.png', run: () => ... },
  },
};
```

Render it from a page: `<app-flow-runner [flow]="flow" />`. Flow entry points
and the runner page are phone-only in the fleet plugin; desktop visitors see a
notice instead of the runner.

Step kinds:

- `scan` – camera QR scanning with manual input fallback; `resolve` looks the
  code up, may reject with a user-facing `Error`, and can merge values into
  `context`.
- `photo` – camera capture for every target in order, with preview/retake,
  burst sharpness selection and enhancement. Uploads start immediately after
  the preview is confirmed; a retake replaces the previous image through
  `previousImageId`. A target with `multiple: true` accepts several photos
  (bounded by `minPhotos`/`maxPhotos`) on the same target id until the user
  continues to the next step.
- `review` – optional summary rows, media carousel for `photosFrom`, generic form
  fields (text inputs or selects via `options`) with optional required
  validation, plus finish/cancel actions.

A saved session can be restored through `FlowPersistence.resume()`. It returns
a generic `FlowResumeState` (`stepId`, `targetIndex`, `context`, `values` and
ready `photos` with `imageId`/`previewUrl`) or `null` to start fresh. The runner
shows a restoring state, applies the saved state, then enters the resumed step.

Adding a step is just adding an entry. For example, add a `scan` or `review`
step for mileage, or a second `photo` step with
`{ id: 'ODOMETER', label: 'Odometer' }` to capture a mileage photo. State is
keyed by step id/target id, so multiple photo or review steps coexist without
engine changes. Plugins own values, persistence and navigation; the SDK stays
domain-free.

## Dashboard sections

The dashboard is a composition of full-width sections, each owned by a plugin:
Fleet Overview. The plugin delivers its section as its
own component, and the SDK places it in `order` order and guarantees only the
slot and the spacing between sections.

```ts
@Component({
  selector: 'app-my-plugin-dashboard-section',
  imports: [SectionHeaderComponent, SkeletonRowComponent],
  templateUrl: './my-plugin-dashboard-section.component.html',
})
export class MyPluginDashboardSectionComponent {
  private readonly data = inject(MyDataService);

  readonly loading = this.data.loading;
  readonly items = this.data.items;

  constructor() {
    this.data.ensureLoaded();
  }
}
```

```html
<section class="dashboard-section">
  <app-section-header
    title="My Plugin"
    linkText="See more >"
    linkHref="/plugins/my-plugin"
  />
  <div class="list" [attr.aria-busy]="loading()">
    @if (loading()) {
      <app-skeleton-row />
    } @else {
      @for (item of items(); track item.id) {
        ...
      }
    }
  </div>
</section>
```

The section is responsible for its own content and its own states. If a plugin
has no section of its own, it can participate through `dashboardSummary` and
receives the SDK's compact cards (`PluginSummaryGridComponent`).

## KPIs in the hero

The hero receives a list of `KpiItem` and does not know where the values come
from:

```ts
interface KpiItem {
  label: string;
  value: number | string;
  unit?: string;
  decimals?: number;
}
```

The dashboard keeps a catalog of metrics, indexed by the keys published through
`SUMMARY_CAPABILITY`, plus the ordered list of displayed keys. To change a KPI,
change the key; to add one, add an entry. Beyond 3 KPIs, the hero automatically
wraps to the next row, keeping the proportions of the first three columns.
`decimals` controls how many decimals are shown, and a missing metric appears as
`'—'`.

For now the selection lives in the Dashboard plugin's code. Once there is a real
user and persistence, it moves into a dedicated config without changing
`HeroComponent` or the data contract.

## Communication between plugins

There are two mechanisms, with different roles:

| Need | Mechanism | Direction |
| --- | --- | --- |
| "Show me your summary" | capability (`SUMMARY_CAPABILITY`) | pull, `Signal` |
| "X happened, react" | event bus (`PlatformBusService`) | push, no business data |

### Capabilities

A capability is a contract defined in the SDK. The consumer sees only the
contract; it does not import the provider's service, store or components.

```ts
// The provider projects its data into the contract.
function createMySummaryProvider(): SummaryProvider {
  const data = inject(MyDataService);

  return {
    loading: data.loading,
    version: data.version,
    summary: computed(() => (data.hasData() ? {
      title: 'My Plugin',
      icon: 'assets/img/icon.png',
      route: '/plugins/my-plugin',
      updatedAt: Date.now(),
      metrics: [
        { key: 'my-plugin.total', label: 'Items', value: data.items().length },
      ],
    } : null)),
    ensureLoaded: () => data.ensureLoaded(),
    refresh: () => data.refresh(),
  };
}
```

```ts
// The consumer does not know who provides the summary.
readonly summaries = inject(CapabilityRegistryService).all(SUMMARY_CAPABILITY);
readonly total = computed(() => findSummaryMetric(this.summaries, 'my-plugin.total')?.value);
```

`PluginSummaryGridComponent` is used as a fallback for plugins that participate
through `dashboardSummary` but have no section of their own.

### Dashboard policy

A plugin without a summary must not disappear silently from the dashboard.
`dashboardSummary` makes the choice explicit:

| Value | Behavior |
| --- | --- |
| `custom` | uses `SUMMARY_CAPABILITY`; if missing, a dev error and the plugin does not appear |
| `auto` | uses the summary if it exists; otherwise the SDK builds a minimal card from the plugin's name, icon and route (only if the plugin has no section of its own) |
| `none` | does not appear on the dashboard, even if it publishes a summary |

If a plugin is in the nav and does not declare the policy, you get a dev warning
and `'none'` is applied. The hero shows `'—'` for a missing metric, so "no data"
does not look like `0`.

### Events

Events carry intents and identifiers, never data. The sender does not know the
receiver's routes or services.

```ts
// Any plugin publishes the intent.
bus.publish('fleet:open-vehicle', { vehicleId });

// Fleet, in `activate`, reacts and knows its own route.
context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
  void context.navigate(`/plugins/fleet/vehicle/${vehicleId}`);
});
```

## Context and activation

`activate` receives a `PluginContext` and runs exactly once, at startup:

- `capabilities` – `all` / `consume` / `has`
- `bus` – `publish` / `last` / `on`
- `navigate(route)` – navigation without importing from the shell
- `permissions` – `Signal<ReadonlySet<string>>`
- `sdkVersion` – the contract version

## Boundaries

`plugin-boundaries.spec.ts` automatically verifies that a plugin imports only
its own files and the SDK. `CapabilityRegistryService` validates unsatisfied
requirements and duplicate providers in dev mode, and a provider that throws
during initialization is reported once and ignored, without blocking the
dashboard.

## Data, cache and loading

Plugins can use `LazyDataStore` for lazy fetch + cache:

```ts
private readonly store = new LazyDataStore<Item[]>(() => fetchItems(), {
  cacheKey: 'fleet.plugin.my-plugin',
});

readonly loading = this.store.initialLoading; // skeleton only on the first fetch
readonly items = computed(() => this.store.data() ?? []);

ensureLoaded() {
  this.store.ensureLoaded(); // called when entering the page / when the widget appears
}

// For updates coming from an observer / websocket:
this.store.set(nextItems); // bumps version -> animations replay
```

- data is kept in memory and in `sessionStorage`
- `initialLoading` is `false` if cache already exists, so the skeleton does not
  appear again on revisit
- stale data is shown immediately and refreshed in the background
- `AnimateOnChangeDirective` (`[appAnimateOnChange]="version()"`) replays the
  animation on every update
- `AnimatedNumberComponent` transitions numbers when values change


