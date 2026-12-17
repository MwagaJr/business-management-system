<?php

use App\Exceptions\ApiExceptionRenderer;
use App\Exceptions\BusinessRuleException;
use App\Http\Middleware\EnsureUserIsActive;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // Sanctum SPA authentication: requests from SANCTUM_STATEFUL_DOMAINS get session + CSRF.
        $middleware->statefulApi();

        // Behind a reverse proxy (the Docker Nginx, or a TLS-terminating host Nginx), trust its
        // X-Forwarded-* headers so client IPs (rate limits) and HTTPS URLs are right.
        // TRUSTED_PROXIES: "*" (the connecting proxy) or a comma-separated list of IPs/CIDRs.
        if ($proxies = env('TRUSTED_PROXIES')) {
            $middleware->trustProxies(at: $proxies === '*' ? '*' : array_map('trim', explode(',', $proxies)));
        }

        $middleware->alias([
            'permission' => PermissionMiddleware::class,
            'role' => RoleMiddleware::class,
            'active' => EnsureUserIsActive::class,
        ]);

        // Check the account and permission before resolving route models, so users without
        // access get 403 and cannot probe which record IDs exist (404).
        $middleware->prependToPriorityList(SubstituteBindings::class, EnsureUserIsActive::class);
        $middleware->prependToPriorityList(SubstituteBindings::class, PermissionMiddleware::class);

        // API clients never get redirected to a login page.
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->render(new ApiExceptionRenderer);

        // Validation and business-rule outcomes are expected, not errors worth reporting.
        $exceptions->dontReport([BusinessRuleException::class]);
    })->create();
