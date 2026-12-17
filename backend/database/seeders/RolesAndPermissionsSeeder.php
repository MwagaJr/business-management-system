<?php

namespace Database\Seeders;

use App\Enums\Permission;
use App\Enums\SystemRole;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission as PermissionModel;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Idempotent: safe to re-run after adding permissions to the catalog.
 *
 * - Every permission in App\Enums\Permission is created.
 * - Super Admin and Administrator always receive the full catalog.
 * - Other system roles receive their defaults only when first created,
 *   so customisations made by administrators are preserved on re-run.
 */
class RolesAndPermissionsSeeder extends Seeder
{
    public function run(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $guard = config('auth.defaults.guard');

        foreach (Permission::cases() as $permission) {
            PermissionModel::findOrCreate($permission->value, $guard);
        }

        foreach (SystemRole::cases() as $systemRole) {
            $role = Role::query()->firstOrCreate(['name' => $systemRole->value, 'guard_name' => $guard]);

            $alwaysFull = in_array($systemRole, [SystemRole::SuperAdmin, SystemRole::Administrator], true);

            if ($alwaysFull || $role->wasRecentlyCreated) {
                $role->syncPermissions(array_map(fn (Permission $p) => $p->value, $systemRole->permissions()));
            }
        }

        $registrar->forgetCachedPermissions();
    }
}
