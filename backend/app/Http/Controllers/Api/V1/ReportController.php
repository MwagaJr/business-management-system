<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\Permission;
use App\Exports\ReportExport;
use App\Http\Controllers\Controller;
use App\Reports\Report;
use App\Reports\ReportFormatter;
use App\Reports\ReportService;
use App\Support\Period;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Maatwebsite\Excel\Facades\Excel;
use OpenApi\Attributes as OA;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class ReportController extends Controller
{
    /** Reading a report also needs the view permission of the module it covers. */
    private const MODULE_PERMISSION = [
        'financial' => Permission::TransactionsView,
        'employees' => Permission::EmployeesView,
        'customers' => Permission::CustomersView,
        'inventory' => Permission::ProductsView,
    ];

    public function __construct(private readonly ReportService $reports) {}

    #[OA\Get(path: '/reports/{type}', summary: 'Generate a report as JSON, PDF or Excel', tags: ['Reports'],
        description: "Types: financial (REP-01), employees (REP-02), customers (REP-03), inventory (REP-04).\n"
            ."Requires reports.view plus the module's view permission; pdf/xlsx also require reports.export.\n"
            .'The period defaults to the current year to date.',
        parameters: [
            new OA\Parameter(name: 'type', in: 'path', required: true, schema: new OA\Schema(type: 'string', enum: ReportService::TYPES)),
            new OA\Parameter(name: 'format', in: 'query', schema: new OA\Schema(type: 'string', enum: ['json', 'pdf', 'xlsx'], default: 'json')),
            new OA\Parameter(name: 'period', in: 'query', schema: new OA\Schema(type: 'string', enum: Period::PRESETS, default: 'year')),
            new OA\Parameter(name: 'from', in: 'query', schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(name: 'to', in: 'query', schema: new OA\Schema(type: 'string', format: 'date')),
        ],
        responses: [
            new OA\Response(response: 200, description: 'Report (JSON) or file download'),
            new OA\Response(response: 403, ref: '#/components/responses/Forbidden'),
            new OA\Response(response: 422, ref: '#/components/responses/ValidationError'),
        ])]
    public function show(Request $request, string $type): JsonResponse|Response|BinaryFileResponse
    {
        $data = $request->validate([
            'format' => ['sometimes', Rule::in(['json', 'pdf', 'xlsx'])],
            'period' => ['sometimes', Rule::in(Period::PRESETS)],
            'from' => ['required_if:period,custom', 'nullable', 'date'],
            'to' => ['required_if:period,custom', 'nullable', 'date', 'after_or_equal:from'],
        ]);
        $format = $data['format'] ?? 'json';
        $user = $request->user();

        if (! $user->can(self::MODULE_PERMISSION[$type]->value)) {
            throw new AuthorizationException;
        }
        if ($format !== 'json' && ! $user->can(Permission::ReportsExport->value)) {
            throw new AuthorizationException;
        }

        $period = Period::resolve($data['period'] ?? 'year', $data['from'] ?? null, $data['to'] ?? null);
        $report = $this->reports->build($type, $period, $user);

        activity('report')->causedBy($user)->event('generated')
            ->withProperties(['report' => $type, 'format' => $format, 'period' => $period->toArray()])
            ->log("Generated {$report->title} ({$format})");

        return match ($format) {
            'pdf' => $this->pdf($report),
            'xlsx' => Excel::download(new ReportExport($report), $report->filename('xlsx')),
            default => response()->json($report->toArray()),
        };
    }

    private function widestTable(Report $report): int
    {
        return max(array_map(fn ($section) => count($section->columns), $report->sections) ?: [0]);
    }

    private function pdf(Report $report): Response
    {
        $pdf = Pdf::loadView('reports.pdf', [
            'report' => $report,
            'fmt' => new ReportFormatter($report->meta['currency']),
        ])->setOption(['isFontSubsettingEnabled' => true, 'defaultFont' => 'DejaVu Sans'])
            ->setPaper('a4', $this->widestTable($report) > 6 ? 'landscape' : 'portrait');

        // Page numbers in the footer of every page.
        $dompdf = $pdf->getDomPDF();
        $dompdf->render();
        $canvas = $dompdf->getCanvas();
        $canvas->page_text($canvas->get_width() - 110, $canvas->get_height() - 34, 'Page {PAGE_NUM} of {PAGE_COUNT}', null, 7, [0.39, 0.45, 0.55]);
        $canvas->page_text(40, $canvas->get_height() - 34, $report->title.' · '.$report->subtitle, null, 7, [0.39, 0.45, 0.55]);

        return response($dompdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$report->filename('pdf').'"',
        ]);
    }
}
