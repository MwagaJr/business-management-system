<?php

use App\Enums\SystemRole;
use App\Models\FinancialCategory;
use App\Models\Transaction;

/*
| The dashboard compares month-to-date with the same days of the previous month,
| so a half-finished month is never measured against a whole one.
*/

beforeEach(function () {
    $this->travelTo('2026-03-12 15:00:00');
    actingAsRole(SystemRole::FinanceManager);

    $this->income = FinancialCategory::factory()->income()->create();
    $this->expense = FinancialCategory::factory()->expense()->create();
});

function book(FinancialCategory $category, string $amount, string $date): void
{
    Transaction::factory()->create([
        'type' => $category->type->value,
        'category_id' => $category->id,
        'amount' => $amount,
        'transaction_date' => $date,
    ]);
}

it('compares month-to-date with the same days of last month', function () {
    book($this->income, '3000.00', '2026-03-02');
    book($this->expense, '1000.00', '2026-03-10');
    book($this->income, '2000.00', '2026-02-05');   // inside the comparable window
    book($this->expense, '800.00', '2026-02-12');   // last comparable day
    book($this->income, '9999.00', '2026-02-20');   // later in February: not comparable
    book($this->income, '500.00', '2026-03-13');    // after today: month-to-date stops at today

    $summary = $this->getJson('/api/v1/dashboard/summary?period=month')->assertOk()->json();

    expect($summary['period'])->toMatchArray([
        'from' => '2026-03-01', 'to' => '2026-03-12',
        'previous_from' => '2026-02-01', 'previous_to' => '2026-02-12',
    ])
        ->and($summary['finance']['revenue'])->toBe(['value' => '3000.00', 'previous' => '2000.00', 'change' => '50.0'])
        ->and($summary['finance']['expenses'])->toBe(['value' => '1000.00', 'previous' => '800.00', 'change' => '25.0'])
        ->and($summary['finance']['net_profit'])->toBe(['value' => '2000.00', 'previous' => '1200.00', 'change' => '66.7'])
        // Margin 66.7% against 60.0%: the change is in percentage points.
        ->and($summary['finance']['profit_margin'])->toBe(['value' => '66.7', 'previous' => '60.0', 'change' => '6.7']);
});

it('reports no change instead of dividing by zero when last month was empty', function () {
    book($this->income, '1500.00', '2026-03-03');

    $finance = $this->getJson('/api/v1/dashboard/summary?period=month')->json('finance');

    expect($finance['revenue'])->toBe(['value' => '1500.00', 'previous' => '0.00', 'change' => null])
        ->and($finance['profit_margin']['previous'])->toBeNull()
        ->and($finance['profit_margin']['change'])->toBeNull();
});

it('reports a negative change when results fall', function () {
    book($this->income, '500.00', '2026-03-03');
    book($this->income, '2000.00', '2026-02-03');

    expect($this->getJson('/api/v1/dashboard/summary?period=month')->json('finance.revenue.change'))->toBe('-75.0');
});
