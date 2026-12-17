<?php

namespace App\Support;

/**
 * Exact decimal arithmetic for money and costs (bcmath), with half-up rounding.
 * Never use float for money.
 */
final class Decimal
{
    /** Round a numeric string half away from zero to $scale decimal places. */
    public static function round(string $value, int $scale = 2): string
    {
        $offset = '0.'.str_repeat('0', $scale).'5';

        return str_starts_with($value, '-')
            ? bcsub($value, $offset, $scale)
            : bcadd($value, $offset, $scale);
    }

    /**
     * Weighted average unit cost after receiving stock:
     *   (onHand × currentCost + received × receivedCost) / (onHand + received)
     */
    public static function weightedAverageCost(int $onHand, string $currentCost, int $received, string $receivedCost, int $scale = 4): string
    {
        $totalQty = $onHand + $received;

        if ($totalQty <= 0) {
            return self::round($receivedCost, $scale);
        }

        $totalValue = bcadd(
            bcmul((string) $onHand, $currentCost, 10),
            bcmul((string) $received, $receivedCost, 10),
            10,
        );

        return self::round(bcdiv($totalValue, (string) $totalQty, 10), $scale);
    }
}
