<?php

use App\Enums\StockMovementType as Type;
use App\Exceptions\BusinessRuleException;
use App\Exceptions\InsufficientStockException;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Illuminate\Database\Eloquent\Model;

beforeEach(function () {
    $this->service = app(StockService::class);
    $this->user = User::factory()->create();
    $this->product = Product::factory()->create(['cost_price' => 0]);
});

it('records a purchase, increases stock and sets the cost', function () {
    $movement = $this->service->record($this->product, Type::Purchase, 10, $this->user, unitCost: '5.00', reference: 'PO-1');

    expect($this->product->quantity_on_hand)->toBe(10)
        ->and((string) $this->product->fresh()->cost_price)->toBe('5.0000')
        ->and($movement->quantity_change)->toBe(10)
        ->and($movement->balance_after)->toBe(10)
        ->and($movement->reference)->toBe('PO-1');
});

it('updates cost with the weighted average on subsequent purchases', function () {
    $this->service->record($this->product, Type::Purchase, 10, $this->user, unitCost: '5.00');
    $this->service->record($this->product, Type::Purchase, 30, $this->user, unitCost: '7.00');

    expect((string) $this->product->fresh()->cost_price)->toBe('6.5000')
        ->and($this->product->fresh()->stock_value)->toBe('260.00');
});

it('records sales at current average cost without changing it', function () {
    $this->service->record($this->product, Type::Purchase, 20, $this->user, unitCost: '4.00');

    $sale = $this->service->record($this->product, Type::Sale, 5, $this->user);

    expect($sale->quantity_change)->toBe(-5)
        ->and($sale->balance_after)->toBe(15)
        ->and((string) $sale->unit_cost)->toBe('4.0000')
        ->and((string) $this->product->fresh()->cost_price)->toBe('4.0000');
});

it('refuses to take stock below zero and leaves everything unchanged', function () {
    $this->service->record($this->product, Type::Purchase, 3, $this->user, unitCost: '1.00');

    expect(fn () => $this->service->record($this->product, Type::Sale, 4, $this->user))
        ->toThrow(InsufficientStockException::class);

    expect($this->product->fresh()->quantity_on_hand)->toBe(3)
        ->and(StockMovement::count())->toBe(1);
});

it('applies signed adjustments in either direction', function () {
    $this->service->record($this->product, Type::Purchase, 10, $this->user, unitCost: '1.00');

    $this->service->record($this->product, Type::Adjustment, -3, $this->user);
    $this->service->record($this->product, Type::Adjustment, 1, $this->user);

    expect($this->product->fresh()->quantity_on_hand)->toBe(8);
});

it('rejects invalid quantities and missing purchase costs', function (Type $type, int $qty, ?string $cost) {
    expect(fn () => $this->service->record($this->product, $type, $qty, $this->user, unitCost: $cost))
        ->toThrow(BusinessRuleException::class);
})->with([
    'zero' => [Type::Adjustment, 0, null],
    'negative purchase' => [Type::Purchase, -5, '1.00'],
    'purchase without cost' => [Type::Purchase, 5, null],
    'negative sale magnitude' => [Type::Sale, -1, null],
]);

it('keeps quantity on hand equal to the sum of the ledger', function () {
    $this->service->record($this->product, Type::Opening, 50, $this->user, unitCost: '2.00');
    $this->service->record($this->product, Type::Sale, 12, $this->user);
    $this->service->record($this->product, Type::Return, 2, $this->user);
    $this->service->record($this->product, Type::Damage, 1, $this->user);
    $this->service->record($this->product, Type::Purchase, 25, $this->user, unitCost: '2.40');
    $this->service->record($this->product, Type::Adjustment, -4, $this->user);

    $ledger = StockMovement::where('product_id', $this->product->id)->orderBy('id')->get();

    expect($this->product->fresh()->quantity_on_hand)->toBe((int) $ledger->sum('quantity_change'))
        ->and($ledger->last()->balance_after)->toBe(60);

    // Each balance equals the previous balance plus the change.
    $ledger->reduce(function (int $previous, StockMovement $m) {
        expect($m->balance_after)->toBe($previous + $m->quantity_change);

        return $m->balance_after;
    }, 0);
});

it('makes the ledger immutable', function () {
    $movement = $this->service->record($this->product, Type::Purchase, 1, $this->user, unitCost: '1.00');

    expect(fn () => $movement->update(['notes' => 'edited']))->toThrow(LogicException::class)
        ->and(fn () => $movement->delete())->toThrow(LogicException::class);
});

it('does not allow stock or cost to be mass-assigned on products', function () {
    $attributes = [
        'sku' => 'test-1',
        'name' => 'Test',
        'category_id' => $this->product->category_id,
        'selling_price' => 10,
        'quantity_on_hand' => 999,
        'cost_price' => 1,
    ];

    // Outside production the attempt fails loudly...
    expect(fn () => Product::create($attributes))->toThrow(MassAssignmentException::class, 'quantity_on_hand, cost_price');

    // ...and in production the guarded fields are silently dropped.
    Model::preventSilentlyDiscardingAttributes(false);
    try {
        $product = Product::create($attributes);
    } finally {
        Model::preventSilentlyDiscardingAttributes();
    }

    expect($product->fresh()->quantity_on_hand)->toBe(0)
        ->and($product->sku)->toBe('TEST-1');
});
