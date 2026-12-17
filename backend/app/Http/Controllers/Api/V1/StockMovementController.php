<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StockMovementType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StockMovementRequest;
use App\Http\Resources\ProductResource;
use App\Http\Resources\StockMovementResource;
use App\Models\Product;
use App\Models\StockMovement;
use App\OpenApi\CreateOp;
use App\OpenApi\ListOp;
use App\Services\StockService;
use App\Support\Filters;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class StockMovementController extends Controller
{
    public function __construct(private readonly StockService $stock) {}

    #[ListOp('/stock-movements', 'Inventory', 'Stock movement history (all products)',
        filters: ['product_id', 'type', 'user_id', 'date_from', 'date_to'], sorts: ['created_at', 'quantity_change'],
        description: 'filter[search] matches the movement reference.')]
    public function index(Request $request): AnonymousResourceCollection
    {
        return $this->list($request, StockMovement::query());
    }

    #[ListOp('/products/{id}/movements', 'Inventory', 'Stock movement history of one product',
        filters: ['type', 'date_from', 'date_to'], sorts: ['created_at'])]
    public function forProduct(Request $request, Product $product): AnonymousResourceCollection
    {
        return $this->list($request, $product->movements()->getQuery());
    }

    #[CreateOp('/products/{id}/movements', 'Inventory', 'Record a stock movement',
        fields: ['type' => 'string', 'quantity' => 'integer', 'unit_cost' => 'number', 'reference' => 'string', 'notes' => 'string'],
        required: ['type', 'quantity'],
        description: "type: purchase | sale | return | adjustment | damage. quantity is positive, except for adjustments (signed, non-zero).\nunit_cost is required for purchases and updates the weighted average cost. Returns 422 INSUFFICIENT_STOCK if stock would go negative.")]
    public function store(StockMovementRequest $request, Product $product): JsonResponse
    {
        $data = $request->validated();

        $movement = $this->stock->record(
            $product,
            StockMovementType::from($data['type']),
            (int) $data['quantity'],
            $request->user(),
            unitCost: isset($data['unit_cost']) ? (string) $data['unit_cost'] : null,
            reference: $data['reference'] ?? null,
            notes: $data['notes'] ?? null,
        );

        return response()->json([
            'movement' => new StockMovementResource($movement->load('product', 'user')),
            'product' => new ProductResource($product->refresh()->load('category')),
        ], 201);
    }

    private function list(Request $request, Builder $query): AnonymousResourceCollection
    {
        $movements = QueryBuilder::for($query->with('product', 'user'))
            ->allowedFilters([
                AllowedFilter::callback('search', fn (Builder $q, $v) => $q->where('reference', 'ILIKE', '%'.addcslashes((string) $v, '%_\\').'%')),
                AllowedFilter::exact('product_id'),
                AllowedFilter::exact('type'),
                AllowedFilter::exact('user_id'),
                Filters::dateFrom('date_from', 'created_at'),
                Filters::dateTo('date_to', 'created_at'),
            ])
            ->allowedSorts(['created_at', 'quantity_change'])
            ->defaultSort('-created_at', '-id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return StockMovementResource::collection($movements);
    }
}
