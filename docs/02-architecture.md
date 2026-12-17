# Meridian BMS — System Architecture

> Phase 1 deliverable · Status: **Draft for approval** · Last updated: 2026-12-12

## 1. System context

```mermaid
flowchart LR
    U[Browser<br/>Angular SPA] -- HTTPS --> N[Nginx<br/>static SPA + reverse proxy]
    N -- "/api/*, /sanctum/*" --> P[PHP-FPM<br/>Laravel 12 API]
    P --> DB[(PostgreSQL 17)]
    P --> Q[Queue worker<br/>mail, exports]
    Q --> DB
    P -. SMTP .-> M[Mail server<br/>Mailpit in dev]
    Q -. SMTP .-> M
```

The SPA and the API are served from the **same origin** (Nginx routes `/api` to Laravel and everything else to the Angular build). This choice:

- removes CORS from production entirely;
- allows Sanctum **cookie-based SPA authentication** (httpOnly session cookie + CSRF token), which is safer than storing bearer tokens in `localStorage`, where any XSS bug could steal them;
- matches the development setup, where the Angular dev server proxies `/api` and `/sanctum` to Laravel.

Sanctum **personal access tokens** are also supported on the same `auth:sanctum` guard, for Swagger UI, Postman and third-party API clients.

## 2. Technology choices

| Concern | Choice | Version | Rationale |
|---------|--------|---------|-----------|
| Backend framework | Laravel | 12.x | Latest major release that runs on PHP 8.2 (Laravel 13 requires PHP 8.3) |
| Language (runtime) | PHP | 8.2 local / 8.4 in Docker | Code stays 8.2-compatible, so it runs in both |
| Auth | Laravel Sanctum | 4.x | First-party. SPA cookies plus API tokens on one guard |
| RBAC | spatie/laravel-permission | 6.x | Industry standard; roles and permissions stored as data, with cache |
| Audit | spatie/laravel-activitylog | 4.x | Model-level change tracking with before/after diffs |
| Filtering/sorting | spatie/laravel-query-builder | 6.x | Declarative `?filter[]=&sort=&include=` with an allow-list; avoids hand-written filter code in each controller |
| PDF export | barryvdh/laravel-dompdf | 3.x | Blade templates to PDF, no system binaries |
| Excel export | maatwebsite/excel | 3.1.x | Well-known; supports styled sheets and multiple tabs |
| API docs | darkaonline/l5-swagger | 10.x | OpenAPI 3 from PHP attributes; Swagger UI at `/api/documentation` |
| Tests | Pest | 3.x | Readable feature tests; Pest 3 supports PHP 8.2 |
| Database | PostgreSQL | 17 (Docker), ≥14 supported | `CHECK` constraints, partial indexes, `date_trunc`, `FILTER` aggregates |
| Frontend framework | Angular | 22.x | Standalone components, signals, zoneless change detection, new control flow |
| UI kit | Angular Material (M3) | 22.x | Accessible components, themed with our own design tokens |
| Charts | Apache ECharts | 5.x/6.x | Used through a small in-house standalone directive instead of `ngx-echarts`, so we do not depend on a wrapper keeping up with Angular releases |
| Styling | SCSS + CSS custom properties | — | Design tokens exposed as CSS variables, used by both Material and our own components |
| Frontend tests | Vitest (Angular CLI default) | — | Unit tests for services, guards, interceptors and key components |
| Dev mail | Mailpit | latest | Catches password-reset emails locally (web UI on :8025) |
| Containers | Docker + Compose | Compose v2+ | `nginx`, `app`, `queue`, `postgres`, `mailpit` |

## 3. Backend architecture

### 3.1 Layering

```mermaid
flowchart TD
    R[routes/api.php<br/>auth:sanctum + permission:* middleware] --> C[Controller<br/>thin: HTTP in, HTTP out]
    C --> FR[FormRequest<br/>validation + input normalisation]
    C --> S[Service<br/>business rules, DB transactions]
    S --> M[Eloquent Models<br/>relations, casts, scopes]
    M --> DB[(PostgreSQL)]
    C --> RS[API Resource<br/>response shape]
    S --> E[Domain Events / Activity log]
```

