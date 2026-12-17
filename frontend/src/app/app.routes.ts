import { Routes } from '@angular/router';
import { authGuard, guestAreaMatch, guestGuard, permissionGuard } from '@core/auth/guards';

/** Lazy route with a page title and the permission it needs (checked by permissionGuard). */
const page = (title: string, permission: string | undefined, load: () => Promise<unknown>) => ({
  title,
  loadComponent: load as never,
  ...(permission ? { canMatch: [permissionGuard], data: { permission } } : {}),
});

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/auth/auth-layout').then((m) => m.AuthLayout),
    canMatch: [guestAreaMatch],
    canActivate: [guestGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'login' },
      { path: 'login', title: 'Sign in', loadComponent: () => import('./features/auth/login').then((m) => m.Login) },
      { path: 'register', title: 'Create account', loadComponent: () => import('./features/auth/register').then((m) => m.Register) },
      {
        path: 'forgot-password',
        title: 'Reset password',
        loadComponent: () => import('./features/auth/forgot-password').then((m) => m.ForgotPassword),
      },
      {
        path: 'reset-password',
        title: 'Choose a new password',
        loadComponent: () => import('./features/auth/reset-password').then((m) => m.ResetPassword),
      },
    ],
  },
  {
    path: '',
    loadComponent: () => import('@core/layout/shell').then((m) => m.Shell),
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', ...page('Dashboard', undefined, () => import('./features/dashboard/dashboard').then((m) => m.Dashboard)) },

      { path: 'employees', ...page('Employees', 'employees.view', () => import('./features/employees/employee-list').then((m) => m.EmployeeList)) },
      { path: 'employees/new', ...page('New employee', 'employees.create', () => import('./features/employees/employee-form').then((m) => m.EmployeeForm)) },
      { path: 'employees/:id', ...page('Employee', 'employees.view', () => import('./features/employees/employee-detail').then((m) => m.EmployeeDetail)) },
      { path: 'employees/:id/edit', ...page('Edit employee', 'employees.update', () => import('./features/employees/employee-form').then((m) => m.EmployeeForm)) },
      { path: 'departments', ...page('Departments', 'departments.view', () => import('./features/employees/department-list').then((m) => m.DepartmentList)) },

      { path: 'customers', ...page('Customers', 'customers.view', () => import('./features/customers/customer-list').then((m) => m.CustomerList)) },
      { path: 'customers/:id', ...page('Customer', 'customers.view', () => import('./features/customers/customer-detail').then((m) => m.CustomerDetail)) },

      { path: 'finance', pathMatch: 'full', redirectTo: 'finance/overview' },
      { path: 'finance/overview', ...page('Financial overview', 'transactions.view', () => import('./features/finance/finance-overview').then((m) => m.FinanceOverview)) },
      { path: 'finance/transactions', ...page('Transactions', 'transactions.view', () => import('./features/finance/transaction-list').then((m) => m.TransactionList)) },
      { path: 'finance/categories', ...page('Financial categories', 'transactions.view', () => import('./features/finance/category-list').then((m) => m.CategoryList)) },

      { path: 'inventory', pathMatch: 'full', redirectTo: 'inventory/products' },
      { path: 'inventory/products', ...page('Products', 'products.view', () => import('./features/inventory/product-list').then((m) => m.ProductList)) },
      { path: 'inventory/products/:id', ...page('Product', 'products.view', () => import('./features/inventory/product-detail').then((m) => m.ProductDetail)) },
      { path: 'inventory/movements', ...page('Stock movements', 'products.view', () => import('./features/inventory/movement-list').then((m) => m.MovementList)) },
      { path: 'inventory/valuation', ...page('Inventory valuation', 'products.view', () => import('./features/inventory/valuation').then((m) => m.Valuation)) },
      { path: 'inventory/categories', ...page('Product categories', 'products.view', () => import('./features/inventory/product-category-list').then((m) => m.ProductCategoryList)) },

      { path: 'reports', ...page('Reports', 'reports.view', () => import('./features/reports/reports').then((m) => m.Reports)) },

      { path: 'admin', pathMatch: 'full', redirectTo: 'admin/users' },
      { path: 'admin/users', ...page('Users', 'users.view', () => import('./features/admin/user-list').then((m) => m.UserList)) },
      { path: 'admin/roles', ...page('Roles & permissions', 'roles.manage', () => import('./features/admin/role-list').then((m) => m.RoleList)) },
      { path: 'admin/roles/new', ...page('New role', 'roles.manage', () => import('./features/admin/role-editor').then((m) => m.RoleEditor)) },
      { path: 'admin/roles/:id', ...page('Edit role', 'roles.manage', () => import('./features/admin/role-editor').then((m) => m.RoleEditor)) },
      { path: 'admin/activity', ...page('Activity log', 'activity-logs.view', () => import('./features/admin/activity-log').then((m) => m.ActivityLog)) },
      { path: 'admin/settings', ...page('Settings', 'settings.manage', () => import('./features/admin/settings').then((m) => m.SettingsPage)) },

      { path: 'profile', ...page('My profile', undefined, () => import('./features/account/profile').then((m) => m.Profile)) },
      { path: 'forbidden', ...page('Access denied', undefined, () => import('./features/errors/error-pages').then((m) => m.Forbidden)) },
      { path: '**', ...page('Page not found', undefined, () => import('./features/errors/error-pages').then((m) => m.NotFound)) },
    ],
  },
];
