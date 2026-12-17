<?php

namespace App\Exceptions;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Spatie\Permission\Exceptions\UnauthorizedException as PermissionDenied;
use Spatie\QueryBuilder\Exceptions\InvalidQuery;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Throwable;

/**
 * Renders every API error in one shape:
 *
 *   { "message": "Human readable", "code": "MACHINE_CODE", "errors": { field: [...] } }
 *
 * "errors" is only present for validation failures (422).
 */
class ApiExceptionRenderer
{
    public function __invoke(Throwable $e, Request $request): ?JsonResponse
    {
        if (! $request->is('api/*') && ! $request->expectsJson()) {
            return null; // let Laravel render non-API requests normally
        }

        return match (true) {
            $e instanceof ValidationException => $this->respond(422, 'VALIDATION_FAILED', $e->getMessage(), $e->errors()),
            $e instanceof AuthenticationException => $this->respond(401, 'UNAUTHENTICATED', 'Unauthenticated.'),
            $e instanceof AuthorizationException,
            $e instanceof AccessDeniedHttpException,
            $e instanceof PermissionDenied => $this->respond(403, 'FORBIDDEN', 'You do not have permission to perform this action.'),
            $e instanceof ModelNotFoundException,
            $e instanceof NotFoundHttpException => $this->respond(404, 'NOT_FOUND', $this->notFoundMessage($e)),
            $e instanceof MethodNotAllowedHttpException => $this->respond(405, 'METHOD_NOT_ALLOWED', 'Method not allowed.'),
            $e instanceof TokenMismatchException => $this->respond(419, 'CSRF_TOKEN_MISMATCH', 'Your session has expired. Please refresh and try again.'),
            $e instanceof ThrottleRequestsException => $this->respond(429, 'TOO_MANY_REQUESTS', 'Too many attempts. Please wait before trying again.', headers: $e->getHeaders()),
            $e instanceof InvalidQuery => $this->respond(400, 'INVALID_QUERY', $e->getMessage()),
            $e instanceof BusinessRuleException => $this->respond($e->status, $e->errorCode, $e->getMessage()),
            $e instanceof QueryException && $this->isConstraintViolation($e) => $this->constraintViolation($e),
            $e instanceof HttpExceptionInterface => $this->respond($e->getStatusCode(), 'HTTP_ERROR', $e->getMessage() ?: 'Request failed.', headers: $e->getHeaders()),
            default => $this->serverError($e),
        };
    }

    /** @param array<string, list<string>>|null $errors */
    private function respond(int $status, string $code, string $message, ?array $errors = null, array $headers = []): JsonResponse
    {
        $body = ['message' => $message, 'code' => $code];

        if ($errors !== null) {
            $body['errors'] = $errors;
        }

        return new JsonResponse($body, $status, $headers);
    }

    private function notFoundMessage(Throwable $e): string
    {
        $previous = $e->getPrevious();
        $model = $e instanceof ModelNotFoundException ? $e : ($previous instanceof ModelNotFoundException ? $previous : null);

        return $model
            ? str(class_basename($model->getModel()))->headline()->toString().' not found.'
            : 'Resource not found.';
    }

    /** 23503 foreign key, 23505 unique, 23514 check. */
    private function isConstraintViolation(QueryException $e): bool
    {
        return in_array($e->getCode(), ['23503', '23505', '23514'], true);
    }

    /**
     * Safety net: services validate business rules first, but if the database
     * rejects a write anyway, answer 409 instead of leaking SQL in a 500.
     */
    private function constraintViolation(QueryException $e): JsonResponse
    {
        Log::warning('Database constraint violation', ['code' => $e->getCode(), 'message' => $e->getMessage()]);

        return match ($e->getCode()) {
            '23503' => $this->respond(409, 'RECORD_IN_USE', 'This record is referenced by other records and cannot be changed or removed.'),
            '23505' => $this->respond(409, 'DUPLICATE_RECORD', 'A record with the same unique value already exists.'),
            default => $this->respond(409, 'CONSTRAINT_VIOLATION', 'The change violates a data integrity rule.'),
        };
    }

    private function serverError(Throwable $e): JsonResponse
    {
        report($e);

        return $this->respond(500, 'SERVER_ERROR', config('app.debug') ? $e->getMessage() : 'An unexpected error occurred.');
    }
}