| Layer | Responsibility | Must **not** |
|-------|----------------|--------------|
| **Route** | URL, HTTP verb, middleware (`auth:sanctum`, `permission:x.y`, `throttle`) | contain logic |
| **Controller** | Call the request and the service, return a Resource with the right status code | query the DB directly for writes, or hold business rules |
| **FormRequest** | Validate input, normalise it (trim, cast), and run record-specific authorization when needed | perform side effects |
| **Service** | Business rules, `DB::transaction`, row locks, calculations, cross-model writes | know about HTTP (`Request`, `Response`) |
| **Model** | Relations, casts, query scopes, activity-log config | contain multi-model workflows |
| **Resource** | Field selection, formatting, conditional relations and permission-aware fields | run queries (relations are eager-loaded upstream) |

**No repository layer.** Eloquent already is a repository/query abstraction. A second wrapper would add files without adding value. Complex read queries (dashboard and reports) live in dedicated **query classes** (`app/Queries/*`) so they can be tested on their own.

**Enums.** Statuses and types are PHP 8.1 backed enums (`app/Enums`). They are validated with `Rule::enum()` and mirrored as PostgreSQL `CHECK` constraints.

### 3.2 Directory layout (backend)

```
backend/
├── app/
│   ├── Enums/                 EmploymentStatus, TransactionType, StockMovementType, ...
│   ├── Exceptions/            BusinessRuleException (→ 409/422), InsufficientStockException
│   ├── Exports/               Excel export classes (one per report)
│   ├── Http/
│   │   ├── Controllers/Api/V1/  AuthController, EmployeeController, ...
│   │   ├── Middleware/          EnsureUserIsActive
│   │   ├── Requests/            {Module}/Store*Request, Update*Request
│   │   └── Resources/           EmployeeResource, TransactionResource, ...
│   ├── Models/
│   ├── Queries/               DashboardQuery, FinancialReportQuery, InventoryValuationQuery
│   ├── Services/              EmployeeService, TransactionService, StockService, ReportService, SettingsService
│   └── Support/               NumberSequence (reference numbers), Money helpers
├── database/
│   ├── migrations/
│   ├── factories/
│   └── seeders/               PermissionSeeder, RoleSeeder, DemoDataSeeder, ...
├── resources/views/reports/   Blade templates for PDF exports
├── routes/api.php             /api/v1/*
└── tests/
    ├── Feature/{Auth,Employees,Customers,Finance,Inventory,Reports,Admin}/
    └── Unit/{Services,Queries}/
```

### 3.3 API conventions

| Convention | Rule |
|------------|------|
| Base path | `/api/v1` |
| Format | JSON, `snake_case` keys. Dates are ISO-8601. Money is a **string** with 2 decimals (`"1250.00"`) to avoid float rounding in JavaScript |
| Collections | `{ "data": [...], "links": {...}, "meta": { current_page, per_page, total, ... } }` |
| Pagination | `?page=2&per_page=25` (max 100) |
| Filtering | `?filter[status]=active&filter[department_id]=3&filter[search]=jane` |
| Sorting | `?sort=-hire_date,last_name` (a leading `-` means descending), allow-listed per endpoint |
| Includes | `?include=department` (allow-listed) |
| Status codes | `200` read/update · `201` create · `204` delete · `401` · `403` · `404` · `409` business-rule conflict · `422` validation · `429` throttled · `500` |
| Error body | `{ "message": "Human readable", "code": "INSUFFICIENT_STOCK", "errors": { "field": ["..."] } }`. `errors` is present only on 422 |

Errors are rendered centrally in `bootstrap/app.php` (`withExceptions`). Controllers never build error responses by hand.

### 3.4 Endpoint map (summary)

Full OpenAPI documentation is produced in Phase 3. All routes are under `/api/v1`, and every route except `auth/*` requires `auth:sanctum`.

