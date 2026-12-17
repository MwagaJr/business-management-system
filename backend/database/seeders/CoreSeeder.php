<?php

namespace Database\Seeders;

use App\Enums\SystemRole;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Minimum data for a real (non-demo) installation:
 *   php artisan db:seed --class=CoreSeeder
 *
 * Creates roles/permissions and, if ADMIN_EMAIL and ADMIN_PASSWORD are set,
 * an initial Super Admin account.
 */
class CoreSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(RolesAndPermissionsSeeder::class);

        $email = env('ADMIN_EMAIL');
        $password = env('ADMIN_PASSWORD');

        if (! $email || ! $password) {
            $this->command?->warn('ADMIN_EMAIL / ADMIN_PASSWORD not set: no initial administrator created.');

            return;
        }

        $user = User::query()->firstOrCreate(
            ['email' => mb_strtolower($email)],
            ['name' => env('ADMIN_NAME', 'System Administrator'), 'password' => $password],
        );
        $user->forceFill(['is_active' => true, 'email_verified_at' => now()])->save();
        $user->assignRole(SystemRole::SuperAdmin->value);

        $this->command?->info("Super Admin ready: {$user->email}");
    }
}
