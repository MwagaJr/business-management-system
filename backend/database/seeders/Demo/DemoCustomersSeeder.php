<?php

namespace Database\Seeders\Demo;

use App\Enums\CustomerStatus;
use App\Enums\CustomerType;
use App\Models\Customer;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * ~120 customers: mostly businesses (B2B), some individuals, plus leads that
 * have not purchased yet. created_at is spread over two years so the
 * "new customers per month" report has a real trend.
 */
class DemoCustomersSeeder extends Seeder
{
    private const COMPANIES = 88;

    private const INDIVIDUALS = 32;

    /** @var array<string, true> */
    private array $usedNames = [];

    public function run(): void
    {
        for ($i = 0; $i < self::COMPANIES; $i++) {
            $this->createCustomer(CustomerType::Company);
        }

        for ($i = 0; $i < self::INDIVIDUALS; $i++) {
            $this->createCustomer(CustomerType::Individual);
        }
    }

    private function createCustomer(CustomerType $type): void
    {
        $contact = fake()->name();
        [$country, $city, $region, $postal] = $this->location();

        $status = fake()->randomElement([
            ...array_fill(0, 15, CustomerStatus::Active),
            CustomerStatus::Inactive, CustomerStatus::Inactive,
            CustomerStatus::Lead, CustomerStatus::Lead, CustomerStatus::Lead,
        ]);

        // Leads were captured recently; established customers up to two years ago.
        $createdAt = $status === CustomerStatus::Lead
            ? Carbon::instance(fake()->dateTimeBetween('-75 days', '-1 day'))
            : Carbon::instance(fake()->dateTimeBetween('-24 months', '-20 days'));

        $attributes = [
            'type' => $type,
            'name' => $contact,
            'phone' => $country === 'US' ? fake()->numerify('+1 (###) ###-####') : fake()->numerify('+44 20 #### ####'),
            'address_line1' => fake()->streetAddress(),
            'address_line2' => fake()->boolean(25) ? fake()->secondaryAddress() : null,
            'city' => $city,
            'region' => $region,
            'postal_code' => $postal,
            'country' => $country,
            'status' => $status,
        ];

        if ($type === CustomerType::Company) {
            $company = $this->companyName();
            $domain = Str::slug(Str::before($company, ' ')).'-'.Str::slug(Str::after($company, ' ')).'.test';

            $attributes += [
                'company_name' => $company,
                'tax_number' => fake()->numerify('##-#######'),
                'email' => Str::lower(Str::ascii(Str::before($contact, ' '))).'@'.$domain,
                'website' => 'https://www.'.$domain,
                'notes' => fake()->boolean(30) ? fake()->randomElement([
                    'Prefers delivery before 10am.',
                    'Net-30 payment terms approved.',
                    'Annual hardware refresh in Q3.',
                    'Requires PO number on every invoice.',
                    'Key account: quarterly business review.',
                ]) : null,
            ];
        } else {
            $attributes['email'] = Str::lower(Str::ascii(str_replace(' ', '.', preg_replace('/[^A-Za-z ]/', '', $contact)))).fake()->numberBetween(1, 99).'@example.com';
        }

        $customer = new Customer($attributes);
        $customer->created_at = $createdAt;
        $customer->updated_at = $createdAt;
        $customer->save();
    }

    private function companyName(): string
    {
        do {
            $name = fake()->lastName().' '.fake()->randomElement(DemoCatalog::BUSINESS_SUFFIXES);
        } while (isset($this->usedNames[$name]));

        $this->usedNames[$name] = true;

        return $name;
    }

    /** @return array{0: string, 1: string, 2: string, 3: string} [country, city, region, postal] */
    private function location(): array
    {
        $roll = fake()->numberBetween(1, 100);

        if ($roll > 90) {
            $country = $roll > 96 ? 'GB' : 'CA';
            [$city, $region, $postal] = fake()->randomElement(DemoCatalog::INTERNATIONAL_CITIES[$country]);

            return [$country, $city, $region, $postal];
        }

        // Pacific Northwest focus, as a regional distributor would have.
        [$city, $region, $zipPrefix] = fake()->randomElement([
            ['Portland', 'OR', '972'], ['Portland', 'OR', '972'], ['Beaverton', 'OR', '970'],
            ['Salem', 'OR', '973'], ['Eugene', 'OR', '974'], ['Seattle', 'WA', '981'],
            ['Seattle', 'WA', '981'], ['Tacoma', 'WA', '984'], ['Vancouver', 'WA', '986'],
            ['Boise', 'ID', '837'], ['Sacramento', 'CA', '958'], ['San Francisco', 'CA', '941'],
        ]);

        return ['US', $city, $region, $zipPrefix.fake()->numerify('##')];
    }
}
