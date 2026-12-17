<?php

namespace App\Services;

use App\Exceptions\BusinessRuleException;
use App\Models\User;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthService
{
    public function __construct(private readonly SettingsService $settings) {}

    /**
     * Verify credentials and refuse deactivated accounts.
     *
     * The same generic message is used for an unknown email and a wrong password,
     * so the endpoint cannot be used to discover which emails have accounts.
     */
    public function verifyCredentials(string $email, string $password): User
    {
        $user = User::query()->where('email', mb_strtolower(trim($email)))->first();

        if (! $user || ! Hash::check($password, $user->password)) {
            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }

        if (! $user->is_active) {
            throw new BusinessRuleException('Your account has been deactivated. Contact an administrator.', 'ACCOUNT_DEACTIVATED', 403);
        }

        return $user;
    }

    /** SPA login: establishes a session cookie (Sanctum stateful authentication). */
    public function startSession(Request $request, User $user, bool $remember = false): void
    {
        Auth::guard('web')->login($user, $remember);
        $request->session()->regenerate();
        $this->recordLogin($request, $user);
    }

    /** API-client login: issues a personal access token. */
    public function issueToken(Request $request, User $user, string $deviceName): string
    {
        $this->recordLogin($request, $user);

        return $user->createToken($deviceName)->plainTextToken;
    }

    public function logout(Request $request): void
    {
        $user = $request->user();
        $token = $user?->currentAccessToken();

        // A database token means an API client; a TransientToken means a cookie session.
        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        } elseif ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        if ($user) {
            activity('auth')->causedBy($user)->event('logout')->log('Logged out');
        }
    }

    /** AUTH-03: self-registration, if enabled in settings. */
    public function register(array $data): User
    {
        if (! $this->settings->get('allow_registration')) {
            throw new BusinessRuleException('Self-registration is disabled. Ask an administrator for an account.', 'REGISTRATION_DISABLED', 403);
        }

        return DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
            ]);
            $user->assignRole($this->settings->get('default_role'));

            return $user;
        });
    }

    /** Always succeeds from the caller's point of view (no account enumeration). */
    public function sendResetLink(string $email): void
    {
        $user = User::query()->where('email', mb_strtolower(trim($email)))->first();

        if ($user?->is_active) {
            Password::broker()->sendResetLink(['email' => $user->email]);
        }
    }

    public function resetPassword(array $data): void
    {
        $status = Password::broker()->reset(
            [...$data, 'email' => mb_strtolower(trim($data['email']))],
            function (User $user, string $password) {
                $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
                // A reset invalidates every existing API token.
                $user->tokens()->delete();
                event(new PasswordReset($user));
                activity('auth')->causedBy($user)->event('password_reset')->log('Reset password via email link');
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }
    }

    public function changePassword(User $user, string $newPassword): void
    {
        $user->forceFill(['password' => $newPassword])->save();

        // Sign out other API clients; the current session/token stays valid.
        $token = $user->currentAccessToken();
        $currentId = $token instanceof PersonalAccessToken ? $token->id : null;
        $user->tokens()->when($currentId, fn ($q) => $q->where('id', '!=', $currentId))->delete();

        activity('auth')->causedBy($user)->event('password_changed')->log('Changed password');
    }

    private function recordLogin(Request $request, User $user): void
    {
        $user->forceFill(['last_login_at' => now(), 'last_login_ip' => $request->ip()])->saveQuietly();

        activity('auth')->causedBy($user)->event('login')->log('Logged in');
    }
}
