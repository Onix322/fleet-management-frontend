# Fleet Plugin SDK

Un plugin este un obiect `FleetPlugin` care descrie pagini, capabilități,
widget-uri pentru dashboard, setări și intrarea din nav pill. Plugin-urile
folosesc **doar** exporturile din `src/app/plugin-sdk/index.ts` și comunică
între ele exclusiv prin capabilități și evenimente.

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
  description: 'Ce face plugin-ul.',

  // Cum participă la zona de summary-uri din dashboard:
  // 'custom' = publică SUMMARY_CAPABILITY (obligatoriu, verificat în dev)
  // 'auto'   = publică summary, sau SDK construiește un card minimal din nav
  // 'none'   = nu apare pe dashboard (opțiune explicită)
  dashboardSummary: 'custom',

  // Capabilități pe care le consumă. Verificate la pornire în dev mode.
  requires: [SUMMARY_CAPABILITY],

  // Capabilități pe care le publică pentru celelalte plugin-uri.
  // `use` rulează lazy, în injectorul platformei, la prima consumare.
  provides: [
    {
      ref: SUMMARY_CAPABILITY,
      use: () => createMySummaryProvider(),
    },
  ],

  // Rulează o singură dată la pornirea platformei: abonări la evenimente.
  activate: (context) => {
    context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
      void context.navigate(`/plugins/my-plugin/detail/${vehicleId}`);
    });
  },

  // Una sau mai multe pagini. Prima este pagina principală a plugin-ului.
  pages: [
    {
      id: 'overview',
      title: 'My Plugin',
      component: MyPluginPageComponent,
      // Prezența lui `nav` adaugă pagina în nav pill.
      nav: { label: 'My Plugin', icon: 'assets/img/icon.png', order: 40 },
    },
  ],

  // Secțiune proprie pe dashboard. `order` decide poziția între secțiuni.
  // Componenta își pune singură header-ul și conținutul; SDK doar o plasează
  // în workspace, full-width, cu spațierea dintre secțiuni.
  dashboard: [
    {
      id: 'my-plugin-section',
      order: 40,
      component: MyPluginDashboardSectionComponent,
    },
  ],

  // Setări afișate automat în pagina Settings.
  settings: {
    title: 'My Plugin',
    description: 'Setările plugin-ului.',
    fields: [
      {
        key: 'enabled',
        label: 'Enabled',
        type: 'toggle',
        defaultValue: true,
      },
    ],
  },
});
```

## Înregistrare

```ts
// src/app/app.config.ts
providers: [
  provideFleetPlugins([reportsPlugin, alertsPlugin, fleetPlugin, myPlugin]),
];
```

## Pagini

O pagină este un component Angular standalone care importă componente din SDK.
Shell-ul aplicației (topbar, logo, user pill, nav pill, workspace) este deja în
jurul ei, deci plugin-ul nu îl recreează.

```ts
@Component({
  selector: 'app-my-plugin-page',
  imports: [PageHeaderComponent, SectionHeaderComponent, StatItemComponent],
  templateUrl: './my-plugin-page.component.html',
})
export class MyPluginPageComponent {}
```

Componente de pagină oferite de SDK:

- `PageHeaderComponent` – header tip hero pentru pagina plugin-ului
- `SectionHeaderComponent` – titlu de secțiune + link intern opțional
- `CapsuleComponent`, `StatItemComponent`
- `AlertRowComponent`, `FleetRowComponent`, `ReportRowComponent`
- `NavPillComponent`

## Secțiuni de dashboard

Dashboard-ul este o compoziție de secțiuni full-width, fiecare aparținând unui
plugin: Alerts, Reports Overview, Fleet Overview. Plugin-ul își livrează
secțiunea ca un component propriu, iar SDK-ul o plasează în ordinea `order`
și îi garantează doar slotul și spațierea dintre secțiuni.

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

Secțiunea este responsabilă de propriul conținut și de propriile stări. Dacă
pluginul nu are o secțiune proprie, poate participa prin `dashboardSummary`
și primește cardurile compacte ale SDK-ului (`PluginSummaryGridComponent`).

## KPI-uri în hero

Hero-ul primește o listă de `KpiItem` și nu știe de unde vin valorile:

```ts
interface KpiItem {
  label: string;
  value: number | string;
  unit?: string;
  decimals?: number;
}
```

Dashboard-ul ține un catalog de metrici, indexat după cheile publicate prin
`SUMMARY_CAPABILITY`, plus lista ordonată a cheilor afișate. Ca să schimbi un
KPI, schimbi cheia; ca să adaugi unul, adaugi o intrare. Peste 3 KPI-uri,
hero-ul trece automat pe rândul următor, păstrând proporțiile primelor trei
coloane. `decimals` controlează câte zecimale se afișează, iar o metrică
lipsă apare ca `'—'`.

Momentan selecția stă în codul pluginului Dashboard. Când există user și
persistență reală, ea se mută într-o secțiune de settings fără să schimbe
`HeroComponent` sau contractul de date.

## Comunicare între plugin-uri

Există două mecanisme, cu roluri diferite:

| Nevoie | Mecanism | Direcție |
| --- | --- | --- |
| „Arată-mi sumarul tău” | capabilitate (`SUMMARY_CAPABILITY`) | pull, `Signal` |
| „S-a întâmplat X, reacționează” | event bus (`PlatformBusService`) | push, fără date de business |

### Capabilități

O capabilitate este un contract definit în SDK. Consumatorul vede doar
contractul; nu importă serviciul, store-ul sau componentele furnizorului.

```ts
// Furnizorul proiectează datele lui în contract.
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
// Consumatorul nu știe cine furnizează sumarul.
readonly summaries = inject(CapabilityRegistryService).all(SUMMARY_CAPABILITY);
readonly total = computed(() => findSummaryMetric(this.summaries, 'my-plugin.total')?.value);
```

`PluginSummaryGridComponent` este folosit ca fallback pentru plugin-urile care
participă prin `dashboardSummary` dar nu au o secțiune proprie.

### Politica de dashboard

Un plugin fără summary nu trebuie să dispară silențios de pe dashboard.
`dashboardSummary` face alegerea explicită:

| Valoare | Comportament |
| --- | --- |
| `custom` | folosește `SUMMARY_CAPABILITY`; dacă lipsește, eroare în dev și pluginul nu apare |
| `auto` | folosește summary-ul dacă există; altfel SDK construiește un card minimal din numele, iconița și ruta pluginului (doar dacă pluginul nu are secțiune proprie) |
| `none` | nu apare pe dashboard, chiar dacă publică un summary |

Dacă un plugin e în nav și nu declară politica, primești warning în dev și se
aplică `'none'`. Hero-ul afișează `'—'` pentru o metrică lipsă, ca „fără date”
să nu arate ca `0`.

### Evenimente

Evenimentele transmit intenții și identificatori, niciodată date. Senderul nu
cunoaște rutele sau serviciile receptorului.

```ts
// Alerts publică intenția.
bus.publish('fleet:open-vehicle', { vehicleId: alert.vehicleId });

