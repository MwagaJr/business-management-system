// Types for the Meridian BMS REST API (/api/v1). Money and decimals arrive as strings
// (exact values from PostgreSQL numeric columns); dates as ISO strings.

export type Money = string;
export type Percent = string | null;

export interface PageMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  to: number | null;
  total: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface DataList<T> {
  data: T[];
}

/** Every API error uses this envelope. */
export interface ApiError {
  message: string;
  code: string;
  errors?: Record<string, string[]>;
}

export interface Option<T extends string = string> {
  value: T;
  label: string;
}

export interface MetaOptions {
  employment_statuses: Option<EmploymentStatus>[];
  employment_types: Option<EmploymentType>[];
  genders: Option[];
  customer_types: Option<CustomerType>[];
  customer_statuses: Option<CustomerStatus>[];
  transaction_types: Option<TransactionType>[];
  payment_methods: Option[];
  stock_movement_types: Option<StockMovementType>[];
  manual_stock_movement_types: Option<StockMovementType>[];
  report_types: ReportType[];
  periods: PeriodPreset[];
}

// ----- Auth & administration -----------------------------------------------------------------

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  email_verified_at: string | null;
  last_login_at: string | null;
  roles: string[];
  permissions?: string[];
  employee: { id: number; employee_number: string; job_title: string; department_id: number } | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: number;
  name: string;
  is_system: boolean;
  is_locked: boolean;
  permissions: string[];
  users_count: number;
  created_at: string;
  updated_at: string;
}

export interface PermissionGroup {
  module: string;
  permissions: { name: string; label: string }[];
}

