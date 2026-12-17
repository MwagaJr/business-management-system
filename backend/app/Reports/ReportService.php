<?php

namespace App\Reports;

use App\Enums\CustomerStatus;
use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\StockMovementType;
use App\Models\User;
use App\Queries\FinancialSummaryQuery;
use App\Queries\InventoryQuery;
use App\Services\SettingsService;
use App\Support\Period;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Builds the four business reports (REP-01 – REP-04).
 * Aggregation happens in SQL; this class only shapes the results.
 */
class ReportService
{
    public const TYPES = ['financial', 'employees', 'customers', 'inventory'];

    public function __construct(
        private readonly FinancialSummaryQuery $finance,
        private readonly InventoryQuery $inventory,
        private readonly SettingsService $settings,
    ) {}

    public function build(string $type, Period $period, User $user): Report
    {
        return match ($type) {
            'financial' => $this->financial($period, $user),
            'employees' => $this->employees($user),
            'customers' => $this->customers($period, $user),
            'inventory' => $this->inventory($period, $user),
            default => throw new InvalidArgumentException("Unknown report [{$type}]."),
        };
    }

    /** REP-01: income, expenses and net by month, with category breakdowns. */
    public function financial(Period $period, User $user): Report
    {
        [$from, $to] = [$period->from->toDateString(), $period->to->toDateString()];
        $totals = $this->finance->totals($from, $to);

        $monthly = array_map(fn (array $m) => [
            'month' => CarbonImmutable::parse($m['period'])->format('F Y'),
            'income' => $m['income'],
            'expense' => $m['expense'],
            'net' => $m['net'],
            'margin' => FinancialSummaryQuery::margin($m['income'], $m['expense']),
        ], $this->finance->series($from, $to, 'month'));

        $categories = $this->finance->byCategory($from, $to);
        $categorySection = function (string $type, string $title) use ($categories, $totals): ReportSection {
            $rows = array_values(array_map(
                fn (array $c) => ['category' => $c['name'], 'count' => $c['count'], 'total' => $c['total'], 'share' => $c['share']],
                array_filter($categories, fn (array $c) => $c['type'] === $type),
            ));

            return new ReportSection($title,
                ReportSection::columns(['category' => ['Category', 'text'], 'count' => ['Transactions', 'number'], 'total' => ['Total', 'money'], 'share' => ['Share', 'percent']]),
                $rows,
                ['category' => 'Total', 'count' => array_sum(array_column($rows, 'count')), 'total' => $totals[$type], 'share' => $rows ? '100.0' : null],
            );
        };

        return new Report('financial', 'Financial Report', $period->label(), [
            ['label' => 'Total income', 'value' => $totals['income'], 'format' => 'money'],
            ['label' => 'Total expenses', 'value' => $totals['expense'], 'format' => 'money'],
            ['label' => 'Net profit', 'value' => $totals['net'], 'format' => 'money'],
            ['label' => 'Net margin', 'value' => $totals['margin'], 'format' => 'percent'],
            ['label' => 'Transactions', 'value' => $totals['transactions'], 'format' => 'number'],
        ], [
            new ReportSection('Monthly breakdown',
                ReportSection::columns(['month' => ['Month', 'text'], 'income' => ['Income', 'money'], 'expense' => ['Expenses', 'money'], 'net' => ['Net', 'money'], 'margin' => ['Margin', 'percent']]),
                $monthly,
                ['month' => 'Total', 'income' => $totals['income'], 'expense' => $totals['expense'], 'net' => $totals['net'], 'margin' => $totals['margin']],
            ),
            $categorySection('income', 'Income by category'),
            $categorySection('expense', 'Expenses by category'),
        ], $this->meta($user));
    }

