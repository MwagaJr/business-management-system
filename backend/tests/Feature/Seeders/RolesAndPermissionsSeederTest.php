<?php

use App\Enums\Permission;
use App\Enums\SystemRole;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Spatie\Permission\Models\Role;

beforeEach(fn () => $this->seed(RolesAndPermissionsSeeder::class));

it('creates every permission and system role', function () {
    expect(Spatie\Permission\Models\Permission::count())->toBe(count(Permission::cases()))
        ->and(Role::pluck('name')->sort()->values()->all())->toBe(collect(SystemRole::values())->sort()->values()->all());
});

it('grants roles the permissions from the architecture matrix', function (SystemRole $role, array $allowed, array $denied) {
    $user = User::factory()->withRole($role)->create();

    foreach ($allowed as $permission) {
        expect($user->hasPermissionTo($permission->value))->toBeTrue("{$role->value} should have {$permission->value}");
    }
    foreach ($denied as $permission) {
        expect($user->hasPermissionTo($permission->value))->toBeFalse("{$role->value} should not have {$permission->value}");
    }
})->with([
    'finance' => [SystemRole::FinanceManager,
        [Permission::TransactionsCreate, Permission::FinanceCategoriesManage, Permission::CustomersView, Permission::ReportsExport],
        [Permission::EmployeesView, Permission::CustomersCreate, Permission::UsersView, Permission::StockAdjust]],
    'hr' => [SystemRole::HrManager,
        [Permission::EmployeesDelete, Permission::DepartmentsManage],
        [Permission::TransactionsView, Permission::CustomersView, Permission::SettingsManage]],
    'sales' => [SystemRole::SalesManager,
        [Permission::CustomersDelete, Permission::TransactionsView, Permission::ProductsView],
        [Permission::TransactionsCreate, Permission::EmployeesView, Permission::StockAdjust]],
    'inventory' => [SystemRole::InventoryManager,
        [Permission::ProductsCreate, Permission::StockAdjust],
        [Permission::TransactionsView, Permission::CustomersView, Permission::UsersView]],
    'viewer' => [SystemRole::Viewer,
        [Permission::EmployeesView, Permission::TransactionsView, Permission::ActivityLogsView, Permission::ReportsView],
        [Permission::EmployeesCreate, Permission::ReportsExport, Permission::UsersView, Permission::SettingsManage]],
    'administrator' => [SystemRole::Administrator, Permission::cases(), []],
]);

it('is idempotent and preserves customised role permissions', function () {
    Role::findByName(SystemRole::Viewer->value)->revokePermissionTo(Permission::ActivityLogsView->value);

    $this->seed(RolesAndPermissionsSeeder::class);

    expect(Role::count())->toBe(count(SystemRole::cases()))
        ->and(Role::findByName(SystemRole::Viewer->value)->hasPermissionTo(Permission::ActivityLogsView->value))->toBeFalse()
        ->and(Role::findByName(SystemRole::Administrator->value)->permissions)->toHaveCount(count(Permission::cases()));
});
