<?php

namespace Database\Factories;

use App\Enums\CustomerStatus;
use App\Enums\CustomerType;
use App\Models\Customer;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Customer>
 */
class CustomerFactory extends Factory
{
    public function definition(): array
    {
        return [
            'type' => CustomerType::Individual,
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'phone' => fake()->numerify('+1 (###) ###-####'),
            'address_line1' => fake()->streetAddress(),
            'city' => fake()->city(),
            'region' => fake()->stateAbbr(),
            'postal_code' => fake()->postcode(),
            'country' => 'US',
            'status' => CustomerStatus::Active,
        ];
    }

    public function company(): static
    {
        return $this->state(function () {
            $company = fake()->company();

            return [
                'type' => CustomerType::Company,
                'company_name' => $company,
                'tax_number' => fake()->numerify('##-#######'),
                'website' => 'https://'.str($company)->slug().'.example.com',
            ];
        });
    }

    public function status(CustomerStatus $status): static
    {
        return $this->state(fn () => ['status' => $status]);
    }
}
