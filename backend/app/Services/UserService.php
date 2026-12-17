<?php

namespace App\Services;

use App\Enums\SystemRole;
use App\Exceptions\BusinessRuleException;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;

/**
 * User administration with the safety rules from ADM-02:
 *  - nobody can delete, deactivate or change the roles of their own account;
 *  - only a Super Admin can grant the Super Admin role or modify a Super Admin;
 *  - the last active Super Admin can never be removed or deactivated.
 */
class UserService
{
    public function create(array $data, User $actor): User
    {
        $this->guardRoleAssignment($actor, $data['roles']);

        return DB::transaction(function () use ($data) {
            $user = User::create(Arr::only($data, ['name', 'email', 'phone', 'password']));
            $user->forceFill(['is_active' => $data['is_active'] ?? true, 'email_verified_at' => now()])->save();
            $user->syncRoles($data['roles']);
            $this->logRoles($user, [], $data['roles']);

            return $user;
        });
    }

    public function update(User $user, array $data, User $actor): User
    {
        $this->guardTarget($user, $actor);

        $currentRoles = $user->getRoleNames()->sort()->values()->all();
        $newRoles = collect($data['roles'])->sort()->values()->all();
        $rolesChanged = $currentRoles !== $newRoles;

        if ($rolesChanged) {
            if ($user->is($actor)) {
                throw new BusinessRuleException('You cannot change your own roles. Ask another administrator.', 'SELF_MODIFICATION');
            }
            $this->guardRoleAssignment($actor, $data['roles']);

            if (in_array(SystemRole::SuperAdmin->value, $currentRoles, true) && ! in_array(SystemRole::SuperAdmin->value, $newRoles, true)) {
                $this->guardLastSuperAdmin($user);
            }
        }

        if (array_key_exists('is_active', $data) && (bool) $data['is_active'] !== $user->is_active) {
            $this->setActive($user, (bool) $data['is_active'], $actor);
        }

        return DB::transaction(function () use ($user, $data, $rolesChanged, $currentRoles, $newRoles) {
            $user->fill(Arr::only($data, ['name', 'email', 'phone']));

            if (! empty($data['password'])) {
                $user->password = $data['password'];
            }

            $user->save();

            if ($rolesChanged) {
                $user->syncRoles($newRoles);
                $this->logRoles($user, $currentRoles, $newRoles);
            }

            return $user;
        });
    }

    /** ADM-01 / AUTH-06: deactivation immediately revokes API tokens and sessions. */
    public function setActive(User $user, bool $active, User $actor): User
    {
        if ($user->is($actor)) {
            throw new BusinessRuleException('You cannot deactivate your own account.', 'SELF_MODIFICATION');
        }
        $this->guardTarget($user, $actor);

        if (! $active && $user->hasRole(SystemRole::SuperAdmin->value)) {
            $this->guardLastSuperAdmin($user);
        }

        DB::transaction(function () use ($user, $active) {
            $user->forceFill(['is_active' => $active])->save();

            if (! $active) {
                $user->tokens()->delete();
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }
        });

        activity('user')->performedOn($user)->event($active ? 'activated' : 'deactivated')
            ->log(($active ? 'Activated' : 'Deactivated')." user {$user->email}");

        return $user;
    }

    /** Accounts that recorded business data are kept for the audit trail: deactivate them instead. */
    public function delete(User $user, User $actor): void
    {
        if ($user->is($actor)) {
            throw new BusinessRuleException('You cannot delete your own account.', 'SELF_MODIFICATION');
        }
        $this->guardTarget($user, $actor);

        if ($user->hasRole(SystemRole::SuperAdmin->value)) {
            $this->guardLastSuperAdmin($user);
        }

        if ($user->recordedTransactions()->withTrashed()->exists() || $user->stockMovements()->exists()) {
            throw new BusinessRuleException(
                'This user has recorded transactions or stock movements, which must stay attributable. Deactivate the account instead.',
                'USER_HAS_RECORDS',
            );
        }

        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();
            $user->syncRoles([]);
            $user->delete();
        });
    }

    /** @param list<string> $roles */
    private function guardRoleAssignment(User $actor, array $roles): void
    {
        if (in_array(SystemRole::SuperAdmin->value, $roles, true) && ! $actor->hasRole(SystemRole::SuperAdmin->value)) {
            throw new AuthorizationException('Only a Super Admin can grant the Super Admin role.');
        }
    }

    private function guardTarget(User $target, User $actor): void
    {
        if ($target->hasRole(SystemRole::SuperAdmin->value) && ! $actor->hasRole(SystemRole::SuperAdmin->value)) {
            throw new AuthorizationException('Only a Super Admin can modify a Super Admin account.');
        }
    }

    private function guardLastSuperAdmin(User $user): void
    {
        $others = User::role(SystemRole::SuperAdmin->value)->active()->whereKeyNot($user->id)->count();

        if ($others === 0) {
            throw new BusinessRuleException('This is the last active Super Admin. Assign the role to another user first.', 'LAST_SUPER_ADMIN');
        }
    }

    private function logRoles(User $user, array $old, array $new): void
    {
        activity('user')->performedOn($user)->event('roles_changed')
            ->withProperties(['old' => ['roles' => $old], 'attributes' => ['roles' => $new]])
            ->log("Roles of {$user->email} set to ".(implode(', ', $new) ?: 'none'));
    }
}
