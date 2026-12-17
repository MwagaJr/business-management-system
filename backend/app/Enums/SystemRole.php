<?php

namespace App\Enums;

use App\Enums\Permission as P;

/**
 * Built-in roles. They are seeded, cannot be deleted, and their default
 * permission sets are defined here (see docs/02-architecture.md §3.5).
 * Administrators may still create additional custom roles at runtime.
 */
enum SystemRole: string
{
    case SuperAdmin = 'Super Admin';
    case Administrator = 'Administrator';
    case FinanceManager = 'Finance Manager';
    case HrManager = 'HR Manager';
    case SalesManager = 'Sales Manager';
    case InventoryManager = 'Inventory Manager';
    case Viewer = 'Viewer';

    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $r) => $r->value, self::cases());
    }

    /**
     * Default permissions for the role. Super Admin bypasses checks via Gate::before,
     * but is also given every permission so the UI matrix reads correctly.
     *
     * @return list<P>
     */
    public function permissions(): array
    {
        return match ($this) {
            self::SuperAdmin, self::Administrator => P::cases(),

            self::FinanceManager => [
                P::DashboardView,
                P::CustomersView,
                P::TransactionsView, P::TransactionsCreate, P::TransactionsUpdate, P::TransactionsDelete,
                P::FinanceCategoriesManage,
                P::ReportsView, P::ReportsExport,
            ],

            self::HrManager => [
                P::DashboardView,
                P::EmployeesView, P::EmployeesCreate, P::EmployeesUpdate, P::EmployeesDelete,
                P::DepartmentsView, P::DepartmentsManage,
                P::ReportsView, P::ReportsExport,
            ],

            self::SalesManager => [
                P::DashboardView,
                P::CustomersView, P::CustomersCreate, P::CustomersUpdate, P::CustomersDelete,
                P::TransactionsView,
                P::ProductsView,
                P::ReportsView, P::ReportsExport,
            ],

            self::InventoryManager => [
                P::DashboardView,
                P::ProductsView, P::ProductsCreate, P::ProductsUpdate, P::ProductsDelete,
                P::StockAdjust,
                P::ReportsView, P::ReportsExport,
            ],

            // Read-only auditor: every *.view permission except user administration.
            self::Viewer => array_values(array_filter(P::viewOnly(), fn (P $p) => $p !== P::UsersView)),
        };
    }
}
