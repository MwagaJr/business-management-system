export interface NavItem {
  label: string;
  icon: string;
  link: string;
  /** Visible when the user holds this permission. */
  permission?: string;
  /** Match the link exactly (for "/") rather than as a prefix. */
  exact?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Sidebar structure. Items the user cannot access are hidden; empty groups disappear. */
export const NAVIGATION: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ label: 'Dashboard', icon: 'space_dashboard', link: '/', exact: true, permission: 'dashboard.view' }],
  },
  {
    label: 'People',
    items: [
      { label: 'Employees', icon: 'badge', link: '/employees', permission: 'employees.view' },
      { label: 'Departments', icon: 'account_tree', link: '/departments', permission: 'departments.view' },
    ],
  },
  {
    label: 'Sales',
    items: [{ label: 'Customers', icon: 'storefront', link: '/customers', permission: 'customers.view' }],
  },
  {
    label: 'Finance',
    items: [
      { label: 'Overview', icon: 'monitoring', link: '/finance/overview', permission: 'transactions.view' },
      { label: 'Transactions', icon: 'receipt_long', link: '/finance/transactions', permission: 'transactions.view' },
      { label: 'Categories', icon: 'sell', link: '/finance/categories', permission: 'transactions.view' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { label: 'Products', icon: 'inventory_2', link: '/inventory/products', permission: 'products.view' },
      { label: 'Stock movements', icon: 'swap_vert', link: '/inventory/movements', permission: 'products.view' },
      { label: 'Valuation', icon: 'pie_chart', link: '/inventory/valuation', permission: 'products.view' },
      { label: 'Categories', icon: 'category', link: '/inventory/categories', permission: 'products.view' },
    ],
  },
  {
    label: 'Insights',
    items: [{ label: 'Reports', icon: 'summarize', link: '/reports', permission: 'reports.view' }],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users', icon: 'group', link: '/admin/users', permission: 'users.view' },
      { label: 'Roles & permissions', icon: 'admin_panel_settings', link: '/admin/roles', permission: 'roles.manage' },
      { label: 'Activity log', icon: 'history', link: '/admin/activity', permission: 'activity-logs.view' },
      { label: 'Settings', icon: 'settings', link: '/admin/settings', permission: 'settings.manage' },
    ],
  },
];
