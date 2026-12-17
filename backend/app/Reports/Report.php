<?php

namespace App\Reports;

use Illuminate\Support\Str;

/**
 * Format-neutral report: rendered as JSON (SPA), PDF (dompdf) and XLSX (maatwebsite/excel)
 * from the same object, so every report exists in exactly one place.
 *
 * Cell formats: text | number | money | percent | date
 */
final class Report
{
    /**
     * @param  list<array{label: string, value: string|int|float|null, format: string}>  $summary
     * @param  list<ReportSection>  $sections
     * @param  array{company: string, currency: string, generated_at: string, generated_by: string}  $meta
     */
    public function __construct(
        public readonly string $key,
        public readonly string $title,
        public readonly string $subtitle,
        public readonly array $summary,
        public readonly array $sections,
        public readonly array $meta,
    ) {}

    public function filename(string $extension): string
    {
        return Str::slug($this->title).'-'.now()->format('Y-m-d').'.'.$extension;
    }

    public function toArray(): array
    {
        return [
            'key' => $this->key,
            'title' => $this->title,
            'subtitle' => $this->subtitle,
            'meta' => $this->meta,
            'summary' => $this->summary,
            'sections' => array_map(fn (ReportSection $s) => $s->toArray(), $this->sections),
        ];
    }
}