| Module | Endpoints | Permission |
|--------|-----------|------------|
| Auth | `POST auth/login`, `POST auth/logout`, `POST auth/register`, `POST auth/forgot-password`, `POST auth/reset-password`, `GET/PUT auth/me`, `PUT auth/me/password` (login returns a session for the SPA or a bearer token for other clients) | public / authenticated |
| Dashboard | `GET dashboard/summary`, `GET dashboard/charts` | `dashboard.view` |
| Departments | `apiResource departments` | `departments.view` / `departments.manage` |
| Employees | `apiResource employees` | `employees.{view,create,update,delete}` |
| Customers | `apiResource customers`, `GET customers/{id}/transactions` | `customers.*` (+ `transactions.view`) |
| Financial categories | `apiResource financial-categories` | `transactions.view` / `finance.categories.manage` |
| Transactions | `apiResource transactions`, `GET transactions/summary` | `transactions.*` |
| Product categories | `apiResource product-categories` | `products.view` / `products.update` |
| Products | `apiResource products`, `GET products/low-stock`, `GET products/valuation` | `products.*` |
| Stock movements | `GET stock-movements`, `GET products/{id}/movements`, `POST products/{id}/movements` | `products.view` / `stock.adjust` |
| Reports | `GET reports/{financial,employees,customers,inventory}?format=json\|pdf\|xlsx` | `reports.view` (+ `reports.export` for files) |
| Users | `apiResource users`, `PATCH users/{id}/status` | `users.*` |
| Roles | `apiResource roles`, `GET permissions` | `roles.manage` |
| Activity log | `GET activity-logs`, `GET activity-logs/modules` | `activity-logs.view` |
| Settings | `GET settings`, `PUT settings`, `GET settings/public` (no auth: company name, registration flag) | `settings.manage` |
| Meta | `GET meta/options` (enum values and labels for forms and filters) | authenticated |
| Health | `GET /api/health` | public |

### 3.5 Authorization model

Permissions follow `<module>.<action>` naming and are seeded from a single catalog (`PermissionSeeder`). Routes reference them with `permission:` middleware. Record-level rules (e.g. "cannot delete yourself", "only a Super Admin can grant Super Admin") are enforced in Services and Form Requests and return `403` or `409`.

| Permission | Super Admin | Admin | Finance | HR | Sales | Inventory | Viewer |
|------------|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| dashboard.view | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| employees.view | ✓ | ✓ | | ✓ | | | ✓ |
| employees.create / update / delete | ✓ | ✓ | | ✓ | | | |
| departments.view | ✓ | ✓ | | ✓ | | | ✓ |
| departments.manage | ✓ | ✓ | | ✓ | | | |
| customers.view | ✓ | ✓ | ✓ | | ✓ | | ✓ |
| customers.create / update / delete | ✓ | ✓ | | | ✓ | | |
| transactions.view | ✓ | ✓ | ✓ | | ✓ | | ✓ |
| transactions.create / update / delete | ✓ | ✓ | ✓ | | | | |
| finance.categories.manage | ✓ | ✓ | ✓ | | | | |
| products.view | ✓ | ✓ | | | ✓ | ✓ | ✓ |
| products.create / update / delete | ✓ | ✓ | | | | ✓ | |
| stock.adjust | ✓ | ✓ | | | | ✓ | |
| reports.view | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| reports.export | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| users.view / create / update / delete | ✓ | ✓ | | | | | |
| roles.manage | ✓ | ✓ | | | | | |
| activity-logs.view | ✓ | ✓ | | | | | ✓ |
| settings.manage | ✓ | ✓ | | | | | |

Super Admin is granted all permissions through `Gate::before`, so new permissions never need to be assigned to it. Report contents are filtered by module permission: an HR Manager gets the employee report but receives `403` for the financial report.

### 3.6 Key business rules and how they are guaranteed

