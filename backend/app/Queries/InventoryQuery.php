<?php

namespace App\Queries;

use Illuminate\Support\Facades\DB;

/**
 * Inventory aggregates (INV-07) computed in PostgreSQL.
 * Stock is valued at weighted average cost; archived products are excluded.
 */
class InventoryQuery
{
    /** @return array{products: int, units: int, value: string, low_stock: int, out_of_stock: int} */
    public function totals(): array
    {
        $row = DB::selectOne(<<<'SQL'
            SELECT COUNT(*) AS products,
                   COALESCE(SUM(quantity_on_hand), 0) AS units,
                   COALESCE(SUM(quantity_on_hand * cost_price), 0)::numeric(16,2) AS value,
                   COUNT(*) FILTER (WHERE quantity_on_hand <= reorder_level AND is_active) AS low_stock,
                   COUNT(*) FILTER (WHERE quantity_on_hand = 0 AND is_active) AS out_of_stock
            FROM products
            WHERE deleted_at IS NULL
        SQL);

        return [
            'products' => (int) $row->products,
            'units' => (int) $row->units,
            'value' => $row->value,
            'low_stock' => (int) $row->low_stock,
            'out_of_stock' => (int) $row->out_of_stock,
        ];
    }

    /** @return list<array{id: int, name: string, products: int, units: int, value: string, share: string}> */
    public function valuationByCategory(): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT c.id, c.name,
                   COUNT(p.id) AS products,
                   COALESCE(SUM(p.quantity_on_hand), 0) AS units,
                   COALESCE(SUM(p.quantity_on_hand * p.cost_price), 0)::numeric(16,2) AS value,
                   COALESCE(ROUND(100 * SUM(p.quantity_on_hand * p.cost_price)
                       / NULLIF(SUM(SUM(p.quantity_on_hand * p.cost_price)) OVER (), 0), 1), 0) AS share
            FROM product_categories c
            LEFT JOIN products p ON p.category_id = c.id AND p.deleted_at IS NULL
            GROUP BY c.id, c.name
            ORDER BY value DESC
        SQL);

        return array_map(fn ($r) => [
            'id' => (int) $r->id,
            'name' => $r->name,
            'products' => (int) $r->products,
            'units' => (int) $r->units,
            'value' => $r->value,
            'share' => (string) $r->share,
        ], $rows);
    }

    /**
     * Movement totals per type for a date range.
     *
     * @return list<array{type: string, movements: int, units: int, value: string}>
     */
    public function movementSummary(string $from, string $to): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT type,
                   COUNT(*) AS movements,
                   SUM(quantity_change) AS units,
                   COALESCE(SUM(ABS(quantity_change) * unit_cost), 0)::numeric(16,2) AS value
            FROM stock_movements
            WHERE created_at >= ?::date AND created_at < (?::date + 1)
            GROUP BY type
            ORDER BY movements DESC
        SQL, [$from, $to]);

        return array_map(fn ($r) => [
            'type' => $r->type,
            'movements' => (int) $r->movements,
            'units' => (int) $r->units,
            'value' => $r->value,
        ], $rows);
    }
}
