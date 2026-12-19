# Agent Rules for Fleet Management Frontend

These rules are the source of truth for every session on this repository.

## Token Efficiency & Workflow

- **Be concise:** Skip greetings, filler, and summaries. Output only requested code, diffs, or direct technical answers.
- **Minimal context:** Read only exact files and line ranges needed. Never dump entire directories unless instructed.
- **Surgical edits:** Modify only target functions/blocks; never rewrite entire files or reformat unrelated code.
- **Plan first:** If a change spans >2 files, propose a brief bulleted plan before generating diffs.
- **No build loops:** If `npm run build` fails twice on the same error, stop and ask instead of retrying.

## Approval-Required Actions

- **AGENTS.md (highest priority):** Never modify, delete, or rename without explicit prior approval. When approved (
  "yes, you can modify AGENTS.md"), show the exact diff first and wait for confirmation.
- **Code & Docs:** Before creating, editing, or deleting ANY file, present the exact diff (`before → after`) and wait
  for explicit approval. Include affected `docs/` updates in the same diff review.
- **Git:** Present the exact command and wait for approval before running any state-changing git command (`commit`,
  `push`, `branch`, `tag`, `merge`, `rebase`, `reset`, `checkout`, `restore`, `rm`, `mv`, `stash`, `cherry-pick`).
  Read-only commands (`status`, `log`, `diff`, `branch -v`) are exempt.
    - **Branch Naming Convention:** When creating or proposing new branches, use these standard prefixes:
        - `feat/` (e.g., `feat/add-vehicle-page`, `feat/add-drivers-plugin`) — for new functionality or feature
          extensions.
        - `fix/` (e.g., `fix/vehicle-page-crash`) — for bug fixes and correcting issues in existing code.
        - `chore/` (e.g., `chore/update-deps`, `chore/minor-updates`) — for maintenance, config tweaks, or minor
          housekeeping.
        - `refactor/` (e.g., `refactor/fleet-data-service`) — for code restructuring or improvements without behavior
          changes.
        - `update/` or `enhancement/` (e.g., `update/vehicle-model`, `enhancement/add-pti-date`) — for descriptive
          extensions of existing features.
        - `docs/` (e.g., `docs/api-documentation`) — for modifications restricted strictly to documentation.
        - `test/` (e.g., `test/add-plugin-registry-tests`) — for adding or updating unit/integration tests.

- **Shell safety:** Never run destructive commands (`rm -rf`, `git reset --hard`, clean on shared builds). Use
  text-based interactions only.

## Scope Exclusion

- Never read, modify, or delete anything inside `node_modules/`, `dist/`, `.angular/`, or `.idea/`.

## Documentation

- `docs/README.md` is the documentation index; `docs/ARCHITECTURE.md`, `docs/PLUGIN-SDK.md`, and
  `docs/DEVELOPMENT.md` describe the plugin shell, SDK contract, and workflow.
- Update the relevant `docs/` file when behavior, plugin contracts, or commands change.

## Code conventions

- **Angular 22, standalone components, no NgModules.** Use signals/`computed`, `inject()`, and
  `@Service()`-style services; do not introduce NgModule-based patterns.
- **Plugins are the unit of feature delivery.** Each lives in
  `src/app/plugins/<id>/<id>.plugin.ts`, uses `definePlugin({ ... })`, unique `id`, `sdk: SDK_VERSION`, at least
  one page (first page is the plugin home), and an explicit `dashboardSummary` (`custom` / `auto` / `none`) when
  it appears in the nav.
- **Install plugins only via `provideFleetPlugins([...])`** in `src/app/app.config.ts`. Do not add per-plugin
  routes to the shell. The shell, routes, and dashboard must not import plugin internals.
- **Plugin boundaries (enforced by `plugin-boundaries.spec.ts`):** a plugin may import only its own files,
  `src/app/plugin-sdk/`, and `src/app/models/`. Never import another plugin or shell internals.
- **SDK boundaries (enforced by `sdk-boundaries.spec.ts`):** `src/app/plugin-sdk/` must stay self-contained and
  domain-free — no imports escaping the SDK, no `models/` references, and no `Vehicle`, `Report`, or `Alert`
  types. Add generic SDK components/contracts instead of domain-specific ones.
- **Cross-plugin communication:** use capabilities (`provides`/`requires`, `CapabilityRegistryService`) for
  read-only projections and the event bus (`PlatformBusService`) for intents/ids only. Events never carry
  business data; declare known events centrally in `PlatformEvents`.
- **API contracts:** `src/app/models/models.ts` mirrors the backend contract and is the single source of truth for
  DTOs. The SDK intentionally does not re-export it. Plugins map DTOs to SDK generic models (`RowCell`,
  `ExpandableRowModel`, etc.).
- **Data loading:** data services wrap `LazyDataStore` for lazy fetch, `sessionStorage` caching, stale-while-
  revalidate, and `version` bumps. Call `ensureLoaded()` on page/widget entry and keep loading/empty/error states
  in the plugin component.
- **HTTP:** use `HttpClient` against `/api/...`; `proxy.conf.json` forwards `/api` to `http://localhost:8080`
  and strips the `/api` prefix. Alerts still use frontend-only mock data until the backend exposes an endpoint.
- **Theming:** use only semantic `--color-*` tokens from `plugin-sdk/styles/colors.css` (defined for both
  light and dark themes). Non-color tokens, breakpoints, and motion live in `plugin-sdk/styles/theme.css`, imported
  by `src/styles.css`. Never hardcode raw color values in components.
- **Formatting:** Prettier config (`.prettierrc`) uses `printWidth: 100`, `singleQuote: true`; HTML uses the
  `angular` parser.

## Build & runtime

- **Toolchain:** Angular 22, TypeScript 6, Vitest; package manager is npm (`package-lock.json`). Use
  `npm install` only when dependencies change.
- **Dev server:** `npm start` (`ng serve`) serves on `http://localhost:4200`; `/api` is proxied to the backend at
  `http://localhost:8080`. API-backed pages require the backend running.
- **Build check:** `npm run build` must pass before any runtime verification. Production output goes to `dist/`.
- **Tests:** `npm test` (`ng test`, Vitest) runs unit tests, including SDK/plugin boundary specs. Boundary specs
  must stay green after any plugin or SDK change.
- **Backend separation:** This repository is the frontend only. Do not modify the backend project; if the API
  contract changes, update `src/app/models/models.ts` to match.

## Security & authorization

- No auth/authorization implemented; add via dedicated frontend auth module/interceptor when backend support
  exists. Never commit credentials, tokens, or secrets; theme per-user scoping uses `ThemeService.useUser()`.
