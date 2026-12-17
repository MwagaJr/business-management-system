<?php

namespace App\Exports;

use App\Reports\Report;
use App\Reports\ReportSection;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;
use Maatwebsite\Excel\Concerns\WithProperties;

/** Excel workbook for any Report: a Summary sheet plus one sheet per section. */
class ReportExport implements WithMultipleSheets, WithProperties
{
    public function __construct(private readonly Report $report) {}

    public function sheets(): array
    {
        $summary = new ReportSection(
            'Summary',
            ReportSection::columns(['label' => ['Measure', 'text'], 'value' => ['Value', 'mixed']]),
            array_map(fn (array $s) => ['label' => $s['label'], 'value' => $s['value'], '_format' => $s['format']], $this->report->summary),
        );

        return [
            new ReportSheet($this->report, $summary),
            ...array_map(fn (ReportSection $section) => new ReportSheet($this->report, $section), $this->report->sections),
        ];
    }

    public function properties(): array
    {
        return [
            'creator' => $this->report->meta['generated_by'],
            'company' => $this->report->meta['company'],
            'title' => $this->report->title,
            'description' => $this->report->subtitle,
        ];
    }
}