    /** REP-02: headcount by department / status / type and payroll, as of today. */
    public function employees(User $user): Report
    {
        $terminated = EmploymentStatus::Terminated->value;

        $departments = DB::select(<<<'SQL'
            SELECT d.name AS department,
                   COUNT(e.id) FILTER (WHERE e.status <> 'terminated') AS headcount,
                   COUNT(e.id) FILTER (WHERE e.status = 'active') AS active,
                   COUNT(e.id) FILTER (WHERE e.status IN ('probation','on_leave','suspended')) AS other,
                   COALESCE(SUM(e.salary) FILTER (WHERE e.status <> 'terminated'), 0)::numeric(16,2) AS annual_payroll,
                   COALESCE(AVG(e.salary) FILTER (WHERE e.status <> 'terminated'), 0)::numeric(16,2) AS average_salary
            FROM departments d
            LEFT JOIN employees e ON e.department_id = d.id AND e.deleted_at IS NULL
            GROUP BY d.id, d.name
            ORDER BY headcount DESC, d.name
        SQL);

        $departmentRows = array_map(fn ($r) => [
            'department' => $r->department,
            'headcount' => (int) $r->headcount,
            'active' => (int) $r->active,
            'other' => (int) $r->other,
            'annual_payroll' => $r->annual_payroll,
            'monthly_payroll' => bcdiv($r->annual_payroll, '12', 2),
            'average_salary' => $r->average_salary,
        ], $departments);

        $headcount = array_sum(array_column($departmentRows, 'headcount'));
        $annualPayroll = array_reduce($departmentRows, fn ($c, $r) => bcadd($c, $r['annual_payroll'], 2), '0');

        $byType = DB::table('employees')->whereNull('deleted_at')->where('status', '!=', $terminated)
            ->selectRaw('employment_type, COUNT(*) AS headcount, SUM(salary)::numeric(16,2) AS annual_payroll')
            ->groupBy('employment_type')->orderByDesc('headcount')->get()
            ->map(fn ($r) => [
                'type' => EmploymentType::from($r->employment_type)->label(),
                'headcount' => (int) $r->headcount,
                'annual_payroll' => $r->annual_payroll,
            ])->all();

        $byStatus = DB::table('employees')->whereNull('deleted_at')
            ->selectRaw('status, COUNT(*) AS headcount')->groupBy('status')->pluck('headcount', 'status');

        $directory = DB::table('employees as e')
            ->join('departments as d', 'd.id', '=', 'e.department_id')
            ->whereNull('e.deleted_at')
            ->orderBy('d.name')->orderBy('e.last_name')->orderBy('e.first_name')
            ->get(['e.employee_number', 'e.first_name', 'e.last_name', 'd.name as department', 'e.job_title', 'e.employment_type', 'e.status', 'e.hire_date', 'e.salary'])
            ->map(fn ($r) => [
                'number' => $r->employee_number,
                'name' => "{$r->last_name}, {$r->first_name}",
                'department' => $r->department,
                'job_title' => $r->job_title,
                'type' => EmploymentType::from($r->employment_type)->label(),
                'status' => EmploymentStatus::from($r->status)->label(),
                'hire_date' => $r->hire_date,
                'salary' => $r->salary,
            ])->all();

        return new Report('employees', 'Employee Report', 'As of '.now()->format('M j, Y'), [
            ['label' => 'Employees', 'value' => $headcount, 'format' => 'number'],
            ['label' => 'Active', 'value' => (int) ($byStatus['active'] ?? 0), 'format' => 'number'],
            ['label' => 'On leave / probation / suspended', 'value' => (int) (($byStatus['on_leave'] ?? 0) + ($byStatus['probation'] ?? 0) + ($byStatus['suspended'] ?? 0)), 'format' => 'number'],
            ['label' => 'Monthly payroll', 'value' => bcdiv($annualPayroll, '12', 2), 'format' => 'money'],
            ['label' => 'Average annual salary', 'value' => $headcount ? bcdiv($annualPayroll, (string) $headcount, 2) : null, 'format' => 'money'],
        ], [
            new ReportSection('Headcount by department',
                ReportSection::columns([
                    'department' => ['Department', 'text'], 'headcount' => ['Headcount', 'number'], 'active' => ['Active', 'number'],
                    'other' => ['Leave/Probation/Suspended', 'number'], 'annual_payroll' => ['Annual payroll', 'money'],
                    'monthly_payroll' => ['Monthly payroll', 'money'], 'average_salary' => ['Average salary', 'money'],
                ]),
                $departmentRows,
                [
                    'department' => 'Total', 'headcount' => $headcount, 'active' => array_sum(array_column($departmentRows, 'active')),
                    'other' => array_sum(array_column($departmentRows, 'other')), 'annual_payroll' => $annualPayroll,
                    'monthly_payroll' => bcdiv($annualPayroll, '12', 2),
                    'average_salary' => $headcount ? bcdiv($annualPayroll, (string) $headcount, 2) : null,
                ],
            ),
            new ReportSection('Headcount by employment type',
                ReportSection::columns(['type' => ['Employment type', 'text'], 'headcount' => ['Headcount', 'number'], 'annual_payroll' => ['Annual payroll', 'money']]),
                $byType,
            ),
            new ReportSection('Employee directory',
                ReportSection::columns([
                    'number' => ['No.', 'text'], 'name' => ['Name', 'text'], 'department' => ['Department', 'text'],
                    'job_title' => ['Job title', 'text'], 'type' => ['Type', 'text'], 'status' => ['Status', 'text'],
                    'hire_date' => ['Hired', 'date'], 'salary' => ['Annual salary', 'money'],
                ]),
                $directory,
            ),
        ], $this->meta($user));
    }

