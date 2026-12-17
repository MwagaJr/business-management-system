<?php

use App\Enums\SystemRole;
use App\Models\User;
use App\Services\SettingsService;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;

beforeEach(fn () => seedRoles());

function makeUser(array $attributes = [], SystemRole $role = SystemRole::FinanceManager): User
{
    return User::factory()->withRole($role)->create(['email' => 'pat@example.test', 'password' => 'Secret123!', ...$attributes]);
}

describe('login', function () {
    it('issues a bearer token to API clients with roles and permissions', function () {
        makeUser();

        $response = $this->postJson('/api/v1/auth/login', ['email' => 'PAT@example.test', 'password' => 'Secret123!', 'device_name' => 'tests'])
            ->assertOk()
            ->assertJsonPath('token_type', 'Bearer')
            ->assertJsonPath('user.email', 'pat@example.test')
            ->assertJsonPath('user.roles', [SystemRole::FinanceManager->value]);

        expect($response->json('user.permissions'))->toContain('transactions.create')->not->toContain('users.view');

        $this->withToken($response->json('token'))->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('email', 'pat@example.test');
    });

    it('starts a cookie session for the SPA instead of returning a token', function () {
        makeUser();

        $this->withHeader('Referer', 'http://localhost:4200')
            ->postJson('/api/v1/auth/login', ['email' => 'pat@example.test', 'password' => 'Secret123!'])
            ->assertOk()
            ->assertJsonMissingPath('token');

        $this->assertAuthenticatedAs(User::firstWhere('email', 'pat@example.test'), 'web');
    });

    it('records the login time and IP and writes an audit entry', function () {
        $user = makeUser();

        $this->postJson('/api/v1/auth/login', ['email' => 'pat@example.test', 'password' => 'Secret123!'])->assertOk();

        expect($user->fresh()->last_login_at)->not->toBeNull()
            ->and($user->fresh()->last_login_ip)->toBe('127.0.0.1');
        $this->assertDatabaseHas('activity_log', ['log_name' => 'auth', 'event' => 'login', 'causer_id' => $user->id]);
    });

    it('rejects wrong credentials with the same message as unknown emails', function () {
        makeUser();

        $wrongPassword = $this->postJson('/api/v1/auth/login', ['email' => 'pat@example.test', 'password' => 'nope']);
        $unknownEmail = $this->postJson('/api/v1/auth/login', ['email' => 'nobody@example.test', 'password' => 'nope']);

        expectApiError($wrongPassword, 422, 'VALIDATION_FAILED');
        expect($wrongPassword->json('errors.email'))->toBe($unknownEmail->json('errors.email'));
    });

    it('refuses deactivated accounts', function () {
        makeUser()->forceFill(['is_active' => false])->save();

        expectApiError($this->postJson('/api/v1/auth/login', ['email' => 'pat@example.test', 'password' => 'Secret123!']), 403, 'ACCOUNT_DEACTIVATED');
    });

    it('throttles repeated attempts (5 per minute)', function () {
        makeUser();

        foreach (range(1, 5) as $_) {
            $this->postJson('/api/v1/auth/login', ['email' => 'pat@example.test', 'password' => 'wrong'])->assertStatus(422);
        }

        expectApiError($this->postJson('/api/v1/auth/login', ['email' => 'pat@example.test', 'password' => 'Secret123!']), 429, 'TOO_MANY_REQUESTS');
    });

    it('validates the payload', function () {
        expectApiError($this->postJson('/api/v1/auth/login', []), 422, 'VALIDATION_FAILED')
            ->assertJsonValidationErrors(['email', 'password']);
    });
});

describe('session lifecycle', function () {
    it('revokes the token on logout', function () {
        $user = makeUser();
        $token = $user->createToken('tests')->plainTextToken;

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertNoContent();

        expect($user->tokens()->count())->toBe(0);
    });

    it('returns 401 in the standard error shape without authentication', function () {
        expectApiError($this->getJson('/api/v1/auth/me'), 401, 'UNAUTHENTICATED');
    });

    it('blocks a user deactivated after logging in and revokes their token', function () {
        $user = makeUser();
        $token = $user->createToken('tests')->plainTextToken;
        $user->forceFill(['is_active' => false])->save();

        expectApiError($this->withToken($token)->getJson('/api/v1/auth/me'), 403, 'ACCOUNT_DEACTIVATED');
        expect($user->tokens()->count())->toBe(0);
    });
});

