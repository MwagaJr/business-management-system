<?php

namespace App\Http\Controllers\Api\V1;

use App\Exceptions\BusinessRuleException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\FinancialCategoryRequest;
use App\Http\Resources\FinancialCategoryResource;
use App\Models\FinancialCategory;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Support\Filters;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class FinancialCategoryController extends Controller
{
    private const FIELDS = ['name' => 'string', 'type' => 'string', 'description' => 'string', 'color' => 'string', 'is_active' => 'boolean'];

    #[ListOp('/financial-categories', 'Finance', 'List income and expense categories', filters: ['type', 'is_active'], sorts: ['name', 'type', 'transactions_count'], search: false)]
    public function index(Request $request): AnonymousResourceCollection
    {
        $categories = QueryBuilder::for(FinancialCategory::class)
            ->withCount('transactions')
            ->allowedFilters([AllowedFilter::exact('type'), Filters::boolean('is_active')])
            ->allowedSorts(['name', 'type', 'transactions_count'])
            ->defaultSort('type', 'name')
            ->paginate($this->perPage($request, 100))
            ->withQueryString();

        return FinancialCategoryResource::collection($categories);
    }

    #[ShowOp('/financial-categories/{id}', 'Finance', 'Show a category')]
    public function show(FinancialCategory $financialCategory): FinancialCategoryResource
    {
        return new FinancialCategoryResource($financialCategory->loadCount('transactions'));
    }

    #[CreateOp('/financial-categories', 'Finance', 'Create a category', fields: self::FIELDS, required: ['name', 'type'])]
    public function store(FinancialCategoryRequest $request): FinancialCategoryResource
    {
        return new FinancialCategoryResource(FinancialCategory::create($request->validated())->loadCount('transactions'));
    }

    #[UpdateOp('/financial-categories/{id}', 'Finance', 'Update a category', fields: self::FIELDS,
        description: 'The type of a category that has transactions cannot be changed (409).')]
    public function update(FinancialCategoryRequest $request, FinancialCategory $financialCategory): FinancialCategoryResource
    {
        $data = $request->validated();

        if ($data['type'] !== $financialCategory->type->value && $this->usage($financialCategory) > 0) {
            throw new BusinessRuleException('This category already has transactions, so its type cannot be changed. Create a new category instead.', 'CATEGORY_IN_USE');
        }

        $financialCategory->update($data);

        return new FinancialCategoryResource($financialCategory->loadCount('transactions'));
    }

    #[DeleteOp('/financial-categories/{id}', 'Finance', 'Delete an unused category', description: 'Categories with transactions return 409; deactivate them instead.')]
    public function destroy(FinancialCategory $financialCategory): Response
    {
        if (($count = $this->usage($financialCategory)) > 0) {
            throw new BusinessRuleException("This category is used by {$count} transaction(s). Deactivate it instead of deleting it.", 'CATEGORY_IN_USE');
        }

        $financialCategory->delete();

        return response()->noContent();
    }

    /** Includes soft-deleted transactions, which still reference the category. */
    private function usage(FinancialCategory $category): int
    {
        return DB::table('transactions')->where('category_id', $category->id)->count();
    }
}