    /** REP-03: customer base, acquisition and top customers by revenue for the period. */
    public function customers(Period $period, User $user): Report
    {
        [$from, $to] = [$period->from->toDateString(), $period->to->toDateString()];

        $top = DB::select(<<<'SQL'
            SELECT c.customer_number,
                   COALESCE(CASE WHEN c.type = 'company' THEN c.company_name END, c.name) AS name,
                   c.type, c.city, c.country,
                   COUNT(t.id) AS transactions,
                   SUM(t.amount)::numeric(16,2) AS revenue,
                   MAX(t.transaction_date) AS last_purchase
            FROM customers c
            JOIN transactions t ON t.customer_id = c.id AND t.type = 'income' AND t.deleted_at IS NULL
                                AND t.transaction_date BETWEEN ? AND ?
            WHERE c.deleted_at IS NULL
            GROUP BY c.id
            ORDER BY revenue DESC
            LIMIT 20
        SQL, [$from, $to]);

        $revenue = (string) DB::scalar(
            "SELECT COALESCE(SUM(amount), 0)::numeric(16,2) FROM transactions WHERE deleted_at IS NULL AND type = 'income' AND customer_id IS NOT NULL AND transaction_date BETWEEN ? AND ?",
            [$from, $to],
        );

        $topRows = array_map(fn ($r, $i) => [
            'rank' => $i + 1,
            'number' => $r->customer_number,
            'name' => $r->name,
            'type' => ucfirst($r->type),
            'location' => trim(($r->city ?? '').', '.($r->country ?? ''), ', '),
            'transactions' => (int) $r->transactions,
            'revenue' => $r->revenue,
            'share' => bccomp($revenue, '0', 2) ? bcdiv(bcmul($r->revenue, '100', 4), $revenue, 1) : null,
            'last_purchase' => $r->last_purchase,
        ], $top, array_keys($top));

        $newByMonth = array_map(fn ($r) => ['month' => CarbonImmutable::parse($r->month)->format('F Y'), 'customers' => (int) $r->customers], DB::select(<<<'SQL'
            SELECT b.month, COUNT(c.id) AS customers
            FROM generate_series(date_trunc('month', ?::date), date_trunc('month', ?::date), interval '1 month') AS b(month)
            LEFT JOIN customers c ON date_trunc('month', c.created_at) = b.month AND c.deleted_at IS NULL
                                 AND c.created_at::date BETWEEN ? AND ?
            GROUP BY b.month ORDER BY b.month
        SQL, [$from, $to, $from, $to]));

        $statusRows = DB::table('customers')->whereNull('deleted_at')
            ->selectRaw("status, COUNT(*) FILTER (WHERE type = 'individual') AS individual, COUNT(*) FILTER (WHERE type = 'company') AS company, COUNT(*) AS total")
            ->groupBy('status')->orderByDesc('total')->get()
            ->map(fn ($r) => ['status' => CustomerStatus::from($r->status)->label(), 'individual' => (int) $r->individual, 'company' => (int) $r->company, 'total' => (int) $r->total])
            ->all();

        $countryRows = array_map(fn ($r) => ['country' => $r->country ?? '—', 'customers' => (int) $r->customers, 'revenue' => $r->revenue], DB::select(<<<'SQL'
            SELECT c.country, COUNT(DISTINCT c.id) AS customers,
                   COALESCE(SUM(t.amount), 0)::numeric(16,2) AS revenue
            FROM customers c
            LEFT JOIN transactions t ON t.customer_id = c.id AND t.type = 'income' AND t.deleted_at IS NULL
                                     AND t.transaction_date BETWEEN ? AND ?
            WHERE c.deleted_at IS NULL
            GROUP BY c.country ORDER BY revenue DESC, customers DESC
        SQL, [$from, $to]));

        $total = array_sum(array_column($statusRows, 'total'));
        $statusCount = fn (CustomerStatus $s) => collect($statusRows)->firstWhere('status', $s->label())['total'] ?? 0;
        $buyers = (int) DB::scalar("SELECT COUNT(DISTINCT customer_id) FROM transactions WHERE deleted_at IS NULL AND type = 'income' AND transaction_date BETWEEN ? AND ?", [$from, $to]);

        return new Report('customers', 'Customer Report', $period->label(), [
            ['label' => 'Customers', 'value' => $total, 'format' => 'number'],
            ['label' => 'Active', 'value' => $statusCount(CustomerStatus::Active), 'format' => 'number'],
            ['label' => 'Leads', 'value' => $statusCount(CustomerStatus::Lead), 'format' => 'number'],
            ['label' => 'New in period', 'value' => array_sum(array_column($newByMonth, 'customers')), 'format' => 'number'],
            ['label' => 'Customers who purchased', 'value' => $buyers, 'format' => 'number'],
            ['label' => 'Customer revenue', 'value' => $revenue, 'format' => 'money'],
        ], [
            new ReportSection('Top 20 customers by revenue',
                ReportSection::columns([
                    'rank' => ['#', 'number'], 'number' => ['Customer no.', 'text'], 'name' => ['Customer', 'text'], 'type' => ['Type', 'text'],
                    'location' => ['Location', 'text'], 'transactions' => ['Transactions', 'number'], 'revenue' => ['Revenue', 'money'],
                    'share' => ['Share', 'percent'], 'last_purchase' => ['Last purchase', 'date'],
                ]),
                $topRows,
            ),
            new ReportSection('New customers by month', ReportSection::columns(['month' => ['Month', 'text'], 'customers' => ['New customers', 'number']]), $newByMonth,
                ['month' => 'Total', 'customers' => array_sum(array_column($newByMonth, 'customers'))]),
            new ReportSection('Customers by status and type',
                ReportSection::columns(['status' => ['Status', 'text'], 'individual' => ['Individuals', 'number'], 'company' => ['Companies', 'number'], 'total' => ['Total', 'number']]),
                $statusRows,
                ['status' => 'Total', 'individual' => array_sum(array_column($statusRows, 'individual')), 'company' => array_sum(array_column($statusRows, 'company')), 'total' => $total],
            ),
            new ReportSection('Customers by country', ReportSection::columns(['country' => ['Country', 'text'], 'customers' => ['Customers', 'number'], 'revenue' => ['Revenue', 'money']]), $countryRows),
        ], $this->meta($user));
    }

