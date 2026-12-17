<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\ChangePasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use OpenApi\Attributes as OA;

class AuthController extends Controller
{
    public function __construct(private readonly AuthService $auth) {}

    #[OA\Post(path: '/auth/login', summary: 'Log in', description: "From the SPA (a request with a session) this starts a cookie session.\nFrom API clients it returns a bearer token.", tags: ['Auth'], security: [],
        requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(required: ['email', 'password'], properties: [
            new OA\Property(property: 'email', type: 'string', example: 'admin@meridian.test'),
            new OA\Property(property: 'password', type: 'string', example: 'Password123!'),
            new OA\Property(property: 'device_name', type: 'string', example: 'swagger'),
        ])),
        responses: [
            new OA\Response(response: 200, description: 'Authenticated user (and token for API clients)'),
            new OA\Response(response: 403, ref: '#/components/responses/Forbidden'),
            new OA\Response(response: 422, ref: '#/components/responses/ValidationError'),
            new OA\Response(response: 429, description: 'Too many attempts'),
        ])]
    public function login(LoginRequest $request): JsonResponse
    {
        $user = $this->auth->verifyCredentials($request->string('email'), $request->string('password'));
        $user->load('roles', 'employee');
        $payload = ['user' => (new UserResource($user))->withPermissions()];

        if ($request->hasSession()) {
            $this->auth->startSession($request, $user, $request->boolean('remember'));
        } else {
            $payload['token'] = $this->auth->issueToken($request, $user, $request->input('device_name', 'api-client'));
            $payload['token_type'] = 'Bearer';
        }

        return response()->json($payload);
    }

    #[OA\Post(path: '/auth/logout', summary: 'Log out (ends the session or revokes the current token)', tags: ['Auth'],
        responses: [new OA\Response(response: 204, description: 'Logged out')])]
    public function logout(Request $request): Response
    {
        $this->auth->logout($request);

        return response()->noContent();
    }

    #[OA\Post(path: '/auth/register', summary: 'Self-register (when enabled in settings)', tags: ['Auth'], security: [],
        requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(required: ['name', 'email', 'password', 'password_confirmation'], properties: [
            new OA\Property(property: 'name', type: 'string'),
            new OA\Property(property: 'email', type: 'string'),
            new OA\Property(property: 'password', type: 'string'),
            new OA\Property(property: 'password_confirmation', type: 'string'),
        ])),
        responses: [
            new OA\Response(response: 201, description: 'Registered and logged in'),
            new OA\Response(response: 403, description: 'Registration disabled'),
            new OA\Response(response: 422, ref: '#/components/responses/ValidationError'),
        ])]
    public function register(RegisterRequest $request): JsonResponse
    {
        $user = $this->auth->register($request->validated());
        $user->load('roles', 'employee');
        $payload = ['user' => (new UserResource($user))->withPermissions()];

        if ($request->hasSession()) {
            $this->auth->startSession($request, $user);
        } else {
            $payload['token'] = $this->auth->issueToken($request, $user, 'api-client');
            $payload['token_type'] = 'Bearer';
        }

        return response()->json($payload, 201);
    }

    #[OA\Post(path: '/auth/forgot-password', summary: 'Email a password-reset link', description: 'Always responds 200, so the endpoint does not reveal which emails have accounts.', tags: ['Auth'], security: [],
        requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(properties: [new OA\Property(property: 'email', type: 'string')])),
        responses: [new OA\Response(response: 200, description: 'Accepted')])]
    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate(['email' => ['required', 'email']]);
        $this->auth->sendResetLink($request->string('email'));

        return response()->json(['message' => 'If an account exists for that email, a reset link has been sent.']);
    }

    #[OA\Post(path: '/auth/reset-password', summary: 'Set a new password with a reset token', tags: ['Auth'], security: [],
        requestBody: new OA\RequestBody(required: true, content: new OA\JsonContent(required: ['token', 'email', 'password', 'password_confirmation'], properties: [
            new OA\Property(property: 'token', type: 'string'),
            new OA\Property(property: 'email', type: 'string'),
            new OA\Property(property: 'password', type: 'string'),
            new OA\Property(property: 'password_confirmation', type: 'string'),
        ])),
        responses: [new OA\Response(response: 200, description: 'Password reset'), new OA\Response(response: 422, ref: '#/components/responses/ValidationError')])]
    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->auth->resetPassword($request->validated());

        return response()->json(['message' => 'Your password has been reset. You can now log in.']);
    }

    #[OA\Get(path: '/auth/me', summary: 'Current user with roles and flattened permissions', tags: ['Auth'],
        responses: [new OA\Response(response: 200, description: 'User'), new OA\Response(response: 401, ref: '#/components/responses/Unauthenticated')])]
    public function me(Request $request): UserResource
    {
        return (new UserResource($request->user()->load('roles', 'employee')))->withPermissions();
    }

    #[OA\Put(path: '/auth/me', summary: 'Update own profile', tags: ['Auth'],
        requestBody: new OA\RequestBody(content: new OA\JsonContent(properties: [
            new OA\Property(property: 'name', type: 'string'),
            new OA\Property(property: 'email', type: 'string'),
            new OA\Property(property: 'phone', type: 'string', nullable: true),
        ])),
        responses: [new OA\Response(response: 200, description: 'Updated user'), new OA\Response(response: 422, ref: '#/components/responses/ValidationError')])]
    public function updateProfile(UpdateProfileRequest $request): UserResource
    {
        /** @var User $user */
        $user = $request->user();
        $user->update($request->validated());

        return (new UserResource($user->load('roles', 'employee')))->withPermissions();
    }

    #[OA\Put(path: '/auth/me/password', summary: 'Change own password', tags: ['Auth'],
        requestBody: new OA\RequestBody(content: new OA\JsonContent(properties: [
            new OA\Property(property: 'current_password', type: 'string'),
            new OA\Property(property: 'password', type: 'string'),
            new OA\Property(property: 'password_confirmation', type: 'string'),
        ])),
        responses: [new OA\Response(response: 204, description: 'Changed'), new OA\Response(response: 422, ref: '#/components/responses/ValidationError')])]
    public function changePassword(ChangePasswordRequest $request): Response
    {
        $this->auth->changePassword($request->user(), $request->validated('password'));

        return response()->noContent();
    }
}
