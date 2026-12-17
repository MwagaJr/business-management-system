<?php

namespace App\Models;

use App\Enums\TransactionType;
use App\Models\Concerns\LogsBusinessActivity;
use Database\Factories\FinancialCategoryFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class FinancialCategory extends Model
{
    /** @use HasFactory<FinancialCategoryFactory> */
    use HasFactory, LogsBusinessActivity;

    protected $fillable = [
        'name',
        'type',
        'description',
        'color',
        'is_active',
    ];

    protected $attributes = [
        'color' => '#64748B',
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'type' => TransactionType::class,
            'is_active' => 'boolean',
        ];
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class, 'category_id');
    }

    public function scopeOfType(Builder $query, TransactionType $type): void
    {
        $query->where('type', $type->value);
    }

    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }
}
