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
npx ng serve                        # http://localhost:4200
```

Run the API with `php artisan serve` (http://localhost:8000). Interactive API documentation (Swagger UI) is at http://localhost:8000/api/documentation; after changing endpoint annotations, regenerate it with `php artisan l5-swagger:generate`.

Demo login (every account uses the password `Password123!`): `superadmin@meridian.test`, `admin@`, `finance@`, `hr@`, `sales@`, `inventory@` and `viewer@meridian.test`. See [docs/03-database.md](docs/03-database.md#demo-accounts).

## Documentation

- [Requirements](docs/01-requirements.md)
- [Architecture](docs/02-architecture.md)
- [Database design and ER diagram](docs/03-database.md)
