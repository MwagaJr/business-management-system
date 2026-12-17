<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\ProductRequest;
use App\Http\Resources\ProductResource;
use App\Models\Product;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Queries\InventoryQuery;
use App\Services\ProductService;
use App\Support\Filters;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\AllowedSort;
use Spatie\QueryBuilder\QueryBuilder;
use Spatie\QueryBuilder\Sorts\Sort;

class ProductController extends Controller
{
    private const FIELDS = [
        'sku' => 'string', 'name' => 'string', 'description' => 'string', 'category_id' => 'integer', 'unit' => 'string',
        'selling_price' => 'number', 'reorder_level' => 'integer', 'is_active' => 'boolean',
        'cost_price' => 'number', 'opening_quantity' => 'integer',
    ];

    public function __construct(
        private readonly ProductService $products,
        private readonly InventoryQuery $inventory,
    ) {}

    #[ListOp('/products', 'Inventory', 'Search and filter products',
        filters: ['category_id', 'is_active', 'low_stock'],
        sorts: ['name', 'sku', 'quantity_on_hand', 'selling_price', 'cost_price', 'stock_value', 'created_at'])]
    public function index(Request $request): AnonymousResourceCollection
    {
        $products = QueryBuilder::for(Product::class)
            ->with('category')
            ->allowedFilters([
                Filters::search(),
                AllowedFilter::exact('category_id'),
                Filters::boolean('is_active'),
                AllowedFilter::callback('low_stock', fn (Builder $q, $v) => filter_var($v, FILTER_VALIDATE_BOOL) ? $q->lowStock() : $q),
            ])
            ->allowedSorts([
                'name', 'sku', 'quantity_on_hand', 'selling_price', 'cost_price', 'created_at',
                AllowedSort::custom('stock_value', new class implements Sort
                {
                    public function __invoke(Builder $query, bool $descending, string $property): void
                    {
                        $query->orderByRaw('quantity_on_hand * cost_price '.($descending ? 'DESC' : 'ASC'));
                    }
                }),
            ])
            ->defaultSort('name')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return ProductResource::collection($products);
    }

    #[ListOp('/products/low-stock', 'Inventory', 'Active products at or below their reorder level (INV-06)', search: false,
        description: 'Most urgent first (lowest stock relative to the reorder level).')]
    public function lowStock(Request $request): AnonymousResourceCollection
    {
        $products = Product::query()
            ->with('category')
            ->active()
            ->lowStock()
            ->orderByRaw('quantity_on_hand::numeric / GREATEST(reorder_level, 1), name')
            ->paginate($this->perPage($request, 50))
            ->withQueryString();

        return ProductResource::collection($products);
    }

    #[OA\Get(path: '/products/valuation', summary: 'Inventory valuation in total and per category (INV-07)', tags: ['Inventory'],
        responses: [new OA\Response(response: 200, description: 'Valuation')])]
    public function valuation(): JsonResponse
    {
        return response()->json([
            'totals' => $this->inventory->totals(),
            'by_category' => $this->inventory->valuationByCategory(),
        ]);
    }

    #[ShowOp('/products/{id}', 'Inventory', 'Show a product')]
    public function show(Product $product): ProductResource
    {
        return new ProductResource($product->load('category'));
    }

    #[CreateOp('/products', 'Inventory', 'Register a product', fields: self::FIELDS,
        required: ['sku', 'name', 'category_id', 'unit', 'selling_price', 'reorder_level', 'cost_price'],
        description: 'cost_price is the initial unit cost. If opening_quantity > 0, an opening stock movement is recorded.')]
    public function store(ProductRequest $request): ProductResource
    {
        $product = $this->products->create($request->validated(), $request->user());

        return new ProductResource($product->refresh()->load('category'));
    }

    #[UpdateOp('/products/{id}', 'Inventory', 'Update product details', fields: self::FIELDS,
        description: 'cost_price, opening_quantity and quantity_on_hand cannot be changed here; use stock movements.')]
    public function update(ProductRequest $request, Product $product): ProductResource
    {
        $product = $this->products->update($product, $request->validated());

        return new ProductResource($product->load('category'));
    }

    #[DeleteOp('/products/{id}', 'Inventory', 'Archive a product', description: '409 while stock is on hand.')]
    public function destroy(Product $product): Response
    {
        $this->products->delete($product);

        return response()->noContent();
    }
}