| Rule | Application layer | Database layer |
|------|-------------------|----------------|
| Stock never negative | `StockService` locks the product row (`lockForUpdate`) inside `DB::transaction`, then checks the balance | `CHECK (quantity_on_hand >= 0)` |
| Quantity on hand = Σ movements | Only `StockService` writes `quantity_on_hand`; every movement stores `balance_after` | `quantity_on_hand` is not mass-assignable; a test asserts the invariant |
| Weighted average cost | `new_cost = (qty × cost + in_qty × in_cost) / (qty + in_qty)`, rounded to 4 dp | `cost_price numeric(14,4) CHECK (>= 0)` |
| Category type matches transaction type | FormRequest rule | Composite FK `(category_id, type) → financial_categories(id, type)` |
| Amounts positive | FormRequest `gt:0` | `CHECK (amount > 0)` |
| Unique reference numbers | `NumberSequence` service (`TRX-2026-000123`, `EMP-00042`) | `UNIQUE` index |
| Terminated employees have a date | FormRequest `required_if` | `CHECK (status <> 'terminated' OR termination_date IS NOT NULL)` |

Money is stored as `numeric(14,2)` and never as float. Totals are computed in SQL (`SUM`) and returned as strings. PHP arithmetic on money uses `bcmath`.

## 4. Data model (overview)

Exact columns, types, indexes and constraints are finalised in Phase 2. Tables that belong to packages (spatie permission and activitylog, Sanctum, sessions, cache, jobs) are omitted below for readability.

```mermaid
erDiagram
    users ||--o{ transactions : "records"
    users ||--o{ stock_movements : "performs"
    users |o--o| employees : "may be linked to"
    users }o--o{ roles : "model_has_roles"
    roles }o--o{ permissions : "role_has_permissions"

    departments ||--o{ employees : "employs"
    employees |o--o{ departments : "manages"

    customers ||--o{ transactions : "has"
    financial_categories ||--o{ transactions : "classifies"

    product_categories ||--o{ products : "groups"
    products ||--o{ stock_movements : "changes"

    users {
        bigint id PK
        string name
        string email UK
        string password
        boolean is_active
        timestamp last_login_at
    }
    departments {
        bigint id PK
        string code UK
        string name UK
        bigint manager_id FK "nullable → employees"
    }
    employees {
        bigint id PK
        string employee_number UK
        bigint department_id FK
        bigint user_id FK "nullable, unique"
        string first_name
        string last_name
        string email UK
        string job_title
        string employment_type "enum"
        string status "enum"
        date hire_date
        date termination_date "nullable"
        numeric salary "14,2"
        timestamp deleted_at
    }
    customers {
        bigint id PK
        string customer_number UK
        string type "individual | company"
        string name
        string company_name "nullable"
        string email
        string phone
        string country
        string status "enum"
        timestamp deleted_at
    }
    financial_categories {
        bigint id PK
        string name
        string type "income | expense"
        string color
        boolean is_active
    }
    transactions {
        bigint id PK
        string reference UK
        string type "income | expense"
        bigint category_id FK
        bigint customer_id FK "nullable"
        bigint recorded_by FK
        numeric amount "14,2 > 0"
        date transaction_date
        string payment_method "enum"
        string payee "nullable"
        timestamp deleted_at
    }
    product_categories {
        bigint id PK
        string name UK
    }
    products {
        bigint id PK
        string sku UK
        bigint category_id FK
        string name
        string unit
        numeric cost_price "14,4"
        numeric selling_price "14,2"
        integer quantity_on_hand ">= 0"
        integer reorder_level
        boolean is_active
        timestamp deleted_at
    }
    stock_movements {
        bigint id PK
        bigint product_id FK
        bigint user_id FK
        string type "enum"
        integer quantity_change "<> 0"
        integer balance_after ">= 0"
        numeric unit_cost
        string reference
    }
    settings {
        string key PK
        jsonb value
    }
```

**Deletion policy.** Business records (employees, customers, transactions, products) are soft-deleted so history and reports stay consistent. Stock movements are immutable: a mistake is corrected with a compensating `adjustment`, never by editing or deleting the movement. Foreign keys use `RESTRICT` by default, and `SET NULL` only where the link is optional (e.g. `transactions.customer_id`).

**Planned indexes (beyond PKs, FKs and uniques):** `transactions(transaction_date)`, `transactions(type, transaction_date)`, `employees(status, department_id)`, `stock_movements(product_id, created_at)`, a partial index on products where `quantity_on_hand <= reorder_level`, and trigram (`pg_trgm`) indexes for name/email search on employees and customers.

