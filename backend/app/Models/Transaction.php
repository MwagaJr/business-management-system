<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use App\Enums\TransactionType;
use App\Models\Concerns\HasReferenceNumber;
use App\Models\Concerns\LogsBusinessActivity;
use Database\Factories\TransactionFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;

class Transaction extends Model
{
    /** @use HasFactory<TransactionFactory> */
    use HasFactory, HasReferenceNumber, LogsBusinessActivity, SoftDeletes;

    /** recorded_by is set by TransactionService from the authenticated user, never from input. */
    protected $fillable = [
        'type',
        'category_id',
        'customer_id',
        'amount',
        'transaction_date',
        'payment_method',
        'payee',
        'description',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'type' => TransactionType::class,
            'payment_method' => PaymentMethod::class,
            'amount' => 'decimal:2',
            'transaction_date' => 'date',
        ];
    }

    public function referenceColumn(): string
    {
        return 'reference';
    }

    public function referenceSequence(): string
    {
        return 'transaction_reference_seq';
    }

    public function formatReference(int $next): string
    {
        $year = Carbon::parse($this->transaction_date ?? now())->year;

        return sprintf('TRX-%d-%06d', $year, $next);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(FinancialCategory::class, 'category_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function scopeIncome(Builder $query): void
    {
        $query->where('type', TransactionType::Income->value);
    }

    public function scopeExpense(Builder $query): void
    {
        $query->where('type', TransactionType::Expense->value);
    }

    /** Inclusive date range; either bound may be omitted. */
    public function scopeBetweenDates(Builder $query, ?string $from, ?string $to): void
    {
        $query
            ->when($from, fn (Builder $q) => $q->whereDate('transaction_date', '>=', $from))
            ->when($to, fn (Builder $q) => $q->whereDate('transaction_date', '<=', $to));
    }

    protected function activitySubjectLabel(): string
    {
        return (string) $this->reference;
    }
}
