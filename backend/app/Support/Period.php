<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use InvalidArgumentException;

/**
 * A date range plus the comparable range immediately before it.
 *
 * "To date" periods are compared like-for-like: month-to-date on the 12th is
 * compared with the 1st–12th of the previous month, not with the whole previous
 * month, so % changes are meaningful mid-month.
 */
final class Period
{
    public const PRESETS = ['month', 'quarter', 'year', 'last_30_days', 'last_month', 'custom'];

    private function __construct(
        public readonly CarbonImmutable $from,
        public readonly CarbonImmutable $to,
        public readonly CarbonImmutable $previousFrom,
        public readonly CarbonImmutable $previousTo,
        public readonly string $preset,
    ) {}

    public static function resolve(string $preset = 'month', ?string $from = null, ?string $to = null, ?CarbonImmutable $today = null): self
    {
        $today = ($today ?? CarbonImmutable::today())->startOfDay();

        return match ($preset) {
            'month' => self::toDate($today->startOfMonth(), $today, fn (CarbonImmutable $d) => $d->subMonthNoOverflow(), 'month'),
            'quarter' => self::toDate($today->startOfQuarter(), $today, fn (CarbonImmutable $d) => $d->subQuarterNoOverflow(), 'quarter'),
            'year' => self::toDate($today->startOfYear(), $today, fn (CarbonImmutable $d) => $d->subYearNoOverflow(), 'year'),
            'last_month' => new self(
                $today->subMonthNoOverflow()->startOfMonth(),
                $today->subMonthNoOverflow()->endOfMonth()->startOfDay(),
                $today->subMonthsNoOverflow(2)->startOfMonth(),
                $today->subMonthsNoOverflow(2)->endOfMonth()->startOfDay(),
                'last_month',
            ),
            'last_30_days' => self::rolling($today->subDays(29), $today, 'last_30_days'),
            'custom' => self::custom($from, $to),
            default => throw new InvalidArgumentException("Unknown period [{$preset}]."),
        };
    }

    public static function between(string $from, string $to): self
    {
        return self::custom($from, $to);
    }

    /** Number of days in the range, inclusive. */
    public function days(): int
    {
        return (int) $this->from->diffInDays($this->to) + 1;
    }

    /** @return array{from: string, to: string, previous_from: string, previous_to: string, preset: string} */
    public function toArray(): array
    {
        return [
            'preset' => $this->preset,
            'from' => $this->from->toDateString(),
            'to' => $this->to->toDateString(),
            'previous_from' => $this->previousFrom->toDateString(),
            'previous_to' => $this->previousTo->toDateString(),
        ];
    }

    public function label(): string
    {
        return $this->from->format('M j, Y').' – '.$this->to->format('M j, Y');
    }

    /** @param callable(CarbonImmutable): CarbonImmutable $shift */
    private static function toDate(CarbonImmutable $start, CarbonImmutable $today, callable $shift, string $preset): self
    {
        $previousStart = $shift($start);
        // Same elapsed length, capped at the end of the previous period (e.g. 31 Mar → 28 Feb).
        $previousEnd = $previousStart->addDays($start->diffInDays($today));
        $previousEnd = $previousEnd->gte($start) ? $start->subDay() : $previousEnd;

        return new self($start, $today, $previousStart, $previousEnd, $preset);
    }

    private static function rolling(CarbonImmutable $from, CarbonImmutable $to, string $preset): self
    {
        $length = (int) $from->diffInDays($to) + 1;

        return new self($from, $to, $from->subDays($length), $from->subDay(), $preset);
    }

    private static function custom(?string $from, ?string $to): self
    {
        if (! $from || ! $to) {
            throw new InvalidArgumentException('A custom period needs both "from" and "to" dates.');
        }

        $start = CarbonImmutable::parse($from)->startOfDay();
        $end = CarbonImmutable::parse($to)->startOfDay();

        if ($end->lt($start)) {
            throw new InvalidArgumentException('"to" must be on or after "from".');
        }

        return self::rolling($start, $end, 'custom');
    }
}
