<?php

namespace App\Console\Commands;

use App\Models\User;
use Database\Seeders\CoreSeeder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Console\Command;

/**
 * Seeds a new database exactly once, so container start-up can run it on every boot.
 *
 * Core mode creates roles, permissions and (with ADMIN_EMAIL / ADMIN_PASSWORD) a first
 * Super Admin. Demo mode loads the full demonstration dataset instead.
 */
class InstallCommand extends Command
{
    protected $signature = 'meridian:install {--demo : Load the demonstration dataset instead of the core data}';

    protected $description = 'Seed a new database once (does nothing when users already exist)';

    public function handle(): int
    {
        if (User::query()->exists()) {
            $this->components->info('The database already has users: nothing to seed.');

            return self::SUCCESS;
        }

        $demo = (bool) $this->option('demo');
        $this->components->info($demo
            ? 'Loading the demonstration dataset (about a minute)...'
            : 'Seeding roles and permissions...');

        return $this->call('db:seed', [
            '--class' => $demo ? DatabaseSeeder::class : CoreSeeder::class,
            '--force' => true,
        ]);
    }
}
