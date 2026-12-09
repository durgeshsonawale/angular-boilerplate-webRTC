# Angular Boilerplate

A clean Angular 19 boilerplate project using standalone components, lazy-loaded routes, SCSS design tokens, environment configurations, and a typed HTTP layer.

## Structure

```text
src/
├── app/
│   ├── core/
│   │   ├── interceptors/
│   │   │   └── error.interceptor.ts   # Functional HTTP error interceptor
│   │   └── services/
│   │       └── api.service.ts         # Typed HttpClient wrapper
│   ├── features/
│   │   ├── about/                     # Lazy-loaded About route
│   │   └── home/                      # Lazy-loaded Home route
│   ├── shared/
│   │   └── components/
│   │       └── navbar/                # Shared top navigation bar
│   ├── app.component.*                # Root application shell
│   ├── app.config.ts                  # Providers (router, HttpClient, zone coalescing)
│   └── app.routes.ts                  # Application route definitions
├── environments/
│   ├── environment.ts                 # Production environment config
│   └── environment.development.ts     # Development environment config
└── styles.scss                        # Global styles and CSS variables
```

## Available Scripts

> **Windows PowerShell note:** If `npm` is blocked by execution policy, use `npm.cmd` (or `ng.cmd`).

- `npm start` — Run the development server at `http://localhost:4200/`
- `npm run build` — Build the production bundle to `dist/angular-boilerplate`
- `npm test` — Run unit tests with Karma & Jasmine
