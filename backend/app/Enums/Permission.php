<?php

namespace App\Enums;

/**
 * The complete permission catalog. Seeded by RolesAndPermissionsSeeder and
 * referenced by route middleware, e.g. ->middleware('permission:employees.view').
 *
 * Naming: <module>.<action>
 */
enum Permission: string
{
    case DashboardView = 'dashboard.view';

    case EmployeesView = 'employees.view';
    case EmployeesCreate = 'employees.create';
    case EmployeesUpdate = 'employees.update';
    case EmployeesDelete = 'employees.delete';
    case DepartmentsView = 'departments.view';
    case DepartmentsManage = 'departments.manage';

    case CustomersView = 'customers.view';
    case CustomersCreate = 'customers.create';
    case CustomersUpdate = 'customers.update';
    case CustomersDelete = 'customers.delete';

    case TransactionsView = 'transactions.view';
    case TransactionsCreate = 'transactions.create';
    case TransactionsUpdate = 'transactions.update';
    case TransactionsDelete = 'transactions.delete';
    case FinanceCategoriesManage = 'finance.categories.manage';

    case ProductsView = 'products.view';
    case ProductsCreate = 'products.create';
    case ProductsUpdate = 'products.update';
    case ProductsDelete = 'products.delete';
    case StockAdjust = 'stock.adjust';

    case ReportsView = 'reports.view';
    case ReportsExport = 'reports.export';

    case UsersView = 'users.view';
    case UsersCreate = 'users.create';
    case UsersUpdate = 'users.update';
    case UsersDelete = 'users.delete';
    case RolesManage = 'roles.manage';
    case ActivityLogsView = 'activity-logs.view';
    case SettingsManage = 'settings.manage';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $p) => $p->value, self::cases());
    }

    /** Module name used to group permissions in the role-matrix UI. */
    public function module(): string
    {
        return match ($this) {
            self::DashboardView => 'Dashboard',
            self::EmployeesView, self::EmployeesCreate, self::EmployeesUpdate, self::EmployeesDelete,
            self::DepartmentsView, self::DepartmentsManage => 'Employees',
            self::CustomersView, self::CustomersCreate, self::CustomersUpdate, self::CustomersDelete => 'Customers',
            self::TransactionsView, self::TransactionsCreate, self::TransactionsUpdate, self::TransactionsDelete,
            self::FinanceCategoriesManage => 'Finance',
            self::ProductsView, self::ProductsCreate, self::ProductsUpdate, self::ProductsDelete,
            self::StockAdjust => 'Inventory',
            self::ReportsView, self::ReportsExport => 'Reports',
            default => 'Administration',
        };
    }

    /** @return list<self> */
    public static function viewOnly(): array
    {
        return array_values(array_filter(
            self::cases(),
            fn (self $p) => str_ends_with($p->value, '.view'),
        ));
    }
}
