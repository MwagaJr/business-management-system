# Meridian BMS — Requirements Specification

> Phase 1 deliverable · Status: **Draft for approval** · Last updated: 2026-12-12

Meridian BMS is a web-based Business Management System for small and medium-sized businesses. It brings people (employees), relationships (customers), money (income and expenses), and stock (inventory) into one application with role-based access, reporting and an audit trail.

---

## 1. Goals

| # | Goal | Measured by |
|---|------|-------------|
| G1 | Give owners a single, real-time view of business health | Dashboard KPIs computed from live data, not cached snapshots older than 5 minutes |
| G2 | Replace spreadsheets for HR, customer, finance and stock records | Full CRUD with validation, search, filtering and history for each module |
| G3 | Enforce least-privilege access | Every API endpoint, except public auth endpoints, is guarded by a named permission |
| G4 | Make every change traceable | Create/update/delete on business records writes an activity log entry |
| G5 | Produce shareable reports | Every report exportable to PDF and Excel |

## 2. User roles (personas)

| Role | Typical user | Scope |
|------|--------------|-------|
| **Super Admin** | Product owner / IT | Unrestricted. Cannot be deleted or demoted by other users |
| **Administrator** | Operations manager | All business modules, user management, settings |
| **Finance Manager** | Accountant | Transactions, financial categories, financial reports; read-only customers |
| **HR Manager** | HR officer | Employees, departments, employee reports |
| **Sales Manager** | Account manager | Customers, read-only transactions, customer reports |
| **Inventory Manager** | Store keeper | Products, stock movements, inventory reports |
| **Viewer** | Auditor / stakeholder | Read-only access to all business modules and reports |

Roles are data, not code. Administrators can create new roles and assign any combination of permissions (see §4.H).

## 3. Functional requirements

Requirement IDs (e.g. `AUTH-01`) are referenced by tests and commit messages.

### A. Authentication & Authorization

| ID | Requirement |
|----|-------------|
| AUTH-01 | Users log in with email + password. Failed attempts are rate limited (5 per minute per email+IP) |
| AUTH-02 | Users log out, which invalidates the session/token server-side |
| AUTH-03 | Self-registration, controlled by the `allow_registration` setting. New users receive the default role from settings (default: Viewer) |
| AUTH-04 | Password reset via emailed, time-limited (60 min), single-use link |
| AUTH-05 | Authenticated users can view and update their own profile and change their password (requires current password) |
| AUTH-06 | Deactivated users cannot log in, and their existing sessions/tokens are revoked |
| AUTH-07 | Role-Based Access Control: users have one or more roles; roles have permissions |
| AUTH-08 | Authorization is enforced on the server for every endpoint. The UI hides actions the user cannot perform, but this is a convenience, not a control |
| AUTH-09 | The API returns `401` when unauthenticated and `403` when authenticated but not permitted |

### B. Dashboard

| ID | Requirement |
|----|-------------|
| DASH-01 | KPI cards: total revenue, total expenses, net profit, profit margin for the selected period (default: current month), each with % change vs the previous period |
| DASH-02 | KPI cards: active employees, active customers, inventory value, low-stock item count |
| DASH-03 | Monthly revenue vs expense chart (last 12 months) |
| DASH-04 | Expense breakdown by category (donut chart) for the selected period |
| DASH-05 | Recent transactions (latest 10) |
| DASH-06 | Business performance analytics: monthly net profit trend, top 5 customers by revenue, top income categories |
| DASH-07 | Dashboard widgets respect permissions. A user without `transactions.view` does not receive financial figures |

### C. Employee Management

| ID | Requirement |
|----|-------------|
| EMP-01 | Create, view, update, and soft-delete employees |
| EMP-02 | Profile: auto-generated employee number, name, email, phone, date of birth, gender, address, job title, hire date, salary, employment type, emergency contact, notes |
| EMP-03 | Department assignment (one department per employee). Departments have a name, code, description and optional manager (an employee) |
| EMP-04 | Employment status: `active`, `probation`, `on_leave`, `suspended`, `terminated`. Terminating requires a termination date |
| EMP-05 | Employment type: `full_time`, `part_time`, `contract`, `intern` |
| EMP-06 | Search by name, email or employee number. Filter by department, status and employment type. Sort by name, hire date and salary. Paginated |
| EMP-07 | Department CRUD. A department with employees cannot be deleted (`409 Conflict`) |

### D. Customer Management

| ID | Requirement |
|----|-------------|
| CUS-01 | Register, view, update, and soft-delete customers |
| CUS-02 | Customer type `individual` or `company`. Company customers have company name and tax number |
| CUS-03 | Contact information: email, phone, address (line 1/2, city, region, postal code, country), website, primary contact person |
| CUS-04 | Status: `active`, `inactive`, `lead` |
| CUS-05 | Customer profile shows lifetime revenue, number of transactions, last transaction date and paginated transaction history |
| CUS-06 | Search by name, company, email or phone. Filter by type, status and country |

### E. Financial Management

