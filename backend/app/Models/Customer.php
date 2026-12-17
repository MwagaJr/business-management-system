<?php

namespace App\Models;

use App\Enums\CustomerStatus;
use App\Enums\CustomerType;
use App\Enums\TransactionType;
use App\Models\Concerns\HasReferenceNumber;
use App\Models\Concerns\LogsBusinessActivity;
use Database\Factories\CustomerFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends Model
{
    /** @use HasFactory<CustomerFactory> */
    use HasFactory, HasReferenceNumber, LogsBusinessActivity, SoftDeletes;

    protected $fillable = [
        'type',
        'name',
        'company_name',
        'tax_number',
        'email',
        'phone',
        'website',
        'address_line1',
        'address_line2',
        'city',
        'region',
        'postal_code',
        'country',
        'status',
        'notes',
    ];

    protected $attributes = [
        'status' => 'active',
    ];

    protected function casts(): array
    {
        return [
            'type' => CustomerType::class,
            'status' => CustomerStatus::class,
        ];
    }

    public function referenceColumn(): string
    {
        return 'customer_number';
    }

    public function referenceSequence(): string
    {
        return 'customer_number_seq';
    }

    public function formatReference(int $next): string
    {
        return sprintf('CUS-%05d', $next);
    }

    protected function email(): Attribute
    {
        return Attribute::set(fn (?string $value) => blank($value) ? null : mb_strtolower(trim($value)));
    }

    protected function country(): Attribute
    {
        return Attribute::set(fn (?string $value) => blank($value) ? null : mb_strtoupper(trim($value)));
    }

    /** Company name for companies, person name for individuals. */
    protected function displayName(): Attribute
    {
        return Attribute::get(fn () => $this->type === CustomerType::Company && $this->company_name
            ? $this->company_name
            : $this->name);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }

    /** Income transactions only: what the customer has paid us. */
    public function payments(): HasMany
    {
        return $this->transactions()->where('type', TransactionType::Income->value);
    }

    /** Adds lifetime_revenue, transactions_count and last_transaction_date (computed in SQL). */
    public function scopeWithRevenueStats(Builder $query): void
    {
        $query->withSum('payments as lifetime_revenue', 'amount')
            ->withCount('transactions')
            ->withMax('transactions as last_transaction_date', 'transaction_date');
    }

    public function scopeSearch(Builder $query, string $term): void
    {
        $like = '%'.addcslashes(trim($term), '%_\\').'%';

        $query->where(function (Builder $q) use ($like) {
            $q->where('name', 'ILIKE', $like)
                ->orWhere('company_name', 'ILIKE', $like)
                ->orWhere('email', 'ILIKE', $like)
                ->orWhere('phone', 'ILIKE', $like)
                ->orWhere('customer_number', 'ILIKE', $like);
        });
    }

    protected function activitySubjectLabel(): string
    {
        return (string) ($this->company_name ?: $this->name);
    }
}
