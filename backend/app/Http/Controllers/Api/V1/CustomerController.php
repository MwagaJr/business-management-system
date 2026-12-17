<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Customer\CustomerRequest;
use App\Http\Resources\CustomerResource;
use App\Http\Resources\TransactionResource;
use App\Models\Customer;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Support\Filters;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class CustomerController extends Controller
{
    private const FIELDS = [
        'type' => 'string', 'name' => 'string', 'company_name' => 'string', 'tax_number' => 'string', 'email' => 'string',
        'phone' => 'string', 'website' => 'string', 'address_line1' => 'string', 'address_line2' => 'string',
        'city' => 'string', 'region' => 'string', 'postal_code' => 'string', 'country' => 'string',
        'status' => 'string', 'notes' => 'string',
    ];

    #[ListOp('/customers', 'Customers', 'Search and filter customers (with revenue statistics)',
        filters: ['type', 'status', 'country'],
        sorts: ['name', 'company_name', 'customer_number', 'created_at', 'lifetime_revenue', 'last_transaction_date'])]
    public function index(Request $request): AnonymousResourceCollection
    {
        $customers = QueryBuilder::for(Customer::class)
            ->withRevenueStats()
            ->allowedFilters([
                Filters::search(),
                AllowedFilter::exact('type'),
                AllowedFilter::exact('status'),
                AllowedFilter::exact('country'),
            ])
            ->allowedSorts(['name', 'company_name', 'customer_number', 'created_at', 'lifetime_revenue', 'last_transaction_date'])
            ->defaultSort('-created_at')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return CustomerResource::collection($customers);
    }

    #[ShowOp('/customers/{id}', 'Customers', 'Customer profile with lifetime revenue')]
    public function show(Customer $customer): CustomerResource
    {
        return new CustomerResource(Customer::query()->withRevenueStats()->findOrFail($customer->id));
    }

    #[CreateOp('/customers', 'Customers', 'Register a customer', fields: self::FIELDS, required: ['type', 'name', 'status'],
        description: 'customer_number is generated (CUS-00001). company_name is required when type = company.')]
    public function store(CustomerRequest $request): JsonResponse
    {
        $customer = Customer::create($request->validated());

        return (new CustomerResource(Customer::query()->withRevenueStats()->findOrFail($customer->id)))
            ->response()->setStatusCode(201);
    }

    #[UpdateOp('/customers/{id}', 'Customers', 'Update a customer', fields: self::FIELDS)]
    public function update(CustomerRequest $request, Customer $customer): CustomerResource
    {
        $customer->update($request->validated());

        return new CustomerResource(Customer::query()->withRevenueStats()->findOrFail($customer->id));
    }

    #[DeleteOp('/customers/{id}', 'Customers', 'Archive (soft-delete) a customer', description: 'Transaction history is kept.')]
    public function destroy(Customer $customer): Response
    {
        $customer->delete();

        return response()->noContent();
    }

    #[ListOp('/customers/{id}/transactions', 'Customers', 'Customer transaction history', filters: ['type'], sorts: ['transaction_date', 'amount'], search: false,
        description: 'Requires customers.view and transactions.view.')]
    public function transactions(Request $request, Customer $customer): AnonymousResourceCollection
    {
        $transactions = QueryBuilder::for($customer->transactions()->with('category', 'recorder'))
            ->allowedFilters([AllowedFilter::exact('type')])
            ->allowedSorts(['transaction_date', 'amount'])
            ->defaultSort('-transaction_date', '-id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return TransactionResource::collection($transactions);
    }
}
