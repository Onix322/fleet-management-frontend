# FleetManagement

Fleet-management's web frontend.

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.2.2.

## Documentation

All documentation lives in [``](docs/README.md). Start with the index:

- [`docs/README.md`](docs/README.md) — **Documentation index** (captions and
  reading order for every document).
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — **Architecture — how
  everything works**: shell, plugins, routes, dashboard, capabilities, event
  bus, data/cache, settings.
- [`PLUGIN-SDK.md`](PLUGIN-SDK.md) — **Plugin SDK — the contract for
  writing a plugin.**
- [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) — **Development — run, build,
  test and debug.**

## Architecture at a glance

The app is a **shell** (topbar + sidebar + workspace) plus **plugins** registered
in `app/app.config.ts` through `provideFleetPlugins([...])`. The shell does
not know the plugins: it discovers pages, navigation, dashboard sections and
settings from their definitions. Plugins communicate exclusively through
**capabilities** (pull) and the **event bus** (push), without importing each
other.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `../dist` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
