<?php

namespace App\Queries;

use App\Support\Decimal;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

/**
 * Financial aggregates computed in PostgreSQL.
 *
 * All money values are returned as strings with 2 decimals; soft-deleted
 * transactions are always excluded (FIN-08). Date bounds are inclusive.
 */
class FinancialSummaryQuery
{
    public const GROUPINGS = ['day', 'week', 'month'];

    /**
     * @return array{income: string, expense: string, net: string, margin: ?string, transactions: int}
     */
    public function totals(string $from, string $to): array
    {
        $row = DB::selectOne(<<<'SQL'
            SELECT
                COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0)::numeric(16,2)  AS income,
                COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0)::numeric(16,2) AS expense,
                COUNT(*) AS transactions
            FROM transactions
            WHERE deleted_at IS NULL AND transaction_date BETWEEN ? AND ?
        SQL, [$from, $to]);

        return [
            'income' => $row->income,
            'expense' => $row->expense,
            'net' => bcsub($row->income, $row->expense, 2),
            'margin' => self::margin($row->income, $row->expense),
            'transactions' => (int) $row->transactions,
        ];
    }

    /**
     * Totals per category with share of its type's total.
     *
     * @return list<array{id: int, name: string, type: string, color: string, total: string, count: int, share: string}>
     */
    public function byCategory(string $from, string $to, ?string $type = null): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT c.id, c.name, c.type, c.color,
                   SUM(t.amount)::numeric(16,2) AS total,
                   COUNT(*) AS count,
                   ROUND(100 * SUM(t.amount) / NULLIF(SUM(SUM(t.amount)) OVER (PARTITION BY c.type), 0), 1) AS share
            FROM transactions t
            JOIN financial_categories c ON c.id = t.category_id
            WHERE t.deleted_at IS NULL
              AND t.transaction_date BETWEEN ? AND ?
              AND (?::text IS NULL OR c.type = ?)
            GROUP BY c.id, c.name, c.type, c.color
            ORDER BY c.type DESC, total DESC
        SQL, [$from, $to, $type, $type]);

        return array_map(fn ($r) => [
            'id' => (int) $r->id,
            'name' => $r->name,
            'type' => $r->type,
            'color' => $r->color,
            'total' => $r->total,
            'count' => (int) $r->count,
            'share' => (string) $r->share,
        ], $rows);
    }

    /**
     * Income/expense/net per day, week or month. Every bucket in the range is
     * returned, including empty ones, so charts have a continuous axis.
     *
     * @return list<array{period: string, income: string, expense: string, net: string}>
     */
    public function series(string $from, string $to, string $groupBy = 'month'): array
    {
        if (! in_array($groupBy, self::GROUPINGS, true)) {
            throw new InvalidArgumentException("Unsupported grouping [{$groupBy}].");
        }

        // $groupBy is allow-listed above, so interpolating it is safe.
        $rows = DB::select(<<<SQL
            SELECT to_char(b.bucket, 'YYYY-MM-DD') AS period,
                   COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'income'), 0)::numeric(16,2)  AS income,
                   COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'expense'), 0)::numeric(16,2) AS expense
            FROM generate_series(date_trunc('{$groupBy}', ?::date), date_trunc('{$groupBy}', ?::date), interval '1 {$groupBy}') AS b(bucket)
            LEFT JOIN transactions t
                   ON date_trunc('{$groupBy}', t.transaction_date) = b.bucket
                  AND t.deleted_at IS NULL
                  AND t.transaction_date BETWEEN ? AND ?
            GROUP BY b.bucket
            ORDER BY b.bucket
        SQL, [$from, $to, $from, $to]);

        return array_map(fn ($r) => [
            'period' => $r->period,
            'income' => $r->income,
            'expense' => $r->expense,
            'net' => bcsub($r->income, $r->expense, 2),
        ], $rows);
    }

    /**
     * Top customers by income in the range.
     *
     * @return list<array{id: int, customer_number: string, name: string, revenue: string, transactions: int}>
     */
    public function topCustomers(string $from, string $to, int $limit = 5): array
    {
        $rows = DB::select(<<<'SQL'
            SELECT c.id, c.customer_number,
                   COALESCE(CASE WHEN c.type = 'company' THEN c.company_name END, c.name) AS name,
                   SUM(t.amount)::numeric(16,2) AS revenue,
                   COUNT(*) AS transactions
            FROM transactions t
            JOIN customers c ON c.id = t.customer_id
            WHERE t.deleted_at IS NULL AND t.type = 'income'
              AND t.transaction_date BETWEEN ? AND ?
            GROUP BY c.id
            ORDER BY revenue DESC
            LIMIT ?
        SQL, [$from, $to, $limit]);

        return array_map(fn ($r) => [
            'id' => (int) $r->id,
            'customer_number' => $r->customer_number,
            'name' => $r->name,
            'revenue' => $r->revenue,
            'transactions' => (int) $r->transactions,
        ], $rows);
    }

    /** Net profit margin in percent (1 dp), or null when there is no income. */
    public static function margin(string $income, string $expense): ?string
    {
        if (bccomp($income, '0', 2) === 0) {
            return null;
        }

        $percent = bcdiv(bcmul(bcsub($income, $expense, 2), '100', 4), $income, 4);

        return Decimal::round($percent, 1);
    }

    /** Percentage change from $previous to $current (1 dp), or null when $previous is zero. */
    public static function change(string $current, string $previous): ?string
    {
        if (bccomp($previous, '0', 2) === 0) {
            return null;
        }

        $percent = bcdiv(bcmul(bcsub($current, $previous, 4), '100', 4), self::abs($previous), 4);

        return Decimal::round($percent, 1);
    }

    private static function abs(string $value): string
    {
        return ltrim($value, '-');
    }
}
