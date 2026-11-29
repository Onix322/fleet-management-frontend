# Development — run, build, test and debug

> Part of the docs: [Index](./README.md) · [Architecture](./ARCHITECTURE.md) ·
> [Plugin SDK](./PLUGIN-SDK.md).

Practical commands and troubleshooting for the Fleet Management frontend.

## Prerequisites

- Node.js compatible with Angular 22
- `npm install` in `fleet-management/` (the first time, or after dependency
  changes)

## Development server

```bash
cd fleet-management
npm start          # ng serve -> http://localhost:4200
```

The application reloads automatically when you modify source files.

## Building

```bash
cd fleet-management
npm run build      # production build into dist/
```

## Testing

Unit tests use [Vitest](https://vitest.dev/) through the Angular CLI:

```bash
cd fleet-management
ng test
```

End-to-end tests:

```bash
ng e2e
```

Angular CLI does not include an end-to-end framework by default; pick one that
fits the project.

## Code scaffolding

```bash
ng generate component component-name
ng generate --help    # list all available schematics
```

## Debugging entry points

- **It's not in the sidebar** — does the page declare `nav`? Is the plugin in
  `provideFleetPlugins([...])` in `src/app/app.config.ts`?
- **It's not on the dashboard** — what is `dashboardSummary`? Does it publish
  `SUMMARY_CAPABILITY`? Does it declare a `dashboard` section?
- **KPI shows `—`** — the key in `HERO_KPIS` is not among the published metrics.
- **Skeleton is stuck** — `ensureLoaded()` is not called, or the loader throws
  (check `store.error`).
- **A setting is not remembered** — `localStorage` is blocked, or the key differs.
- **A color does not change with the theme** — it is a raw value instead of a
  `--color-*` token, or it is missing from one of the theme blocks in
  `plugin-sdk/styles/colors.css`. The theme scope is
  `fleet-management.theme` (or `fleet-management.theme.<userId>` after
  `ThemeService.useUser()`).

## Related documentation

- How the application is put together: [`ARCHITECTURE.md`](./ARCHITECTURE.md)
- The plugin contract: [`PLUGIN-SDK.md`](./PLUGIN-SDK.md)