| ID | Requirement |
|----|-------------|
| FIN-01 | Record income transactions (optionally linked to a customer) |
| FIN-02 | Record expense transactions (optionally linked to a vendor name/payee) |
| FIN-03 | Financial categories, each typed `income` or `expense`. A transaction's category type must match the transaction type |
| FIN-04 | Transaction fields: auto reference number, type, category, amount (> 0, 2 decimals), date, payment method, description, customer, payee, recorded-by user |
| FIN-05 | Transaction history: search, filter by type/category/customer/payment method/date range/amount range, sort, paginate |
| FIN-06 | Financial summary for any date range: total income, total expense, net, margin, and totals by category |
| FIN-07 | Date-based reports grouped by day, week or month |
| FIN-08 | Transactions are soft-deleted. Deleted transactions are excluded from all totals |
| FIN-09 | A category in use cannot be deleted (`409`). It can be deactivated |

### F. Inventory Management

| ID | Requirement |
|----|-------------|
| INV-01 | Product registration: SKU (unique), name, description, product category, unit of measure, cost price, selling price, reorder level, status |
| INV-02 | Stock levels are changed only through stock movements. Quantity on hand is never edited directly |
| INV-03 | Stock movement types: `opening`, `purchase`, `sale`, `return`, `adjustment`, `damage`. Each records the quantity change, the resulting balance, unit cost, reference, notes and user |
| INV-04 | Stock can never go negative. Concurrent movements are serialized with row-level locks |
| INV-05 | Purchases update cost price using the weighted average cost method |
| INV-06 | Low-stock alert when quantity on hand ≤ reorder level: list endpoint, dashboard count, and badge in the navigation |
| INV-07 | Inventory valuation: Σ(quantity on hand × cost price), in total and per category |
| INV-08 | Movement history per product and globally, filterable by type and date range |

### G. Reporting

| ID | Requirement |
|----|-------------|
| REP-01 | Monthly financial report: income, expense and net by month for a date range, with category breakdown |
| REP-02 | Employee report: headcount by department, status and employment type; total monthly payroll |
| REP-03 | Customer report: customers by status/type, top customers by revenue, new customers per month |
| REP-04 | Inventory report: stock on hand, valuation, low-stock items, movement summary for a period |
| REP-05 | Each report is viewable in the app and exportable to **PDF** and **Excel (.xlsx)** |
| REP-06 | Exports include company name, report title, period, generation timestamp and the user who generated them |

### H. System Administration

| ID | Requirement |
|----|-------------|
| ADM-01 | User management: create, edit, deactivate/reactivate, delete, and assign roles |
| ADM-02 | Users cannot delete or deactivate themselves. Only a Super Admin can assign the Super Admin role |
| ADM-03 | Role management: create, rename and delete custom roles, and toggle permissions in a matrix UI. System roles cannot be deleted |
| ADM-04 | Activity log: who did what, to which record, when, from which IP, with before/after values. Filterable by user, module, action and date |
| ADM-05 | System settings: company profile (name, email, phone, address, logo URL), currency code, date format, fiscal year start month, default low-stock threshold, registration toggle, default role for new users |

## 4. Non-functional requirements

| Area | Requirement |
|------|-------------|
| **Security** | Passwords hashed with bcrypt. Sanctum authentication. CSRF protection for the SPA. Login and password-reset endpoints rate limited. No mass assignment of protected fields. Security headers set at Nginx. Secrets only in environment variables |
| **Performance** | List endpoints p95 < 300 ms with demo data on a 2 vCPU host. No N+1 queries (lazy loading disabled outside production). Indexes on all foreign keys and common filter columns |
| **Data integrity** | Foreign keys, `CHECK` constraints and unique constraints in PostgreSQL, not only in application code. Multi-table writes run in database transactions |
| **Usability** | Responsive from 360 px to desktop. Loading, empty and error states on every data view. Destructive actions need confirmation. Keyboard-accessible, WCAG 2.1 AA contrast |
| **Maintainability** | Thin controllers. Business logic in services. Validation in Form Requests. Output shaped by API Resources. Strict TypeScript. Lint and format on CI |
| **Observability** | Structured JSON logs in production. Activity log for business events. Health-check endpoint `/api/health` |
| **Portability** | Runs locally and in production with a single `docker compose up`. Configuration only via `.env` |
| **Testability** | Backend feature tests run against PostgreSQL (not SQLite), so constraint and SQL behaviour match production |

## 5. Out of scope (v1)

These are documented as future work, so reviewers can see they were considered:

- Multi-tenancy (multiple companies in one installation)
- Invoicing/quotations, purchase orders and supplier management
- Payroll processing (salary is recorded, not paid)
- Multi-currency transactions (one system currency, configurable)
- Two-factor authentication and SSO
- Real-time push (WebSockets); the dashboard refreshes on demand

## 6. Acceptance criteria for the project

1. A fresh clone runs end to end with `docker compose up` followed by one seed command.
2. Every module listed in §3 works against the real API and PostgreSQL, with no mocked responses.
3. Each demo role can log in and sees only what its permissions allow.
4. The backend test suite passes in CI.
5. The README, architecture document, ER diagram, API docs (Swagger UI) and screenshots are present.
