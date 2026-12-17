<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum StockMovementType: string
{
    use HasOptions;

    case Opening = 'opening';
    case Purchase = 'purchase';
    case Sale = 'sale';
    case Return = 'return';
    case Adjustment = 'adjustment';
    case Damage = 'damage';

    /**
     * Required sign of quantity_change: 1 = must increase stock, -1 = must decrease, 0 = either.
     * Mirrored by the stock_movements_direction CHECK constraint.
     */
    public function direction(): int
    {
        return match ($this) {
            self::Opening, self::Purchase, self::Return => 1,
            self::Sale, self::Damage => -1,
            self::Adjustment => 0,
        };
    }

    /** Movements that bring in stock at a known unit cost and so update the weighted average cost. */
    public function affectsAverageCost(): bool
    {
        return $this === self::Purchase || $this === self::Opening;
    }
}
