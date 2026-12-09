# AGENTS.md

Coding guidelines and project conventions for `angular-boilerplate` (Angular 19.2, TypeScript 5.7, SCSS, Karma/Jasmine).

## Commands

> On Windows PowerShell, use `npm.cmd` / `ng.cmd` if execution policy blocks `npm`.

- `npm start` — Run dev server (`ng serve`)
- `npm run build` — Production build (`ng build`) with bundle and component-style budgets
- `npm test` — Run Karma/Jasmine unit tests (`ng test`)

## Architecture & Directory Structure

- `src/app/core/` — Singleton services (`providedIn: 'root'`) and functional HTTP interceptors (`HttpInterceptorFn`). Never import from `features/` or `shared/` UI components into `core/`.
- `src/app/features/<feature>/` — Lazy-loaded feature views wired in `src/app/app.routes.ts` via `loadComponent` or `loadChildren`. Keep feature-specific components and state scoped inside their feature folder.
- `src/app/shared/` — Reusable, stateless presentational components, directives, and pipes shared across features.
- `src/environments/` — Always import `environment` from `src/environments/environment` (never `environment.development.ts` directly; `angular.json` handles file replacement).

## Angular & Component Practices

- **Standalone by default:** Use standalone components, directives, and pipes only (do not introduce `NgModule`). Only list actually used symbols in `@Component({ imports: [...] })`.
- **Dependency injection:** Prefer `inject()` with `private readonly` fields over constructor parameter injection (matching `ApiService`).
- **Signals & state:** Use Angular Signals (`signal`, `computed`, `effect`) for reactive local state, and signal-based `input()` / `output()` APIs for new component inputs/outputs. Route params can bind directly to component inputs via `withComponentInputBinding()` (enabled in `app.config.ts`).
- **Change detection:** Prefer `ChangeDetectionStrategy.OnPush` on new components backed by signals or observables.
- **Templates & control flow:** Use built-in control flow (`@if`, `@for` with explicit `track`, `@switch`, `@defer`) instead of structural directives (`*ngIf`, `*ngFor`, `*ngSwitch`).
- **Member visibility:** Keep template-bound state and handlers `protected` (e.g. `protected readonly count = signal(0)`), and internal helpers/dependencies `private`.
- **Thin components:** Keep components focused on view state and user interaction; move data fetching, mapping, and business logic into services or pure TypeScript helpers.

## TypeScript & Code Style

- Follow `.editorconfig`: 2-space indentation, UTF-8, single quotes in `.ts`, trailing newline, no trailing whitespace.
- Respect all strict compiler and template checks in `tsconfig.json` (`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `strictTemplates`, `strictInputAccessModifiers`, `strictInjectionParameters`).
- Avoid `any` and non-null assertions (`!`). Use `unknown` or explicit interfaces/types for API payloads and errors.
- Use `app` as the component/directive selector prefix (`app-*`), matching `angular.json`.

## HTTP, Services & RxJS

- Route backend requests through `ApiService` (or domain services built on top of it) instead of injecting `HttpClient` directly in components.
- Implement cross-cutting HTTP concerns (auth headers, error logging, retries) as functional `HttpInterceptorFn`s registered in `app.config.ts`.
- Avoid manual `Subscription` leaks: prefer `toSignal()`, the `async` pipe, or `takeUntilDestroyed()` (`DestroyRef`).

## Styling & Accessibility

- Reuse the CSS custom properties in `src/styles.scss` (`--color-bg`, `--color-surface`, `--color-text`, `--color-muted`, `--color-border`, `--color-primary`, `--color-primary-hover`) rather than hardcoding colors.
- Keep component styles scoped in `*.component.scss` and within `angular.json` budgets (`anyComponentStyle`: 4kB warning / 8kB error; initial bundle: 500kB warning / 1MB error).
- Use semantic HTML (`<main>`, `<section>`, `<article>`, `<nav>`, `<button type="button">`), `routerLink` / `routerLinkActive` for internal links, and `aria-label` where context is helpful.

## Testing

- Co-locate `*.spec.ts` files next to the source file they test.
- Configure `TestBed` with standalone `imports: [ComponentUnderTest]` and modern providers (`provideRouter([])`, `provideHttpClient()`, `provideHttpClientTesting()`).
- Run `npm run build` and `npm test` after substantive changes to verify compilation, strict template checks, budgets, and unit tests.
