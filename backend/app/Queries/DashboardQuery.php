<?php

namespace App\Queries;

use App\Enums\CustomerStatus;
use App\Enums\EmploymentStatus;
use App\Enums\Permission;
use App\Http\Resources\TransactionResource;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\Transaction;
use App\Models\User;
use App\Support\Period;
use Carbon\CarbonImmutable;

/**
 * Dashboard data (B. Dashboard). Each section is only computed when the user
 * holds the module's view permission (DASH-07), so e.g. an HR manager never
 * receives financial figures.
 */
class DashboardQuery
{
    public function __construct(
        private readonly FinancialSummaryQuery $finance,
        private readonly InventoryQuery $inventory,
    ) {}

    public function summary(User $user, Period $period): array
    {
        $result = ['period' => $period->toArray()];
        [$from, $to] = [$period->from->toDateString(), $period->to->toDateString()];

        if ($user->can(Permission::TransactionsView->value)) {
            $current = $this->finance->totals($from, $to);
            $previous = $this->finance->totals($period->previousFrom->toDateString(), $period->previousTo->toDateString());

            $result['finance'] = [
                'revenue' => $this->kpi($current['income'], $previous['income']),
                'expenses' => $this->kpi($current['expense'], $previous['expense']),
                'net_profit' => $this->kpi($current['net'], $previous['net']),
                'profit_margin' => [
                    'value' => $current['margin'],
                    'previous' => $previous['margin'],
                    // Margin change is in percentage points, not percent.
                    'change' => $current['margin'] !== null && $previous['margin'] !== null
                        ? bcsub($current['margin'], $previous['margin'], 1)
                        : null,
                ],
                'transactions' => $current['transactions'],
            ];

            $result['recent_transactions'] = TransactionResource::collection(
                Transaction::query()->with('category', 'customer', 'recorder')
                    ->orderByDesc('transaction_date')->orderByDesc('id')->limit(10)->get()
            );
        }

        if ($user->can(Permission::EmployeesView->value)) {
            $byStatus = Employee::query()->toBase()->selectRaw('status, COUNT(*) AS total')->groupBy('status')->pluck('total', 'status');

            $result['employees'] = [
                // Everyone on the payroll: active, probation, on leave and suspended.
                'headcount' => (int) $byStatus->except(EmploymentStatus::Terminated->value)->sum(),
                'new_hires' => Employee::query()->whereBetween('hire_date', [$from, $to])->count(),
                'by_status' => collect(EmploymentStatus::values())->mapWithKeys(fn ($s) => [$s => (int) ($byStatus[$s] ?? 0)]),
            ];
        }

        if ($user->can(Permission::CustomersView->value)) {
            $result['customers'] = [
                'active' => Customer::query()->where('status', CustomerStatus::Active)->count(),
                'leads' => Customer::query()->where('status', CustomerStatus::Lead)->count(),
                'new' => $this->kpi(
                    (string) $this->customersCreatedBetween($period->from, $period->to),
                    (string) $this->customersCreatedBetween($period->previousFrom, $period->previousTo),
                    decimals: 0,
                ),
            ];
        }

        if ($user->can(Permission::ProductsView->value)) {
            $result['inventory'] = $this->inventory->totals();
        }

        return $result;
    }

    public function charts(User $user, Period $period, int $months = 12): array
    {
        $result = ['period' => $period->toArray()];

        if ($user->can(Permission::TransactionsView->value)) {
            [$from, $to] = [$period->from->toDateString(), $period->to->toDateString()];
            $seriesStart = CarbonImmutable::today()->startOfMonth()->subMonths($months - 1)->toDateString();

            $result['monthly'] = $this->finance->series($seriesStart, CarbonImmutable::today()->toDateString(), 'month');
            $result['expense_by_category'] = $this->finance->byCategory($from, $to, 'expense');
            $result['income_by_category'] = $this->finance->byCategory($from, $to, 'income');

            if ($user->can(Permission::CustomersView->value)) {
                $result['top_customers'] = $this->finance->topCustomers($from, $to, 5);
            }
        }

        if ($user->can(Permission::ProductsView->value)) {
            $result['inventory_by_category'] = $this->inventory->valuationByCategory();
        }

        return $result;
    }

    /** @return array{value: string, previous: string, change: ?string} */
    private function kpi(string $current, string $previous, int $decimals = 2): array
    {
        return [
            'value' => $decimals === 0 ? $current : bcadd($current, '0', $decimals),
            'previous' => $decimals === 0 ? $previous : bcadd($previous, '0', $decimals),
            'change' => FinancialSummaryQuery::change($current, $previous),
        ];
    }

    private function customersCreatedBetween(CarbonImmutable $from, CarbonImmutable $to): int
    {
        return Customer::query()->whereBetween('created_at', [$from->startOfDay(), $to->endOfDay()])->count();
    }
}
