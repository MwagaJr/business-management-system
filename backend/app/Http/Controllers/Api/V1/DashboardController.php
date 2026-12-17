<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Queries\DashboardQuery;
use App\Support\Period;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use OpenApi\Attributes as OA;

class DashboardController extends Controller
{
    public function __construct(private readonly DashboardQuery $dashboard) {}

    #[OA\Get(path: '/dashboard/summary', summary: 'KPI cards and recent transactions', tags: ['Dashboard'],
        description: "KPIs for the period with % change against the comparable previous period (month-to-date is compared with the same days of last month).\nSections the user has no permission for are omitted.",
        parameters: [
            new OA\Parameter(name: 'period', in: 'query', schema: new OA\Schema(type: 'string', enum: Period::PRESETS, default: 'month')),
            new OA\Parameter(name: 'from', in: 'query', description: 'For period=custom', schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(name: 'to', in: 'query', description: 'For period=custom', schema: new OA\Schema(type: 'string', format: 'date')),
        ],
        responses: [new OA\Response(response: 200, description: 'Dashboard summary')])]
    public function summary(Request $request): JsonResponse
    {
        return response()->json($this->dashboard->summary($request->user(), $this->period($request)));
    }

    #[OA\Get(path: '/dashboard/charts', summary: 'Chart data: monthly revenue vs expenses, category breakdowns, top customers', tags: ['Dashboard'],
        parameters: [
            new OA\Parameter(name: 'period', in: 'query', schema: new OA\Schema(type: 'string', enum: Period::PRESETS, default: 'month')),
            new OA\Parameter(name: 'months', in: 'query', description: 'Length of the monthly series (1–24)', schema: new OA\Schema(type: 'integer', default: 12)),
        ],
        responses: [new OA\Response(response: 200, description: 'Chart data')])]
    public function charts(Request $request): JsonResponse
    {
        $request->validate(['months' => ['sometimes', 'integer', 'between:1,24']]);

        return response()->json($this->dashboard->charts($request->user(), $this->period($request), $request->integer('months', 12)));
    }

    private function period(Request $request): Period
    {
        $data = $request->validate([
            'period' => ['sometimes', Rule::in(Period::PRESETS)],
            'from' => ['required_if:period,custom', 'nullable', 'date'],
            'to' => ['required_if:period,custom', 'nullable', 'date', 'after_or_equal:from'],
        ]);

        return Period::resolve($data['period'] ?? 'month', $data['from'] ?? null, $data['to'] ?? null);
    }
}
