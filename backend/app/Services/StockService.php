<?php

namespace App\Services;

use App\Enums\StockMovementType;
use App\Exceptions\BusinessRuleException;
use App\Exceptions\InsufficientStockException;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use App\Support\Decimal;
use DateTimeInterface;
use Illuminate\Support\Facades\DB;

/**
 * The only writer of products.quantity_on_hand and products.cost_price.
 *
 * Every change is an append-only StockMovement recorded in the same DB
 * transaction as the product update, with the product row locked
 * (SELECT ... FOR UPDATE) so concurrent movements are serialized.
 */
class StockService
{
    /**
     * @param  int  $quantity  For directional types (purchase, sale, ...) a positive magnitude;
     *                         the sign is derived from the type. For 'adjustment' a signed delta.
     * @param  string|null  $unitCost  Required for opening/purchase; ignored otherwise (current cost is used).
     */
    public function record(
        Product $product,
        StockMovementType $type,
        int $quantity,
        User $user,
        ?string $unitCost = null,
        ?string $reference = null,
        ?string $notes = null,
        ?DateTimeInterface $occurredAt = null,
    ): StockMovement {
        $change = $this->signedChange($type, $quantity);

        if ($type->affectsAverageCost() && ($unitCost === null || bccomp($unitCost, '0', 4) < 0)) {
            throw new BusinessRuleException('A non-negative unit cost is required for opening stock and purchases.', 'UNIT_COST_REQUIRED', 422);
        }

        return DB::transaction(function () use ($product, $type, $change, $user, $unitCost, $reference, $notes, $occurredAt) {
            /** @var Product $locked */
            $locked = Product::query()->whereKey($product->getKey())->lockForUpdate()->firstOrFail();

            $onHand = $locked->quantity_on_hand;
            $newBalance = $onHand + $change;

            if ($newBalance < 0) {
                throw new InsufficientStockException($locked->sku, $onHand, abs($change));
            }

            $currentCost = (string) $locked->cost_price;

            if ($type->affectsAverageCost()) {
                $locked->cost_price = Decimal::weightedAverageCost($onHand, $currentCost, $change, $unitCost);
            }

            $locked->quantity_on_hand = $newBalance;
            $locked->save();

            $movement = StockMovement::create([
                'product_id' => $locked->id,
                'user_id' => $user->id,
                'type' => $type,
                'quantity_change' => $change,
                'balance_after' => $newBalance,
                // Inbound purchases carry their own cost; everything else is valued at current average cost.
                'unit_cost' => $type->affectsAverageCost() ? $unitCost : $currentCost,
                'reference' => $reference,
                'notes' => $notes,
                'created_at' => $occurredAt ?? now(),
            ]);

            activity('stock')
                ->performedOn($locked)
                ->causedBy($user)
                ->event($type->value)
                ->withProperties([
                    'sku' => $locked->sku,
                    'quantity_change' => $change,
                    'balance_after' => $newBalance,
                    'reference' => $reference,
                ])
                ->log(sprintf('%s: %+d %s of %s', $type->label(), $change, $locked->unit, $locked->sku));

            // Keep the caller's instance in sync with the locked row.
            $product->setRawAttributes($locked->getAttributes(), true);

            return $movement;
        });
    }

    private function signedChange(StockMovementType $type, int $quantity): int
    {
        if ($quantity === 0) {
            throw new BusinessRuleException('Quantity must not be zero.', 'INVALID_QUANTITY', 422);
        }

        $direction = $type->direction();

        if ($direction === 0) {
            return $quantity;
        }

        if ($quantity < 0) {
            throw new BusinessRuleException("Quantity for a {$type->value} must be positive.", 'INVALID_QUANTITY', 422);
        }

        return $direction * $quantity;
    }
}
