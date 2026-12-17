<?php

use App\Http\Controllers\Api\V1\ActivityLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\EmployeeController;
use App\Http\Controllers\Api\V1\FinancialCategoryController;
use App\Http\Controllers\Api\V1\MetaController;
use App\Http\Controllers\Api\V1\ProductCategoryController;
use App\Http\Controllers\Api\V1\ProductController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\SettingsController;
use App\Http\Controllers\Api\V1\StockMovementController;
use App\Http\Controllers\Api\V1\TransactionController;
use App\Http\Controllers\Api\V1\UserController;
use App\Reports\ReportService;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API v1 — every route except auth/* and settings/public requires
| authentication and an active account; each module route declares the
| permission it needs (see docs/02-architecture.md §3.5).
|--------------------------------------------------------------------------
*/

Route::get('health', [MetaController::class, 'health'])->name('health');

Route::prefix('v1')->name('api.')->group(function () {

    // ---- Public ------------------------------------------------------------
    Route::prefix('auth')->name('auth.')->group(function () {
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:login')->name('login');
        Route::post('register', [AuthController::class, 'register'])->middleware('throttle:login')->name('register');
        Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:password-reset')->name('forgot-password');
        Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset')->name('reset-password');
    });

    Route::get('settings/public', [SettingsController::class, 'public'])->name('settings.public');

    // ---- Authenticated -----------------------------------------------------
    Route::middleware(['auth:sanctum', 'active', 'throttle:api'])->group(function () {

        Route::prefix('auth')->name('auth.')->group(function () {
            Route::post('logout', [AuthController::class, 'logout'])->name('logout');
            Route::get('me', [AuthController::class, 'me'])->name('me');
            Route::put('me', [AuthController::class, 'updateProfile'])->name('me.update');
            Route::put('me/password', [AuthController::class, 'changePassword'])->name('me.password');
        });

        Route::get('meta/options', [MetaController::class, 'options'])->name('meta.options');

        // Dashboard
        Route::middleware('permission:dashboard.view')->group(function () {
            Route::get('dashboard/summary', [DashboardController::class, 'summary'])->name('dashboard.summary');
            Route::get('dashboard/charts', [DashboardController::class, 'charts'])->name('dashboard.charts');
        });

        // Departments
        Route::get('departments', [DepartmentController::class, 'index'])->middleware('permission:departments.view')->name('departments.index');
        Route::get('departments/{department}', [DepartmentController::class, 'show'])->middleware('permission:departments.view')->name('departments.show');
        Route::post('departments', [DepartmentController::class, 'store'])->middleware('permission:departments.manage')->name('departments.store');
        Route::put('departments/{department}', [DepartmentController::class, 'update'])->middleware('permission:departments.manage')->name('departments.update');
        Route::delete('departments/{department}', [DepartmentController::class, 'destroy'])->middleware('permission:departments.manage')->name('departments.destroy');

        // Employees
        Route::get('employees', [EmployeeController::class, 'index'])->middleware('permission:employees.view')->name('employees.index');
        Route::get('employees/{employee}', [EmployeeController::class, 'show'])->middleware('permission:employees.view')->name('employees.show');
        Route::post('employees', [EmployeeController::class, 'store'])->middleware('permission:employees.create')->name('employees.store');
        Route::put('employees/{employee}', [EmployeeController::class, 'update'])->middleware('permission:employees.update')->name('employees.update');
        Route::delete('employees/{employee}', [EmployeeController::class, 'destroy'])->middleware('permission:employees.delete')->name('employees.destroy');

        // Customers
        Route::get('customers', [CustomerController::class, 'index'])->middleware('permission:customers.view')->name('customers.index');
        Route::get('customers/{customer}', [CustomerController::class, 'show'])->middleware('permission:customers.view')->name('customers.show');
        Route::get('customers/{customer}/transactions', [CustomerController::class, 'transactions'])
            ->middleware(['permission:customers.view', 'permission:transactions.view'])->name('customers.transactions');
        Route::post('customers', [CustomerController::class, 'store'])->middleware('permission:customers.create')->name('customers.store');
        Route::put('customers/{customer}', [CustomerController::class, 'update'])->middleware('permission:customers.update')->name('customers.update');
        Route::delete('customers/{customer}', [CustomerController::class, 'destroy'])->middleware('permission:customers.delete')->name('customers.destroy');

        // Finance: categories
        Route::get('financial-categories', [FinancialCategoryController::class, 'index'])->middleware('permission:transactions.view')->name('financial-categories.index');
        Route::get('financial-categories/{financial_category}', [FinancialCategoryController::class, 'show'])->middleware('permission:transactions.view')->name('financial-categories.show');
        Route::post('financial-categories', [FinancialCategoryController::class, 'store'])->middleware('permission:finance.categories.manage')->name('financial-categories.store');
        Route::put('financial-categories/{financial_category}', [FinancialCategoryController::class, 'update'])->middleware('permission:finance.categories.manage')->name('financial-categories.update');
        Route::delete('financial-categories/{financial_category}', [FinancialCategoryController::class, 'destroy'])->middleware('permission:finance.categories.manage')->name('financial-categories.destroy');

        // Finance: transactions
        Route::get('transactions/summary', [TransactionController::class, 'summary'])->middleware('permission:transactions.view')->name('transactions.summary');
        Route::get('transactions', [TransactionController::class, 'index'])->middleware('permission:transactions.view')->name('transactions.index');
        Route::get('transactions/{transaction}', [TransactionController::class, 'show'])->middleware('permission:transactions.view')->name('transactions.show');
        Route::post('transactions', [TransactionController::class, 'store'])->middleware('permission:transactions.create')->name('transactions.store');
        Route::put('transactions/{transaction}', [TransactionController::class, 'update'])->middleware('permission:transactions.update')->name('transactions.update');
        Route::delete('transactions/{transaction}', [TransactionController::class, 'destroy'])->middleware('permission:transactions.delete')->name('transactions.destroy');

        // Inventory: product categories
        Route::get('product-categories', [ProductCategoryController::class, 'index'])->middleware('permission:products.view')->name('product-categories.index');
        Route::get('product-categories/{product_category}', [ProductCategoryController::class, 'show'])->middleware('permission:products.view')->name('product-categories.show');
        Route::post('product-categories', [ProductCategoryController::class, 'store'])->middleware('permission:products.update')->name('product-categories.store');
        Route::put('product-categories/{product_category}', [ProductCategoryController::class, 'update'])->middleware('permission:products.update')->name('product-categories.update');
        Route::delete('product-categories/{product_category}', [ProductCategoryController::class, 'destroy'])->middleware('permission:products.delete')->name('product-categories.destroy');

        // Inventory: products & stock
        Route::get('products/low-stock', [ProductController::class, 'lowStock'])->middleware('permission:products.view')->name('products.low-stock');
        Route::get('products/valuation', [ProductController::class, 'valuation'])->middleware('permission:products.view')->name('products.valuation');
        Route::get('products', [ProductController::class, 'index'])->middleware('permission:products.view')->name('products.index');
        Route::get('products/{product}', [ProductController::class, 'show'])->middleware('permission:products.view')->name('products.show');
        Route::post('products', [ProductController::class, 'store'])->middleware('permission:products.create')->name('products.store');
        Route::put('products/{product}', [ProductController::class, 'update'])->middleware('permission:products.update')->name('products.update');
        Route::delete('products/{product}', [ProductController::class, 'destroy'])->middleware('permission:products.delete')->name('products.destroy');
        Route::get('products/{product}/movements', [StockMovementController::class, 'forProduct'])->middleware('permission:products.view')->name('products.movements.index');
        Route::post('products/{product}/movements', [StockMovementController::class, 'store'])->middleware('permission:stock.adjust')->name('products.movements.store');
        Route::get('stock-movements', [StockMovementController::class, 'index'])->middleware('permission:products.view')->name('stock-movements.index');

        // Reports (module permission and reports.export for files are checked in the controller)
        Route::get('reports/{type}', [ReportController::class, 'show'])
            ->whereIn('type', ReportService::TYPES)
            ->middleware('permission:reports.view')->name('reports.show');

        // Administration
        Route::get('users', [UserController::class, 'index'])->middleware('permission:users.view')->name('users.index');
        Route::get('users/{user}', [UserController::class, 'show'])->middleware('permission:users.view')->name('users.show');
        Route::post('users', [UserController::class, 'store'])->middleware('permission:users.create')->name('users.store');
        Route::put('users/{user}', [UserController::class, 'update'])->middleware('permission:users.update')->name('users.update');
        Route::patch('users/{user}/status', [UserController::class, 'status'])->middleware('permission:users.update')->name('users.status');
        Route::delete('users/{user}', [UserController::class, 'destroy'])->middleware('permission:users.delete')->name('users.destroy');

        Route::middleware('permission:roles.manage')->group(function () {
            Route::get('permissions', [RoleController::class, 'permissions'])->name('permissions.index');
            Route::apiResource('roles', RoleController::class);
        });

        Route::middleware('permission:activity-logs.view')->group(function () {
            Route::get('activity-logs/modules', [ActivityLogController::class, 'modules'])->name('activity-logs.modules');
            Route::get('activity-logs', [ActivityLogController::class, 'index'])->name('activity-logs.index');
        });

        Route::middleware('permission:settings.manage')->group(function () {
            Route::get('settings', [SettingsController::class, 'show'])->name('settings.show');
            Route::put('settings', [SettingsController::class, 'update'])->name('settings.update');
        });
    });
});
