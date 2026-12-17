<?php

use App\Support\Decimal;

describe('Decimal::round', function () {
    it('rounds half away from zero', function (string $value, int $scale, string $expected) {
        expect(Decimal::round($value, $scale))->toBe($expected);
    })->with([
        ['1.005', 2, '1.01'],
        ['1.004', 2, '1.00'],
        ['-1.005', 2, '-1.01'],
        ['2.5', 0, '3'],
        ['10', 2, '10.00'],
        ['0.00005', 4, '0.0001'],
    ]);
});

describe('Decimal::weightedAverageCost', function () {
    it('blends existing stock with a new purchase', function () {
        // 10 @ 5.00 + 30 @ 7.00 = 260 / 40 = 6.50
        expect(Decimal::weightedAverageCost(10, '5.00', 30, '7.00'))->toBe('6.5000');
    });

    it('uses the purchase cost when there is no stock on hand', function () {
        expect(Decimal::weightedAverageCost(0, '99.00', 12, '4.1234'))->toBe('4.1234');
    });

    it('keeps 4 decimal places for non-terminating averages', function () {
        // (3 × 1.00 + 4 × 2.00) / 7 = 1.571428... → 1.5714
        expect(Decimal::weightedAverageCost(3, '1.00', 4, '2.00'))->toBe('1.5714');
    });

    it('does not lose precision on large values', function () {
        // (1,000,000 × 0.0001 + 1 × 999,999.9999) / 1,000,001
        expect(Decimal::weightedAverageCost(1_000_000, '0.0001', 1, '999999.9999'))->toBe('1.0001');
    });
});
