<?php

namespace App\OpenApi;

use OpenApi\Attributes as OA;

/**
 * Shared OpenAPI definitions. Endpoint docs live on the controller methods.
 * Generated with: php artisan l5-swagger:generate  →  /api/documentation
 */
#[OA\OpenApi(
    info: new OA\Info(
        version: '1.0.0',
        title: 'Meridian BMS API',
        description: "REST API for the Meridian Business Management System.\n\n"
            .'**Authentication.** Call `POST /auth/login` with a `device_name` to receive a bearer token, '
            ."then click **Authorize** and paste it. The Angular SPA uses Sanctum cookie sessions instead.\n\n"
            .'**Conventions.** Lists are paginated (`page`, `per_page` ≤ 100), filtered with `filter[field]=value` '
            ."and sorted with `sort=field` or `sort=-field` (descending). Money values are strings with 2 decimals.\n\n"
            ."**Errors** always look like `{ \"message\": \"...\", \"code\": \"MACHINE_CODE\", \"errors\": {...} }`.\n\n"
            .'Demo accounts (password `Password123!`): superadmin@, admin@, finance@, hr@, sales@, inventory@ and viewer@meridian.test.',
    ),
    servers: [new OA\Server(url: '/api/v1', description: 'API v1')],
    security: [['bearerAuth' => []]],
    tags: [
        new OA\Tag(name: 'Auth'),
        new OA\Tag(name: 'Dashboard'),
        new OA\Tag(name: 'Departments'),
        new OA\Tag(name: 'Employees'),
        new OA\Tag(name: 'Customers'),
        new OA\Tag(name: 'Finance'),
        new OA\Tag(name: 'Inventory'),
        new OA\Tag(name: 'Reports'),
        new OA\Tag(name: 'Administration'),
        new OA\Tag(name: 'System'),
    ],
    components: new OA\Components(
        responses: [
            new OA\Response(response: 'Unauthenticated', description: 'Not logged in', content: new OA\JsonContent(ref: '#/components/schemas/Error')),
            new OA\Response(response: 'Forbidden', description: 'Missing permission or deactivated account', content: new OA\JsonContent(ref: '#/components/schemas/Error')),
            new OA\Response(response: 'NotFound', description: 'Resource not found', content: new OA\JsonContent(ref: '#/components/schemas/Error')),
            new OA\Response(response: 'Conflict', description: 'Business rule violation (e.g. record in use)', content: new OA\JsonContent(ref: '#/components/schemas/Error')),
            new OA\Response(response: 'ValidationError', description: 'Validation failed', content: new OA\JsonContent(ref: '#/components/schemas/ValidationError')),
            new OA\Response(response: 'NoContent', description: 'Done, no content'),
        ],
        schemas: [
            new OA\Schema(schema: 'Error', properties: [
                new OA\Property(property: 'message', type: 'string', example: 'You do not have permission to perform this action.'),
                new OA\Property(property: 'code', type: 'string', example: 'FORBIDDEN'),
            ]),
            new OA\Schema(schema: 'ValidationError', properties: [
                new OA\Property(property: 'message', type: 'string', example: 'The email field is required.'),
                new OA\Property(property: 'code', type: 'string', example: 'VALIDATION_FAILED'),
                new OA\Property(property: 'errors', type: 'object', example: ['email' => ['The email field is required.']]),
            ]),
            new OA\Schema(schema: 'PaginationMeta', properties: [
                new OA\Property(property: 'current_page', type: 'integer'),
                new OA\Property(property: 'last_page', type: 'integer'),
                new OA\Property(property: 'per_page', type: 'integer'),
                new OA\Property(property: 'total', type: 'integer'),
            ]),
        ],
        parameters: [
            new OA\Parameter(parameter: 'page', name: 'page', in: 'query', schema: new OA\Schema(type: 'integer', default: 1)),
            new OA\Parameter(parameter: 'per_page', name: 'per_page', in: 'query', schema: new OA\Schema(type: 'integer', default: 25, maximum: 100)),
            new OA\Parameter(parameter: 'sort', name: 'sort', in: 'query', description: 'Field name; prefix with - for descending', schema: new OA\Schema(type: 'string')),
            new OA\Parameter(parameter: 'search', name: 'filter[search]', in: 'query', description: 'Free-text search', schema: new OA\Schema(type: 'string')),
            new OA\Parameter(parameter: 'id', name: 'id', in: 'path', required: true, schema: new OA\Schema(type: 'integer')),
            new OA\Parameter(parameter: 'date_from', name: 'from', in: 'query', schema: new OA\Schema(type: 'string', format: 'date')),
            new OA\Parameter(parameter: 'date_to', name: 'to', in: 'query', schema: new OA\Schema(type: 'string', format: 'date')),
        ],
        securitySchemes: [
            new OA\SecurityScheme(securityScheme: 'bearerAuth', type: 'http', scheme: 'bearer', description: 'Token from POST /auth/login'),
        ],
    ),
)]
final class ApiSpec {}
