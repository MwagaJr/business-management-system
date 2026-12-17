# Meridian BMS: frontend

Angular 22 SPA (standalone components, signals, zoneless, OnPush) with Angular Material 3 and Apache ECharts.

```bash
npm install
npm start          # dev server on http://localhost:4200, proxied to the API on :8000
npm run build      # production build in dist/
npm run icons      # rebuild public/icons.svg (also runs before start and build)
```

## Layout

```
src/app/core/      auth (service, guards), HTTP interceptor, layout shell, app-wide services, API types
src/app/shared/    reusable components, pipes, directives (*appCan, [appChart]) and helpers
src/app/features/  one folder per module: auth, dashboard, employees, customers, finance,
                   inventory, reports, admin, account, errors
src/styles.scss    design tokens (--mb-*), Material theme and shared layout classes
```

## Conventions

- Data is loaded with `httpResource`; list state (page, sort, search, filters) lives in the URL via `injectListQuery`, so every list view can be bookmarked.
- Permissions come from `/auth/me`. Routes are guarded with `permissionGuard`, and UI controls use `*appCan="'permission.name'"`. The API enforces the same rules again.
- Icons are Material Symbols compiled into one SVG sprite by `scripts/build-icons.mjs`. The script collects names from `svgIcon="…"`, `icon="…"` and `icon: '…'` in the source. An icon chosen at runtime must be listed in an `// icons: a b c` comment, or it will be missing from the sprite.