export interface Activity {
  id: number;
  module: string;
  event: string | null;
  description: string;
  subject_type: string | null;
  subject_id: number | null;
  causer: { id: number; name: string } | null;
  changes: { old: Record<string, unknown> | null; new: Record<string, unknown> | null };
  context: Record<string, unknown> | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface Settings {
  company_name: string;
  company_email: string | null;
  company_phone: string | null;
  company_address: string | null;
  company_logo_url: string | null;
  currency: string;
  date_format: string;
  fiscal_year_start_month: number;
  low_stock_threshold: number;
  allow_registration: boolean;
  default_role: string;
}

export type PublicSettings = Pick<
  Settings,
  'company_name' | 'company_logo_url' | 'currency' | 'date_format' | 'allow_registration'
>;

// ----- HR --------------------------------------------------------------------------------------

export type EmploymentStatus = 'active' | 'probation' | 'on_leave' | 'suspended' | 'terminated';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';

export interface Department {
  id: number;
  code: string;
  name: string;
  description: string | null;
  manager_id: number | null;
  manager: { id: number; name: string; job_title: string } | null;
  employees_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Employee {
  id: number;
  employee_number: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  phone: string | null;
  date_of_birth: string | null;
  gender: string | null;
  address: string | null;
  job_title: string;
  employment_type: EmploymentType;
  status: EmploymentStatus;
  hire_date: string;
  termination_date: string | null;
  salary: Money;
  monthly_salary: Money;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  notes: string | null;
  department_id: number;
  department?: { id: number; code: string; name: string };
  user_id: number | null;
  user?: { id: number; email: string; is_active: boolean } | null;
  managed_departments?: { id: number; name: string }[];
  created_at: string;
  updated_at: string;
}

// ----- Customers -------------------------------------------------------------------------------

export type CustomerType = 'individual' | 'company';
export type CustomerStatus = 'active' | 'inactive' | 'lead';

export interface Customer {
  id: number;
  customer_number: string;
  type: CustomerType;
  name: string;
  company_name: string | null;
  display_name: string;
  tax_number: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  region: string | null;
  postal_code: string | null;
  country: string | null;
  status: CustomerStatus;
  notes: string | null;
  stats?: { lifetime_revenue: Money; transactions_count: number; last_transaction_date: string | null };
  created_at: string;
  updated_at: string;
}

// ----- Finance ---------------------------------------------------------------------------------

export type TransactionType = 'income' | 'expense';

export interface FinancialCategory {
  id: number;
  name: string;
  type: TransactionType;
  description: string | null;
  color: string;
  is_active: boolean;
  transactions_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: number;
  reference: string;
  type: TransactionType;
  amount: Money;
  transaction_date: string;
  payment_method: string;
  payee: string | null;
  description: string;
  notes: string | null;
  category_id: number;
  category?: { id: number; name: string; color: string };
  customer_id: number | null;
  customer?: { id: number; customer_number: string; display_name: string } | null;
  recorded_by?: { id: number; name: string };
  created_at: string;
  updated_at: string;
}

export interface PeriodInfo {
  preset: PeriodPreset;
  from: string;
  to: string;
  previous_from: string;
  previous_to: string;
}

export interface Totals {
  income: Money;
  expense: Money;
  net: Money;
  margin: Percent;
  transactions: number;
}

export interface CategoryTotal {
  id: number;
  name: string;
  type: TransactionType;
  color: string;
  total: Money;
  count: number;
  share: string;
}

export interface SeriesPoint {
  period: string;
  income: Money;
  expense: Money;
  net: Money;
}

export interface FinancialSummary {
  period: PeriodInfo;
  totals: Totals;
  previous: Totals;
  change: { income: Percent; expense: Percent; net: Percent };
  by_category: CategoryTotal[];
  series: SeriesPoint[];
}

// ----- Inventory -------------------------------------------------------------------------------

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';
export type StockMovementType = 'opening' | 'purchase' | 'sale' | 'return' | 'adjustment' | 'damage';

export interface ProductCategory {
  id: number;
  name: string;
  description: string | null;
  products_count?: number;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string | null;
  category_id: number;
  category?: { id: number; name: string };
  unit: string;
  cost_price: string;
  selling_price: Money;
  margin: Percent;
  quantity_on_hand: number;
  reorder_level: number;
  stock_value: Money;
  stock_status: StockStatus;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface StockMovement {
  id: number;
  type: StockMovementType;
  quantity_change: number;
  balance_after: number;
  unit_cost: string | null;
  value: Money | null;
  reference: string | null;
  notes: string | null;
  product_id: number;
  product?: { id: number; sku: string; name: string; unit: string };
  user?: { id: number; name: string };
  created_at: string;
}

export interface InventoryTotals {
  products: number;
  units: number;
  value: Money;
  low_stock: number;
  out_of_stock: number;
}

export interface CategoryValuation {
  id: number;
  name: string;
  products: number;
  units: number;
  value: Money;
  share: string;
}

export interface Valuation {
  totals: InventoryTotals;
  by_category: CategoryValuation[];
}

// ----- Dashboard -------------------------------------------------------------------------------

export type PeriodPreset = 'month' | 'quarter' | 'year' | 'last_30_days' | 'last_month' | 'custom';

export interface Kpi {
  value: string;
  previous: string;
  change: Percent;
}

export interface DashboardSummary {
  period: PeriodInfo;
  finance?: {
    revenue: Kpi;
    expenses: Kpi;
    net_profit: Kpi;
    profit_margin: { value: Percent; previous: Percent; change: Percent };
    transactions: number;
  };
  recent_transactions?: Transaction[];
  employees?: { headcount: number; new_hires: number; by_status: Partial<Record<EmploymentStatus, number>> };
  customers?: { active: number; leads: number; new: Kpi };
  inventory?: InventoryTotals;
}

export interface DashboardCharts {
  period: PeriodInfo;
  monthly?: SeriesPoint[];
  expense_by_category?: CategoryTotal[];
  income_by_category?: CategoryTotal[];
  top_customers?: { id: number; customer_number: string; name: string; revenue: Money; transactions: number }[];
  inventory_by_category?: CategoryValuation[];
}

// ----- Reports ---------------------------------------------------------------------------------

export type ReportType = 'financial' | 'employees' | 'customers' | 'inventory';
export type ReportFormat = 'text' | 'money' | 'number' | 'percent' | 'date';

export interface ReportColumn {
  key: string;
  label: string;
  format: ReportFormat;
}

export interface Report {
  key: ReportType;
  title: string;
  subtitle: string;
  meta: { company: string; currency: string; generated_at: string; generated_by: string };
  summary: { label: string; value: string; format: ReportFormat }[];
  sections: {
    title: string;
    columns: ReportColumn[];
    rows: Record<string, string | number | null>[];
    totals?: Record<string, string | number | null> | null;
  }[];
}
