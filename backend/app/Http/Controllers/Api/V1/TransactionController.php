<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\TransactionRequest;
use App\Http\Resources\TransactionResource;
use App\Models\Transaction;
use App\OpenApi\CreateOp;
use App\OpenApi\DeleteOp;
use App\OpenApi\ListOp;
use App\OpenApi\ShowOp;
use App\OpenApi\UpdateOp;
use App\Queries\FinancialSummaryQuery;
use App\Services\TransactionService;
use App\Support\Filters;
use App\Support\Period;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use OpenApi\Attributes as OA;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class TransactionController extends Controller
{
    private const FIELDS = [
        'type' => 'string', 'category_id' => 'integer', 'customer_id' => 'integer', 'amount' => 'number',
        'transaction_date' => 'date', 'payment_method' => 'string', 'payee' => 'string', 'description' => 'string', 'notes' => 'string',
    ];

    public function __construct(
        private readonly TransactionService $transactions,
        private readonly FinancialSummaryQuery $summary,
    ) {}

    #[ListOp('/transactions', 'Finance', 'Transaction history',
        filters: ['type', 'category_id', 'customer_id', 'payment_method', 'date_from', 'date_to', 'amount_min', 'amount_max'],
        sorts: ['transaction_date', 'amount', 'reference', 'created_at'],
        description: 'filter[search] matches reference, description and payee.')]
    public function index(Request $request): AnonymousResourceCollection
    {
        $transactions = QueryBuilder::for(Transaction::class)
            ->with('category', 'customer', 'recorder')
            ->allowedFilters([
                AllowedFilter::callback('search', function (Builder $q, $value) {
                    $like = '%'.addcslashes(is_array($value) ? implode(',', $value) : $value, '%_\\').'%';
                    $q->where(fn (Builder $w) => $w->where('reference', 'ILIKE', $like)
                        ->orWhere('description', 'ILIKE', $like)
                        ->orWhere('payee', 'ILIKE', $like));
                }),
                AllowedFilter::exact('type'),
                AllowedFilter::exact('category_id'),
                AllowedFilter::exact('customer_id'),
                AllowedFilter::exact('payment_method'),
                Filters::dateFrom('date_from', 'transaction_date'),
                Filters::dateTo('date_to', 'transaction_date'),
                Filters::min('amount_min', 'amount'),
                Filters::max('amount_max', 'amount'),
            ])
            ->allowedSorts(['transaction_date', 'amount', 'reference', 'created_at'])
            ->defaultSort('-transaction_date', '-id')
            ->paginate($this->perPage($request))
            ->withQueryString();

        return TransactionResource::collection($transactions);
    }

    #[OA\Get(path: '/transactions/summary', summary: 'Financial summary for a date range', tags: ['Finance'],
        description: 'Totals, margin, per-category breakdown and a day/week/month series (FIN-06, FIN-07).',
        parameters: [
            new OA\Parameter(name: 'from', in: 'query', required: true, schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(name: 'to', in: 'query', required: true, schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(name: 'group_by', in: 'query', schema: new OA\Schema(type: 'string', enum: ['day', 'week', 'month'], default: 'month')),
        ],
        responses: [new OA\Response(response: 200, description: 'Summary'), new OA\Response(response: 422, ref: '#/components/responses/ValidationError')])]
    public function summary(Request $request): JsonResponse
    {
        $data = $request->validate([
            'from' => ['required', 'date'],
            'to' => ['required', 'date', 'after_or_equal:from'],
            'group_by' => ['sometimes', Rule::in(FinancialSummaryQuery::GROUPINGS)],
        ]);

        $period = Period::between($data['from'], $data['to']);
        [$from, $to] = [$period->from->toDateString(), $period->to->toDateString()];
        $previous = $this->summary->totals($period->previousFrom->toDateString(), $period->previousTo->toDateString());
        $totals = $this->summary->totals($from, $to);

        return response()->json([
            'period' => $period->toArray(),
            'totals' => $totals,
            'previous' => $previous,
            'change' => [
                'income' => FinancialSummaryQuery::change($totals['income'], $previous['income']),
                'expense' => FinancialSummaryQuery::change($totals['expense'], $previous['expense']),
                'net' => FinancialSummaryQuery::change($totals['net'], $previous['net']),
            ],
            'by_category' => $this->summary->byCategory($from, $to),
            'series' => $this->summary->series($from, $to, $data['group_by'] ?? 'month'),
        ]);
    }

    #[ShowOp('/transactions/{id}', 'Finance', 'Show a transaction')]
    public function show(Transaction $transaction): TransactionResource
    {
        return new TransactionResource($transaction->load('category', 'customer', 'recorder'));
    }

    #[CreateOp('/transactions', 'Finance', 'Record income or an expense', fields: self::FIELDS,
        required: ['type', 'category_id', 'amount', 'transaction_date', 'payment_method', 'description'],
        description: 'The category must be active and of the same type. reference (TRX-YYYY-000001) and recorded_by are set by the server.')]
    public function store(TransactionRequest $request): TransactionResource
    {
        $transaction = $this->transactions->create($request->validated(), $request->user());

        return new TransactionResource($transaction->load('category', 'customer', 'recorder'));
    }

    #[UpdateOp('/transactions/{id}', 'Finance', 'Update a transaction', fields: self::FIELDS)]
    public function update(TransactionRequest $request, Transaction $transaction): TransactionResource
    {
        $transaction = $this->transactions->update($transaction, $request->validated());

        return new TransactionResource($transaction->load('category', 'customer', 'recorder'));
    }

    #[DeleteOp('/transactions/{id}', 'Finance', 'Void (soft-delete) a transaction', description: 'Voided transactions are excluded from all totals.')]
    public function destroy(Transaction $transaction): Response
    {
        $this->transactions->delete($transaction);

        return response()->noContent();
    }
}
