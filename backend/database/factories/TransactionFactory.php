<?php

namespace Database\Factories;

use App\Enums\PaymentMethod;
use App\Enums\TransactionType;
use App\Models\FinancialCategory;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Transaction>
 *
 * Defaults to an income transaction. Use ->expense() for an expense; the
 * category is created with the matching type so the composite FK holds.
 */
class TransactionFactory extends Factory
{
    public function definition(): array
    {
        return [
            'type' => TransactionType::Income,
            'category_id' => FinancialCategory::factory()->income(),
            'recorded_by' => User::factory(),
            'amount' => fake()->randomFloat(2, 50, 5000),
            'transaction_date' => fake()->dateTimeBetween('-6 months', 'now')->format('Y-m-d'),
            'payment_method' => fake()->randomElement(PaymentMethod::cases()),
            'description' => fake()->sentence(4),
        ];
    }

    public function income(): static
    {
        return $this->state(fn () => [
            'type' => TransactionType::Income,
            'category_id' => FinancialCategory::factory()->income(),
        ]);
    }

    public function expense(): static
    {
        return $this->state(fn () => [
            'type' => TransactionType::Expense,
            'category_id' => FinancialCategory::factory()->expense(),
            'payee' => fake()->company(),
        ]);
    }

    public function inCategory(FinancialCategory $category): static
    {
        return $this->state(fn () => [
            'type' => $category->type,
            'category_id' => $category->id,
        ]);
    }

    public function on(string $date): static
    {
        return $this->state(fn () => ['transaction_date' => $date]);
    }

    public function amount(string|float $amount): static
    {
        return $this->state(fn () => ['amount' => $amount]);
    }
}