**Demo data (seeders):** 12 months of simulated trading for a fictional distributor: 7 departments, 52 employees, 120 customers, about 3,750 transactions, 58 products and about 5,500 stock movements, plus one demo user per role. The final schema, constraints and data volumes are in [03-database.md](03-database.md).

## 5. Frontend architecture

### 5.1 Structure

```
frontend/src/app/
├── core/                        singletons, loaded once
│   ├── auth/                    AuthService (signals), authGuard, permissionGuard, guestGuard
│   ├── http/                    api base-URL, error, and loading interceptors
│   ├── layout/                  AppShell: sidebar, topbar, breadcrumb, user menu
│   ├── notifications/           ToastService (MatSnackBar wrapper)
│   └── models/                  shared API types (Paginated<T>, ApiError, ...)
├── shared/                      reusable, stateless UI
│   ├── components/              data-table, page-header, stat-card, empty-state,
│   │                            confirm-dialog, status-chip, filter-bar, money
│   ├── directives/              echarts, hasPermission (*appCan)
│   └── pipes/                   money, relative-date
└── features/                    lazy-loaded route bundles
    ├── auth/                    login, register, forgot/reset password
    ├── dashboard/
    ├── employees/               list, detail, form; departments
    ├── customers/
    ├── finance/                 transactions, categories, summary
    ├── inventory/               products, movements, low-stock, valuation
    ├── reports/
    └── admin/                   users, roles (permission matrix), activity log, settings
```

### 5.2 Patterns

- **Standalone components only**, with `ChangeDetectionStrategy.OnPush` and zoneless change detection.
- **State:** each feature has a small `*Store` service that holds **signals** (`items`, `loading`, `error`, `filters`). HTTP calls stay as RxJS (`HttpClient`), and results become signals through `toSignal`/`rxResource`. NgRx is not used, because the app has no cross-feature shared state that would justify it.
- **Data tables:** one generic `DataTableComponent`. Search, filters and sort are sent to the server and kept in the URL query string, so a filtered view can be bookmarked and the back button works.
- **Forms:** typed Reactive Forms. Server `422` errors are mapped onto the matching form controls automatically.
- **Auth flow:** `GET /sanctum/csrf-cookie`, then `POST /api/v1/auth/login`, then `GET auth/me` (user, roles, flattened permissions). Angular's built-in XSRF support sends the `X-XSRF-TOKEN` header. A `401` from any request clears state and redirects to `/login?returnUrl=…`.
- **Permissions in UI:** the `*appCan="'employees.create'"` structural directive and `permissionGuard` route data both read the same signal from `AuthService`.
- **UX states:** every list view has skeleton loading, an empty state with a call to action, and an error state with retry. Mutations show toasts. Deletes and other destructive actions open a confirmation dialog.

### 5.3 Design direction

The goal is an enterprise SaaS look that does not resemble a default Material demo.

- **Layout:** a dark ink sidebar (collapsible to icons, a drawer on mobile) and a light, slightly warm neutral content canvas. Pages use a 12-column grid with a max width of 1440 px.
- **Type:** Inter, self-hosted through `@fontsource` (no external font CDN). Money and KPI figures use `tabular-nums` so digits line up in columns.
- **Colour:** one confident brand accent plus semantic tokens: `--income` green, `--expense` coral, `--warning` amber (low stock), `--info`. The chart palette is derived from the same tokens.
- **Components:** flat cards with 1 px borders instead of heavy shadows, compact (dense) tables, status chips, and numeric columns aligned right.
- **Dark mode:** included as a token swap, because the design system is token-driven.

## 6. Security checklist

