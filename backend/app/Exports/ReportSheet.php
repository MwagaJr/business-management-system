<?php

namespace App\Exports;

use App\Reports\Report;
use App\Reports\ReportSection;
use Carbon\Carbon;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithEvents;
use Maatwebsite\Excel\Concerns\WithTitle;
use Maatwebsite\Excel\Events\AfterSheet;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Shared\Date as ExcelDate;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

/**
 * One worksheet: report header, column headings, data rows and an optional totals row.
 * Numbers are written as real numeric cells with Excel number formats, so the
 * sheet can be summed and filtered by the reader.
 */
class ReportSheet implements FromArray, ShouldAutoSize, WithEvents, WithTitle
{
    private const HEADER_ROWS = 4; // title, subtitle, generated-by line, blank

    public function __construct(private readonly Report $report, private readonly ReportSection $section) {}

    public function title(): string
    {
        // Excel limits: 31 chars, no []:*?/\
        return mb_substr(preg_replace('/[\[\]:*?\/\\\\]/', '', $this->section->title), 0, 31);
    }

    public function array(): array
    {
        $meta = $this->report->meta;
        $rows = [
            [$meta['company'].' — '.$this->report->title],
            [$this->report->subtitle],
            ['Generated '.Carbon::parse($meta['generated_at'])->format('M j, Y H:i').' by '.$meta['generated_by'].' · Amounts in '.$meta['currency']],
            [],
            array_column($this->section->columns, 'label'),
        ];

        foreach ($this->section->rows as $row) {
            $rows[] = $this->cells($row);
        }

        if ($this->section->totals !== null) {
            $rows[] = $this->cells($this->section->totals);
        }

        return $rows;
    }

    public function registerEvents(): array
    {
        return [AfterSheet::class => function (AfterSheet $event) {
            $sheet = $event->sheet->getDelegate();
            $columns = $this->section->columns;
            $lastColumn = Coordinate::stringFromColumnIndex(count($columns));
            $headingRow = self::HEADER_ROWS + 1;
            $firstDataRow = $headingRow + 1;
            $lastRow = $headingRow + count($this->section->rows) + ($this->section->totals !== null ? 1 : 0);

            $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);
            $sheet->getStyle('A2:A3')->getFont()->setItalic(true)->getColor()->setRGB('64748B');

            $sheet->getStyle("A{$headingRow}:{$lastColumn}{$headingRow}")->applyFromArray([
                'font' => ['bold' => true, 'color' => ['rgb' => 'FFFFFF']],
                'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['rgb' => '1E293B']],
            ]);
            $sheet->freezePane("A{$firstDataRow}");

            foreach ($columns as $index => $column) {
                $letter = Coordinate::stringFromColumnIndex($index + 1);
                $range = "{$letter}{$firstDataRow}:{$letter}{$lastRow}";
                $format = $this->numberFormat($column['format']);

                if ($format) {
                    $sheet->getStyle($range)->getNumberFormat()->setFormatCode($format);
                    $sheet->getStyle("{$letter}{$headingRow}:{$letter}{$lastRow}")->getAlignment()->setHorizontal(Alignment::HORIZONTAL_RIGHT);
                }
            }

            // Summary sheet: the value column mixes formats, so format per row.
            if ($this->section->title === 'Summary') {
                foreach ($this->section->rows as $i => $row) {
                    $format = $this->numberFormat($row['_format'] ?? 'text');
                    if ($format) {
                        $sheet->getStyle('B'.($firstDataRow + $i))->getNumberFormat()->setFormatCode($format);
                    }
                }
            }

            if ($this->section->totals !== null && $lastRow >= $firstDataRow) {
                $sheet->getStyle("A{$lastRow}:{$lastColumn}{$lastRow}")->applyFromArray([
                    'font' => ['bold' => true],
                    'borders' => ['top' => ['borderStyle' => Border::BORDER_THIN]],
                ]);
            }
        }];
    }

    /** @return list<mixed> */
    private function cells(array $row): array
    {
        return array_map(function (array $column) use ($row) {
            $value = $row[$column['key']] ?? null;
            $format = $column['format'] === 'mixed' ? ($row['_format'] ?? 'text') : $column['format'];

            return match (true) {
                $value === null => null,
                in_array($format, ['money', 'number'], true) => (float) $value,
                $format === 'percent' => (float) $value / 100,
                $format === 'date' => ExcelDate::PHPToExcel(Carbon::parse($value)),
                default => (string) $value,
            };
        }, $this->section->columns);
    }

    private function numberFormat(string $format): ?string
    {
        return match ($format) {
            'money' => '#,##0.00',
            'number' => '#,##0',
            'percent' => '0.0%',
            'date' => 'yyyy-mm-dd',
            default => null,
        };
    }
}
