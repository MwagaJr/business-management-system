# Meridian BMS — Database Design

> Phase 2 deliverable · PostgreSQL 17 (compatible with 14+) · Last updated: 2026-12-12

## 1. Entity-relationship diagram

```mermaid
erDiagram
    users ||--o| employees : "login for (optional)"
    users ||--o{ transactions : "recorded_by"
    users ||--o{ stock_movements : "performed"
    users }o--o{ roles : "model_has_roles"
    roles }o--o{ permissions : "role_has_permissions"
    users ||--o{ personal_access_tokens : "API tokens"

    departments ||--o{ employees : "employs"
    employees |o--o{ departments : "manages (manager_id)"

    customers |o--o{ transactions : "customer_id (optional)"
    financial_categories ||--o{ transactions : "(category_id, type)"

    product_categories ||--o{ products : "groups"
    products ||--o{ stock_movements : "ledger"

    users {
        bigint id PK
        varchar name
        varchar email UK "lower-case CHECK"
        varchar phone
        varchar password "bcrypt"
        boolean is_active
        timestamp last_login_at
        varchar last_login_ip
    }
    departments {
        bigint id PK
        varchar code UK
        varchar name UK
        text description
        bigint manager_id FK "→ employees, SET NULL"
    }
    employees {
        bigint id PK
        varchar employee_number UK "EMP-00001 (sequence)"
        bigint user_id FK,UK "→ users, SET NULL"
        bigint department_id FK "→ departments, RESTRICT"
        varchar first_name
        varchar last_name
        varchar email "unique among non-deleted"
        varchar phone
        date date_of_birth
        varchar gender
        varchar job_title
        varchar employment_type
        varchar status
        date hire_date
        date termination_date
        numeric salary "14,2 · annual"
        timestamp deleted_at
    }
    customers {
        bigint id PK
        varchar customer_number UK "CUS-00001 (sequence)"
        varchar type "individual | company"
        varchar name
        varchar company_name "required if company"
        varchar tax_number
        varchar email
        varchar phone
        varchar city
        char country "ISO alpha-2"
        varchar status "active | inactive | lead"
        timestamp deleted_at
    }
    financial_categories {
        bigint id PK
        varchar name "UK with type"
        varchar type "income | expense"
        char color "#RRGGBB"
        boolean is_active
    }
    transactions {
        bigint id PK
        varchar reference UK "TRX-2026-000001 (sequence)"
        varchar type "income | expense"
        bigint category_id FK "(category_id, type) → financial_categories(id, type)"
        bigint customer_id FK "→ customers, SET NULL"
        bigint recorded_by FK "→ users, RESTRICT"
        numeric amount "14,2 · > 0"
        date transaction_date
        varchar payment_method
        varchar payee
        varchar description
        timestamp deleted_at
    }
    product_categories {
        bigint id PK
        varchar name UK
    }
    products {
        bigint id PK
        varchar sku "UK among non-deleted · upper-case"
        varchar name
        bigint category_id FK "→ product_categories, RESTRICT"
        varchar unit
        numeric cost_price "14,4 · weighted average"
        numeric selling_price "14,2"
        integer quantity_on_hand ">= 0 · = Σ ledger"
        integer reorder_level ">= 0"
        boolean is_active
        timestamp deleted_at
    }
    stock_movements {
        bigint id PK
        bigint product_id FK "→ products, RESTRICT"
        bigint user_id FK "→ users, RESTRICT"
        varchar type
        integer quantity_change "≠ 0 · sign by type"
        integer balance_after ">= 0"
        numeric unit_cost "14,4"
        varchar reference "sale TRX ref / PO number"
        timestamp created_at "append-only"
    }
    settings {
        varchar key PK
        jsonb value
    }
```

Package tables not shown: `roles`, `permissions`, `model_has_roles`, `model_has_permissions` and `role_has_permissions` (spatie/laravel-permission); `activity_log` (spatie/laravel-activitylog); `personal_access_tokens` (Sanctum); and Laravel's `sessions`, `password_reset_tokens`, `cache`, `jobs` and `failed_jobs`.

## 2. Design decisions