describe('registration', function () {
    it('registers a user with the default role when enabled', function () {
        $this->postJson('/api/v1/auth/register', [
            'name' => 'New Person',
            'email' => 'New.Person@Example.test',
            'password' => 'Str0ngPass!',
            'password_confirmation' => 'Str0ngPass!',
        ])->assertCreated()->assertJsonPath('user.roles', [SystemRole::Viewer->value])->assertJsonStructure(['token']);

        expect(User::firstWhere('email', 'new.person@example.test'))->not->toBeNull();
    });

    it('is refused when registration is disabled in settings', function () {
        app(SettingsService::class)->update(['allow_registration' => false]);

        expectApiError($this->postJson('/api/v1/auth/register', [
            'name' => 'X', 'email' => 'x@example.test', 'password' => 'Str0ngPass!', 'password_confirmation' => 'Str0ngPass!',
        ]), 403, 'REGISTRATION_DISABLED');
    });

    it('enforces password strength, confirmation and unique emails', function () {
        makeUser();

        $this->postJson('/api/v1/auth/register', [
            'name' => 'X', 'email' => 'pat@example.test', 'password' => 'weak', 'password_confirmation' => 'different',
        ])->assertStatus(422)->assertJsonValidationErrors(['email', 'password']);
    });
});

describe('password reset', function () {
    it('emails a reset link to an existing user', function () {
        Notification::fake();
        $user = makeUser();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'pat@example.test'])->assertOk();

        Notification::assertSentTo($user, ResetPassword::class, function (ResetPassword $n) use ($user) {
            return str_starts_with($n->toMail($user)->actionUrl, config('app.frontend_url').'/reset-password?token=');
        });
    });

    it('gives the same answer for unknown emails and sends nothing', function () {
        Notification::fake();

        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'nobody@example.test'])
            ->assertOk()->assertJsonPath('message', 'If an account exists for that email, a reset link has been sent.');

        Notification::assertNothingSent();
    });

    it('resets the password with a valid token and revokes API tokens', function () {
        $user = makeUser();
        $user->createToken('old-device');
        $token = Password::broker()->createToken($user);

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => $token, 'email' => 'pat@example.test', 'password' => 'N3wPassword!', 'password_confirmation' => 'N3wPassword!',
        ])->assertOk();

        expect(Hash::check('N3wPassword!', $user->fresh()->password))->toBeTrue()
            ->and($user->tokens()->count())->toBe(0);
    });

    it('rejects an invalid token', function () {
        makeUser();

        $this->postJson('/api/v1/auth/reset-password', [
            'token' => 'invalid', 'email' => 'pat@example.test', 'password' => 'N3wPassword!', 'password_confirmation' => 'N3wPassword!',
        ])->assertStatus(422)->assertJsonValidationErrors('email');
    });
});

describe('own profile', function () {
    it('updates name, email and phone', function () {
        actingAsRole(SystemRole::Viewer);

        $this->putJson('/api/v1/auth/me', ['name' => 'Renamed', 'email' => 'RENAMED@example.test', 'phone' => '+1 555 0100'])
            ->assertOk()->assertJsonPath('name', 'Renamed')->assertJsonPath('email', 'renamed@example.test');
    });

    it('changes the password only with the correct current password', function () {
        $user = actingAsRole(SystemRole::Viewer, ['password' => 'Current123!']);

        $this->putJson('/api/v1/auth/me/password', ['current_password' => 'wrong', 'password' => 'Another123!', 'password_confirmation' => 'Another123!'])
            ->assertStatus(422)->assertJsonValidationErrors('current_password');

        $this->putJson('/api/v1/auth/me/password', ['current_password' => 'Current123!', 'password' => 'Another123!', 'password_confirmation' => 'Another123!'])
            ->assertNoContent();

        expect(Hash::check('Another123!', $user->fresh()->password))->toBeTrue();
    });
});
