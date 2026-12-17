<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityResource;
use App\OpenApi\ListOp;
use App\Support\Filters;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use OpenApi\Attributes as OA;
use Spatie\Activitylog\Models\Activity;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class ActivityLogController extends Controller
{
    #[ListOp('/activity-logs', 'Administration', 'Audit trail: who did what, when and from where (ADM-04)',
        filters: ['causer_id', 'module', 'event', 'subject_id', 'date_from', 'date_to'], sorts: ['created_at'],
        description: 'filter[module] is the log name: auth, employee, customer, transaction, product, stock, user, role, settings, report…')]
    public function index(Request $request): AnonymousResourceCollection
    {
        $activities = QueryBuilder::for(Activity::class)
            ->with('causer')
            ->allowedFilters([
                AllowedFilter::callback('search', fn (Builder $q, $v) => $q->where('description', 'ILIKE', '%'.addcslashes((string) $v, '%_\\').'%')),
                AllowedFilter::exact('causer_id'),
                AllowedFilter::exact('module', 'log_name'),
                AllowedFilter::exact('event'),
                AllowedFilter::exact('subject_id'),
                Filters::dateFrom('date_from', 'created_at'),
                Filters::dateTo('date_to', 'created_at'),
            ])
            ->allowedSorts(['created_at'])
            ->defaultSort('-created_at', '-id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return ActivityResource::collection($activities);
    }

    #[OA\Get(path: '/activity-logs/modules', summary: 'Distinct modules and events (for filter dropdowns)', tags: ['Administration'],
        responses: [new OA\Response(response: 200, description: 'Modules and events')])]
    public function modules(): JsonResponse
    {
        return response()->json([
            'modules' => Activity::query()->distinct()->orderBy('log_name')->pluck('log_name')->filter()->values(),
            'events' => Activity::query()->distinct()->orderBy('event')->pluck('event')->filter()->values(),
        ]);
    }
}
