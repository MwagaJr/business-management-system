@php
    /** @var \App\Reports\Report $report */
    /** @var \App\Reports\ReportFormatter $fmt */
    $isNumeric = fn (string $format) => \App\Reports\ReportFormatter::isNumeric($format);
@endphp
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $report->title }}</title>
    <style>
        @page { margin: 72px 40px 56px 40px; }
        body { font-family: "DejaVu Sans", sans-serif; font-size: 9px; color: #1E293B; }
        header { position: fixed; top: -52px; left: 0; right: 0; height: 40px; border-bottom: 2px solid #1E293B; }
        header .company { font-size: 13px; font-weight: bold; }
        header .meta { position: absolute; right: 0; top: 4px; text-align: right; color: #64748B; font-size: 8px; line-height: 1.4; }
        h1 { font-size: 18px; margin: 0 0 2px 0; }
        .subtitle { color: #64748B; margin-bottom: 14px; font-size: 10px; }
        .summary { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 18px -6px; }
        .summary td { background: #F1F5F9; border-radius: 4px; padding: 8px 10px; vertical-align: top; }
        .summary .label { color: #64748B; font-size: 8px; text-transform: uppercase; letter-spacing: .4px; }
        .summary .value { font-size: 13px; font-weight: bold; margin-top: 3px; }
        h2 { font-size: 11px; margin: 16px 0 6px 0; padding-bottom: 3px; border-bottom: 1px solid #CBD5E1; }
        table.data { width: 100%; border-collapse: collapse; }
        table.data th { background: #1E293B; color: #FFFFFF; text-align: left; padding: 5px 6px; font-weight: bold; }
        table.data td { padding: 4px 6px; border-bottom: 1px solid #E2E8F0; }
        table.data tr:nth-child(even) td { background: #F8FAFC; }
        table.data .num { text-align: right; white-space: nowrap; }
        table.data tr.totals td { font-weight: bold; border-top: 1.5px solid #1E293B; background: #FFFFFF; }
        .empty { color: #94A3B8; font-style: italic; padding: 6px 0; }
        thead { display: table-header-group; }
        tr { page-break-inside: avoid; }
    </style>
</head>
<body>
<header>
    <div class="company">{{ $report->meta['company'] }}</div>
    <div class="meta">
        Generated {{ \Carbon\Carbon::parse($report->meta['generated_at'])->format('M j, Y H:i') }}<br>
        by {{ $report->meta['generated_by'] }} · Amounts in {{ $report->meta['currency'] }}
    </div>
</header>

<h1>{{ $report->title }}</h1>
<div class="subtitle">{{ $report->subtitle }}</div>

<table class="summary">
    <tr>
        @foreach ($report->summary as $item)
            <td>
                <div class="label">{{ $item['label'] }}</div>
                <div class="value">{{ $fmt->format($item['value'], $item['format']) }}</div>
            </td>
        @endforeach
    </tr>
</table>

@foreach ($report->sections as $section)
    <h2>{{ $section->title }}</h2>

    @if (count($section->rows) === 0)
        <div class="empty">No data for this period.</div>
    @else
        <table class="data">
            <thead>
            <tr>
                @foreach ($section->columns as $column)
                    <th class="{{ $isNumeric($column['format']) ? 'num' : '' }}">{{ $column['label'] }}</th>
                @endforeach
            </tr>
            </thead>
            <tbody>
            @foreach ($section->rows as $row)
                <tr>
                    @foreach ($section->columns as $column)
                        <td class="{{ $isNumeric($column['format']) ? 'num' : '' }}">{{ $fmt->format($row[$column['key']] ?? null, $column['format']) }}</td>
                    @endforeach
                </tr>
            @endforeach
            @if ($section->totals)
                <tr class="totals">
                    @foreach ($section->columns as $column)
                        <td class="{{ $isNumeric($column['format']) ? 'num' : '' }}">
                            @if (array_key_exists($column['key'], $section->totals))
                                {{ is_string($section->totals[$column['key']]) && ! is_numeric($section->totals[$column['key']]) ? $section->totals[$column['key']] : $fmt->format($section->totals[$column['key']], $column['format']) }}
                            @endif
                        </td>
                    @endforeach
                </tr>
            @endif
            </tbody>
        </table>
    @endif
@endforeach
</body>
</html>
