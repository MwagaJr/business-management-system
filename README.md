# Meridian BMS

Business Management System: employees, customers, finance, inventory, reporting and administration.

**Stack:** Laravel 12 · PHP 8.2+ · PostgreSQL 17 · Angular 22 · Angular Material · Apache ECharts · Docker

> Work in progress. A full README, with screenshots, API documentation and deployment guides, comes in a later phase.

## Repository layout

```
backend/    Laravel 12 REST API (Sanctum, spatie/permission, activitylog, Pest)
frontend/   Angular 22 SPA
docker/     Container configuration
docs/       Requirements, architecture and database design
```

## Quick start (development)

Prerequisites: PHP 8.2+ with `pdo_pgsql` and `bcmath`, Composer, Node 22+, Docker.

```bash
# 1. Database (PostgreSQL on localhost:5433) and Mailpit (http://localhost:8025)
docker compose up -d

# 2. Backend
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed    # ~60 s: builds 12 months of demo data
./vendor/bin/pest                   # runs against the meridian_testing database

# 3. Frontend
cd ../frontend
npm install
npm start                           # http://localhost:4200 (builds the icon sprite first)
```

Run the API with `php artisan serve` (http://localhost:8000). Interactive API documentation (Swagger UI) is at http://localhost:8000/api/documentation; after changing endpoint annotations, regenerate it with `php artisan l5-swagger:generate`.

The Angular dev server proxies `/api` and `/sanctum` to `127.0.0.1:8000` (see `frontend/proxy.conf.json`), so the browser sees one origin and Sanctum's cookie session works without CORS. If the API runs on another port, edit the proxy targets. Sign-in is cookie-based: `SANCTUM_STATEFUL_DOMAINS` must include `localhost:4200` and `SESSION_DOMAIN` must be `localhost` (both are set in `.env.example`).

Demo login (every account uses the password `Password123!`): `superadmin@meridian.test`, `admin@`, `finance@`, `hr@`, `sales@`, `inventory@` and `viewer@meridian.test`. See [docs/03-database.md](docs/03-database.md#demo-accounts).

## Tests

| Suite | Command | What it covers |
|---|---|---|
| Backend (Pest) | `cd backend && ./vendor/bin/pest` | Every endpoint's happy path and its 401/403/404/409/422 responses, services, report queries, and an N+1 guard that fails if a list's query count grows with its rows. Runs against `meridian_testing`. |
| Frontend unit (Vitest) | `cd frontend && npm test -- --watch=false` | Auth service, route guards, HTTP interceptor, error handler, pipes, form helpers, the `*can` directive, URL-backed list state. |
| End to end (Playwright) | `cd frontend && npm run e2e` | Each role's navigation and access, plus the HR, sales/finance, inventory and administration workflows in a real browser. |

The end-to-end suite drives the real stack, not mocks. Before running it:

- seed the database (`php artisan migrate:fresh --seed`);
- start the API on port 8000 and `npm start` on port 4200;
- make sure Google Chrome is installed.

Set `E2E_BASE_URL` to test another address. Each test creates uniquely named records and removes them. A few records are kept by design: an archived product, a soft-deleted transaction, and a department kept for its archived employee. Reseed to clear them. `npm run e2e:report` opens the last HTML report.

## Documentation

- [Requirements](docs/01-requirements.md)
- [Architecture](docs/02-architecture.md)
- [Database design and ER diagram](docs/03-database.md)
