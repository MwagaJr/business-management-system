<?php

use App\Queries\FinancialSummaryQuery;
use App\Support\Period;
use Carbon\CarbonImmutable;

it('compares month-to-date with the same days of the previous month', function () {
    $period = Period::resolve('month', today: CarbonImmutable::parse('2026-12-12'));

    expect($period->toArray())->toMatchArray([
        'preset' => 'month',
        'from' => '2026-12-01',
        'to' => '2026-12-12',
        'previous_from' => '2026-11-01',
        'previous_to' => '2026-11-12',
    ]);
});

it('caps the comparison at the end of a shorter previous month', function () {
    $period = Period::resolve('month', today: CarbonImmutable::parse('2026-03-31'));

    expect($period->previousFrom->toDateString())->toBe('2026-02-01')
        ->and($period->previousTo->toDateString())->toBe('2026-02-28');
});

it('compares year-to-date like for like', function () {
    $period = Period::resolve('year', today: CarbonImmutable::parse('2026-12-12'));

    expect($period->from->toDateString())->toBe('2026-01-01')
        ->and($period->previousFrom->toDateString())->toBe('2025-01-01')
        ->and($period->previousTo->toDateString())->toBe('2025-12-12');
});

it('compares a custom range with the window of equal length before it', function () {
    $period = Period::between('2026-11-01', '2026-11-30');

    expect($period->days())->toBe(30)
        ->and($period->previousFrom->toDateString())->toBe('2026-10-02')
        ->and($period->previousTo->toDateString())->toBe('2026-10-31');
});

it('rejects an inverted custom range and unknown presets', function () {
    expect(fn () => Period::between('2026-11-30', '2026-11-01'))->toThrow(InvalidArgumentException::class)
        ->and(fn () => Period::resolve('decade'))->toThrow(InvalidArgumentException::class);
});

it('calculates margin and change with exact decimals', function () {
    expect(FinancialSummaryQuery::margin('1000.00', '750.00'))->toBe('25.0')
        ->and(FinancialSummaryQuery::margin('0.00', '120.00'))->toBeNull()
        ->and(FinancialSummaryQuery::margin('300.00', '400.00'))->toBe('-33.3')
        ->and(FinancialSummaryQuery::change('150.00', '100.00'))->toBe('50.0')
        ->and(FinancialSummaryQuery::change('50.00', '-100.00'))->toBe('150.0')
        ->and(FinancialSummaryQuery::change('10.00', '0.00'))->toBeNull();
});
