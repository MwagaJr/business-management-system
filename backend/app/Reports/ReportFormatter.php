<?php

namespace App\Reports;

use Carbon\Carbon;
use NumberFormatter;

/** Human formatting of report cells for the PDF renderer. */
final class ReportFormatter
{
    public function __construct(private readonly string $currency = 'USD', private readonly string $locale = 'en_US') {}

    public function format(mixed $value, string $format): string
    {
        if ($value === null || $value === '') {
            return '—';
        }

        return match ($format) {
            'money' => (new NumberFormatter($this->locale, NumberFormatter::CURRENCY))->formatCurrency((float) $value, $this->currency),
            'number' => number_format((float) $value, 0),
            'percent' => number_format((float) $value, 1).'%',
            'date' => Carbon::parse($value)->format('M j, Y'),
            default => (string) $value,
        };
    }

    public static function isNumeric(string $format): bool
    {
        return in_array($format, ['money', 'number', 'percent'], true);
    }
}