| Decision | Why |
|----------|-----|
| **Money is stored as `numeric(14,2)`** and costs as `numeric(14,4)` | Exact decimal arithmetic. Weighted average cost needs sub-cent precision, so it doesn't drift over hundreds of purchases |
| **Stock is an append-only ledger** (`stock_movements`). `products.quantity_on_hand` is a cached balance | Gives a full audit trail and point-in-time balances. The balance is only written by `StockService`, under a row lock and in the same transaction as the movement |
| **A composite FK `(category_id, type)`** on transactions | The database itself guarantees an income transaction can't use an expense category. `ON UPDATE NO ACTION` also stops anyone changing the type of a category that's in use |
| **Reference numbers come from PostgreSQL sequences** (`OWNED BY` their column) | No duplicates under concurrent inserts, unlike `MAX()+1`. Sequences are dropped along with their table, so `migrate:fresh` is deterministic |
| **Soft deletes** on employees, customers, transactions and products | History and reports stay intact. Partial unique indexes (`WHERE deleted_at IS NULL`) let an email or SKU be reused after deletion |
| **`RESTRICT` by default, `SET NULL` only for optional links** | Deleting a user who recorded transactions, a department with staff, or a product with stock history fails loudly instead of silently orphaning rows |
| **Enums are `varchar` + `CHECK`** rather than native PostgreSQL `ENUM` | Adding a value later is a simple migration (native enums can't drop values). A test inserts every PHP enum case, so PHP and the database can't drift apart |
| **Lower-case emails are enforced by `CHECK`**, and models normalise on write | Case-insensitive uniqueness without needing the `citext` extension |

## 3. Constraints

| Table | Constraint | Rule |
|-------|-----------|------|
| users | `users_email_lowercase` | `email = lower(email)` |
| employees | `employees_status_check` / `employees_employment_type_check` / `employees_gender_check` | Allowed values |
| employees | `employees_termination_check` | `(status = 'terminated') = (termination_date IS NOT NULL)` |
| employees | `employees_termination_after_hire_check` | `termination_date >= hire_date` |
| employees | `employees_dob_before_hire_check` | `date_of_birth < hire_date` |
| employees | `employees_salary_check` | `salary >= 0` |
| customers | `customers_company_name_check` | Company customers need `company_name` |
| customers | `customers_country_check` | `^[A-Z]{2}$` |
| financial_categories | `financial_categories_color_check` | `^#[0-9A-Fa-f]{6}$` |
| transactions | `transactions_amount_check` | `amount > 0` |
| transactions | `transactions_category_id_type_foreign` | Category type = transaction type |
| products | `products_quantity_on_hand_check` | `>= 0` (stock can never go negative) |
| products | `products_sku_format_check` | Upper-case letters, digits and hyphens |
| stock_movements | `stock_movements_direction_check` | opening/purchase/return > 0 · sale/damage < 0 · adjustment either way |
| stock_movements | `stock_movements_purchase_cost_check` | opening/purchase need a `unit_cost` |
| stock_movements | `stock_movements_balance_check` | `balance_after >= 0` |

## 4. Indexes

Beyond primary keys, foreign keys and unique constraints:

| Index | Serves |
|-------|--------|
| `transactions (type, transaction_date) WHERE deleted_at IS NULL` | Dashboard KPIs, monthly charts, financial reports |
| `transactions (customer_id, transaction_date) WHERE customer_id IS NOT NULL` | Customer transaction history and lifetime value |
| `employees (status, department_id)`, `employees (hire_date)` | Employee list filters, headcount reports |
| `products (quantity_on_hand) WHERE quantity_on_hand <= reorder_level AND deleted_at IS NULL` | Low-stock alert badge (a tiny partial index) |
| `stock_movements (product_id, created_at)`, `(type, created_at)` | Per-product history, movement reports |
| GIN trigram on employee full name and email, customer name/company/email, product name, transaction description | `ILIKE '%term%'` search without full scans (`pg_trgm`) |

## 5. Demo data

Generated by `php artisan migrate:fresh --seed`. It is deterministic (fixed random seed) and takes about 60 seconds.

The demo company is **Northbridge Supplies Co.**, a fictional distributor of office and IT equipment that also sells installation, support-contract and consulting services. The seeder replays 12 months of trading **day by day through the real `StockService`**, so every stock and finance rule holds in the demo data:

| Data | Volume | Notes |
|------|--------|-------|
| Departments | 7 | Each has a manager |
| Employees | 52 | 42 active, 3 on probation, 2 on leave, 1 suspended, 4 terminated (with termination dates) |
| Customers | 120 | 88 companies, 32 individuals; 92 active, 14 inactive, 14 leads; mostly in the US Pacific Northwest, plus some in CA and GB |
| Financial categories | 20 | 6 income, 14 expense |
| Transactions | ~3,750 | Sales orders, installation/consulting jobs, 34 monthly support contracts, payroll per department, rent, utilities, software, marketing, travel, quarterly taxes, refunds |
| Products | 58 in 8 categories | 1 discontinued; 8 low-stock items (7 from simulated supplier backorders, 1 from normal demand) |
| Stock movements | ~5,500 | Opening balances, ~4,600 sales, ~770 purchases (weighted average cost), returns, damage, monthly cycle-count adjustments |
| Activity log | ~50 entries | A recent audit trail so the admin screen isn't empty on first run |

Cross-module consistency:
- A sale's stock movements carry the income transaction's reference (`TRX-…`).
- Purchases share a `PO-…` number with their expense transaction.
- Payroll is computed from each department's actual salaries, including hire and termination dates.
- Shipping costs are 2.5% of each month's product revenue.

The demo company averages about a 13% net margin, with seasonal swings and one loss month.

### Demo accounts

Password for every account: **`Password123!`**

| Email | Role | Linked employee |
|-------|------|-----------------|
| superadmin@meridian.test | Super Admin | IT Services Manager |
| admin@meridian.test | Administrator | Chief Operating Officer |
| finance@meridian.test | Finance Manager | Finance Manager |
| hr@meridian.test | HR Manager | HR Manager |
| sales@meridian.test | Sales Manager | Sales Director |
| inventory@meridian.test | Inventory Manager | Operations Manager |
| viewer@meridian.test | Viewer (read-only) | — |
| former.employee@meridian.test | Sales Manager, **deactivated** | — (demonstrates blocked login) |

### Production installation (no demo data)

```bash
php artisan migrate --force
ADMIN_EMAIL=you@company.com ADMIN_PASSWORD='a-strong-password' php artisan db:seed --class=CoreSeeder --force
```

## 6. Integrity checks

These are useful after imports or manual database work. All three return `0` on the seeded data.

```sql
-- On-hand quantity must equal the ledger total
SELECT count(*) FROM products p
WHERE p.quantity_on_hand <> (SELECT coalesce(sum(quantity_change), 0) FROM stock_movements WHERE product_id = p.id);

-- Every movement's balance = previous balance + change (in time order)
SELECT count(*) FROM (
  SELECT balance_after, quantity_change,
         lag(balance_after) OVER (PARTITION BY product_id ORDER BY created_at, id) AS prev
  FROM stock_movements) x
WHERE prev IS NOT NULL AND balance_after <> prev + quantity_change;

-- No transaction uses a category of the other type
SELECT count(*) FROM transactions t JOIN financial_categories c ON c.id = t.category_id WHERE c.type <> t.type;
```