    /** REP-04: stock on hand, valuation, low stock and movements for the period. */
    public function inventory(Period $period, User $user): Report
    {
        [$from, $to] = [$period->from->toDateString(), $period->to->toDateString()];
        $totals = $this->inventory->totals();

        $products = DB::table('products as p')
            ->join('product_categories as c', 'c.id', '=', 'p.category_id')
            ->whereNull('p.deleted_at')
            ->orderBy('c.name')->orderBy('p.sku')
            ->get(['p.sku', 'p.name', 'c.name as category', 'p.unit', 'p.quantity_on_hand', 'p.reorder_level', 'p.cost_price', 'p.is_active'])
            ->map(fn ($r) => [
                'sku' => $r->sku,
                'name' => $r->name,
                'category' => $r->category,
                'unit' => $r->unit,
                'on_hand' => (int) $r->quantity_on_hand,
                'reorder_level' => (int) $r->reorder_level,
                'unit_cost' => bcadd($r->cost_price, '0', 2),
                'value' => bcmul((string) $r->quantity_on_hand, $r->cost_price, 2),
                'status' => match (true) {
                    ! $r->is_active => 'Discontinued',
                    (int) $r->quantity_on_hand === 0 => 'Out of stock',
                    $r->quantity_on_hand <= $r->reorder_level => 'Low stock',
                    default => 'In stock',
                },
            ]);

        $lowStock = $products->filter(fn ($p) => in_array($p['status'], ['Low stock', 'Out of stock'], true))
            ->sortBy('on_hand')
            ->map(fn ($p) => [
                'sku' => $p['sku'], 'name' => $p['name'], 'category' => $p['category'], 'on_hand' => $p['on_hand'],
                'reorder_level' => $p['reorder_level'], 'shortfall' => max(0, $p['reorder_level'] - $p['on_hand']),
            ])->values()->all();

        $movements = array_map(fn (array $m) => [
            'type' => StockMovementType::from($m['type'])->label(),
            'movements' => $m['movements'],
            'units' => $m['units'],
            'value' => $m['value'],
        ], $this->inventory->movementSummary($from, $to));

        $byCategory = $this->inventory->valuationByCategory();

        return new Report('inventory', 'Inventory Report', 'Stock as of '.now()->format('M j, Y').' · Movements '.$period->label(), [
            ['label' => 'Products', 'value' => $totals['products'], 'format' => 'number'],
            ['label' => 'Units on hand', 'value' => $totals['units'], 'format' => 'number'],
            ['label' => 'Inventory value', 'value' => $totals['value'], 'format' => 'money'],
            ['label' => 'Low-stock items', 'value' => $totals['low_stock'], 'format' => 'number'],
            ['label' => 'Out of stock', 'value' => $totals['out_of_stock'], 'format' => 'number'],
        ], [
            new ReportSection('Valuation by category',
                ReportSection::columns(['name' => ['Category', 'text'], 'products' => ['Products', 'number'], 'units' => ['Units', 'number'], 'value' => ['Value', 'money'], 'share' => ['Share', 'percent']]),
                array_map(fn ($c) => array_diff_key($c, ['id' => true]), $byCategory),
                ['name' => 'Total', 'products' => $totals['products'], 'units' => $totals['units'], 'value' => $totals['value'], 'share' => '100.0'],
            ),
            new ReportSection('Low-stock items',
                ReportSection::columns(['sku' => ['SKU', 'text'], 'name' => ['Product', 'text'], 'category' => ['Category', 'text'], 'on_hand' => ['On hand', 'number'], 'reorder_level' => ['Reorder level', 'number'], 'shortfall' => ['Shortfall', 'number']]),
                $lowStock,
            ),
            new ReportSection('Stock movements in period',
                ReportSection::columns(['type' => ['Movement type', 'text'], 'movements' => ['Movements', 'number'], 'units' => ['Net units', 'number'], 'value' => ['Value at cost', 'money']]),
                $movements,
            ),
            new ReportSection('Stock on hand',
                ReportSection::columns([
                    'sku' => ['SKU', 'text'], 'name' => ['Product', 'text'], 'category' => ['Category', 'text'], 'unit' => ['Unit', 'text'],
                    'on_hand' => ['On hand', 'number'], 'unit_cost' => ['Unit cost', 'money'], 'value' => ['Value', 'money'], 'status' => ['Status', 'text'],
                ]),
                $products->map(fn ($p) => array_diff_key($p, ['reorder_level' => true]))->values()->all(),
                ['sku' => 'Total', 'on_hand' => $totals['units'], 'value' => $totals['value']],
            ),
        ], $this->meta($user));
    }

    /** REP-06: company, currency, timestamp and author on every export. */
    private function meta(User $user): array
    {
        return [
            'company' => (string) $this->settings->get('company_name'),
            'currency' => (string) $this->settings->get('currency', 'USD'),
            'generated_at' => now()->toIso8601String(),
            'generated_by' => $user->name,
        ];
    }
}
