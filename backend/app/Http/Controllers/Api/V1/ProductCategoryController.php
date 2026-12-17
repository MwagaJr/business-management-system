<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\BusinessRuleException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\ProductCategoryRequest;
use App\Http\Resources\ProductCategoryResource;
use App\Models\ProductCategory;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Spatie\QueryBuilder\QueryBuilder;

class ProductCategoryController extends Controller
{
    #[ListOp('/product-categories', 'Inventory', 'List product categories', sorts: ['name', 'products_count'], search: false)]
    public function index(Request $request): AnonymousResourceCollection
    {
        $categories = QueryBuilder::for(ProductCategory::class)
            ->withCount('products')
            ->allowedSorts(['name', 'products_count'])
            ->defaultSort('name')
            ->paginate($this->perPage($request, 100))
            ->withQueryString();

        return ProductCategoryResource::collection($categories);
    }

    #[ShowOp('/product-categories/{id}', 'Inventory', 'Show a product category')]
    public function show(ProductCategory $productCategory): ProductCategoryResource
    {
        return new ProductCategoryResource($productCategory->loadCount('products'));
    }

    #[CreateOp('/product-categories', 'Inventory', 'Create a product category', fields: ['name' => 'string', 'description' => 'string'], required: ['name'])]
    public function store(ProductCategoryRequest $request): ProductCategoryResource
    {
        return new ProductCategoryResource(ProductCategory::create($request->validated())->loadCount('products'));
    }

    #[UpdateOp('/product-categories/{id}', 'Inventory', 'Rename a product category', fields: ['name' => 'string', 'description' => 'string'])]
    public function update(ProductCategoryRequest $request, ProductCategory $productCategory): ProductCategoryResource
    {
        $productCategory->update($request->validated());

        return new ProductCategoryResource($productCategory->loadCount('products'));
    }

    #[DeleteOp('/product-categories/{id}', 'Inventory', 'Delete an empty product category')]
    public function destroy(ProductCategory $productCategory): Response
    {
        $count = $productCategory->products()->withTrashed()->count();

        if ($count > 0) {
            throw new BusinessRuleException("This category contains {$count} product(s). Move them to another category first.", 'CATEGORY_IN_USE');
        }

        $productCategory->delete();

        return response()->noContent();
    }
}
