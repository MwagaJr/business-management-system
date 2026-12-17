<?php

namespace App\Models;

use App\Models\Concerns\LogsBusinessActivity;
use Database\Factories\ProductFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    /** @use HasFactory<ProductFactory> */
    use HasFactory, LogsBusinessActivity, SoftDeletes;

    /**
     * quantity_on_hand and cost_price are NOT fillable: they change only through
     * StockService, which keeps them consistent with the stock_movements ledger.
     */
    protected $fillable = [
        'sku',
        'name',
        'description',
        'category_id',
        'unit',
        'selling_price',
        'reorder_level',
        'is_active',
    ];

    protected $attributes = [
        'unit' => 'pcs',
        'cost_price' => 0,
        'quantity_on_hand' => 0,
        'reorder_level' => 0,
        'is_active' => true,
    ];

    protected function casts(): array
    {
        return [
            'cost_price' => 'decimal:4',
            'selling_price' => 'decimal:2',
            'quantity_on_hand' => 'integer',
            'reorder_level' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    protected function sku(): Attribute
    {
        return Attribute::set(fn (string $value) => mb_strtoupper(trim($value)));
    }

    protected function isLowStock(): Attribute
    {
        return Attribute::get(fn () => $this->quantity_on_hand <= $this->reorder_level);
    }

    /** Value of stock on hand at weighted average cost, as a 2-dp string. */
    protected function stockValue(): Attribute
    {
        return Attribute::get(fn () => bcmul((string) $this->quantity_on_hand, (string) $this->cost_price, 2));
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(ProductCategory::class, 'category_id');
    }

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function scopeLowStock(Builder $query): void
    {
        $query->whereColumn('quantity_on_hand', '<=', 'reorder_level');
    }

    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    public function scopeSearch(Builder $query, string $term): void
    {
        $like = '%'.addcslashes(trim($term), '%_\\').'%';

        $query->where(fn (Builder $q) => $q->where('name', 'ILIKE', $like)->orWhere('sku', 'ILIKE', $like));
    }
}