// Fleet, în `activate`, reacționează și știe singur ruta.
context.bus.on('fleet:open-vehicle', ({ vehicleId }) => {
  void context.navigate(`/plugins/fleet/vehicle/${vehicleId}`);
});
```

## Context și activare

`activate` primește un `PluginContext` și rulează o singură dată, la pornire:

- `capabilities` – `all` / `consume` / `has`
- `bus` – `publish` / `last` / `on`
- `settings` – setări izolate pe plugin
- `navigate(route)` – navigare fără import din shell
- `permissions` – `Signal<ReadonlySet<string>>`
- `sdkVersion` – versiunea contractului

## Granițe

`plugin-boundaries.spec.ts` verifică automat că un plugin importă doar
fișierele lui și SDK-ul. `CapabilityRegistryService` validează în dev mode
cerințele nesatisfăcute și providerii duplicați, iar un provider care aruncă
la inițializare este raportat o singură dată și ignorat, fără să blocheze
dashboard-ul.

## Date, cache și loading

Plugin-urile pot folosi `LazyDataStore` pentru fetch lazy + cache:

```ts
private readonly store = new LazyDataStore<Item[]>(() => fetchItems(), {
  cacheKey: 'fleet.plugin.my-plugin',
});

readonly loading = this.store.initialLoading; // skeleton doar la primul fetch
readonly items = computed(() => this.store.data() ?? []);

ensureLoaded() {
  this.store.ensureLoaded(); // chemat când intri pe pagină / când apare widget-ul
}

// Pentru actualizări venite din observer / websocket:
this.store.set(nextItems); // bump version -> animațiile reiau
```

- datele sunt păstrate în memorie și în `sessionStorage`
- `initialLoading` este `false` dacă există deja cache, deci skeleton-ul nu mai apare la revenire
- datele expirate sunt afișate imediat și reîmprospătate în fundal
- `AnimateOnChangeDirective` (`[appAnimateOnChange]="version()"`) replay-uiește animația la fiecare update
- `AnimatedNumberComponent` face tranziția numerelor când se schimbă valorile

## Setări

Setările declarate în `settings.fields` apar automat în pagina Settings.
Plugin-ul poate citi valorile prin `PluginSettingsService`:

```ts
private readonly settings = inject(PluginSettingsService);
const enabled = this.settings.get('my-plugin', 'enabled', true);
```

Valorile sunt persistate în `localStorage`.
