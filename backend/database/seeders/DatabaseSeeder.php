<?php

namespace Database\Seeders;

use Database\Seeders\Demo\DemoActivityLogSeeder;
use Database\Seeders\Demo\DemoCustomersSeeder;
use Database\Seeders\Demo\DemoOrganizationSeeder;
use Database\Seeders\Demo\DemoProductsSeeder;
use Database\Seeders\Demo\DemoTradingHistorySeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Full demonstration dataset:
 *   php artisan migrate:fresh --seed
 *
 * For a production installation without demo data use CoreSeeder instead.
 */
class DatabaseSeeder extends Seeder
{
    /** Fixed seed: the same data (and therefore the same screenshots) on every run. */
    public const RANDOM_SEED = 20261212;

    public function run(): void
    {
        fake()->seed(self::RANDOM_SEED);
        mt_srand(self::RANDOM_SEED);

        // Historic demo rows are not user actions; DemoTradingHistorySeeder writes a realistic recent log at the end.
        activity()->disableLogging();

        $this->call(RolesAndPermissionsSeeder::class);

        DB::transaction(function () {
            $this->call([
                DemoOrganizationSeeder::class,   // settings, departments, employees, demo users
                DemoCustomersSeeder::class,
                DemoProductsSeeder::class,       // financial + product categories, products
                DemoTradingHistorySeeder::class, // 12 months of sales, purchases, payroll, overheads
            ]);
        });

        activity()->enableLogging();

        $this->call(DemoActivityLogSeeder::class);
    }
}
