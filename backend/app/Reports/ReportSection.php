<?php

namespace App\Reports;

/** One table of a report. */
final class ReportSection
{
    /**
     * @param  list<array{key: string, label: string, format: string}>  $columns
     * @param  list<array<string, mixed>>  $rows
     * @param  array<string, mixed>|null  $totals  values keyed like the columns; missing keys render empty
     */
    public function __construct(
        public readonly string $title,
        public readonly array $columns,
        public readonly array $rows,
        public readonly ?array $totals = null,
    ) {}

    /** Shorthand for column definitions: ['key' => ['Label', 'format']] */
    public static function columns(array $definitions): array
    {
        $columns = [];

        foreach ($definitions as $key => [$label, $format]) {
            $columns[] = ['key' => $key, 'label' => $label, 'format' => $format];
        }

        return $columns;
    }

    public function toArray(): array
    {
        return [
            'title' => $this->title,
            'columns' => $this->columns,
            'rows' => $this->rows,
            'totals' => $this->totals,
        ];
    }
}