- Sanctum stateful domains are restricted to the app host. Session cookies are `HttpOnly`, `Secure` (production) and `SameSite=Lax`.
- `throttle:login` (5/min) and `throttle:password-reset` (3/min) rate limiters.
- The `EnsureUserIsActive` middleware rejects deactivated users on every request.
- Password policy: `Password::min(8)->letters()->mixedCase()->numbers()`, with `uncompromised()` only in production.
- Mass-assignment protection through explicit `$fillable`. Sensitive fields such as `quantity_on_hand`, `recorded_by` and `is_active` are set only by services.
- Nginx sets `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, a CSP, and HSTS on TLS. Requests to dotfiles and the PHP source are denied.
- Production uses `APP_DEBUG=false`. Error responses never expose stack traces.

## 7. Testing strategy

| Level | Tooling | Coverage target |
|-------|---------|-----------------|
| Backend feature | Pest + `RefreshDatabase` on a dedicated PostgreSQL test database | Every endpoint: happy path, validation `422`, `401`, `403`, `404`, `409` |
| Backend unit | Pest | Services and query classes: weighted average cost, financial summaries, period comparisons, number sequences |
| Database | Pest | Relationships, cascade/restrict behaviour, `CHECK` constraints rejecting invalid rows |
| Frontend unit | Vitest | AuthService, guards, interceptors, money pipe, data-table behaviour |
| End-to-end (optional) | Playwright | Login per role and a smoke test of each module. Also used to capture portfolio screenshots |

## 8. Deployment topology

```
docker-compose.yml            (development: bind mounts, Mailpit, ng serve on host)
docker-compose.prod.yml       (production: built images, no bind mounts)
docker/
├── php/Dockerfile            multi-stage: composer deps → php:8.4-fpm-alpine runtime
├── nginx/Dockerfile          multi-stage: node build of Angular → nginx:alpine with dist/
├── nginx/default.conf        SPA fallback, /api → php-fpm, security headers, gzip
└── postgres/init.sql         creates the test database and the pg_trgm extension
```

Production guide (Phase 7): an Ubuntu server, either Docker Compose behind host Nginx with Let's Encrypt, or a bare-metal alternative (PHP-FPM + Nginx + systemd queue worker + Supervisor).

## 9. Delivery plan

| Phase | Output | Exit criteria |
|-------|--------|---------------|
| **1. Requirements & architecture** | This document and `01-requirements.md` | Approved by you |
| 2. Structure & database | Monorepo, `git init`, Laravel + Angular scaffolds, all migrations, models, factories, seeders, final ERD | `migrate:fresh --seed` succeeds on PostgreSQL. Constraint tests pass |
| 3. Backend API | Auth, RBAC, all module endpoints, reports/exports, activity log, Swagger | Feature tests pass. Swagger UI lists all endpoints |
| 4. Angular frontend | Design system, shell, all feature screens | `ng build` clean with strict mode |
| 5. Integration | Wire screens to the real API, permission-aware UI, error mapping | Every role can complete its workflows end to end |
| 6. Testing & debugging | Fill coverage gaps, frontend unit tests, bug fixes, N+1 audit | All suites green |
| 7. Docker & deployment | Dockerfiles, Compose (dev/prod), Nginx config, deployment guide | `docker compose up` gives a working app from a fresh clone |
| 8. Docs & portfolio | README, API docs, ERD, screenshots, demo credentials, GitHub Actions CI | Repository ready to publish |

## 10. Risks and open decisions

| # | Item | Impact | Proposed handling |
|---|------|--------|-------------------|
| R1 | Local **PHP 8.2 reaches end of security support on 2026-12-31** | Portfolio reviewers may notice an EOL runtime. It also blocks Laravel 13 | Build on Laravel 12 with 8.2-compatible code, and use PHP 8.4 in Docker. Upgrading local PHP to 8.4 now would let us start on Laravel 13 instead |
| R2 | Composer 2.2.6 (2022) | Some current packages warn about or need newer Composer features | Run `composer self-update` (≥ 2.8) before Phase 2 |
| R3 | Local PostgreSQL 14, Docker 17 | Minor SQL feature differences | Write migrations against PostgreSQL 14 features only |
| R4 | Third-party package support for the latest Angular/Laravel | Delays if a package lags behind | ECharts is wrapped in-house. Export packages are verified at the start of Phase 3, with `openspout` as the Excel fallback |
| R5 | Sanctum cookie auth needs the same site | Misconfiguration causes CSRF/419 errors | The dev proxy (`proxy.conf.json`) and production Nginx both serve one origin. Covered in the README troubleshooting section |
