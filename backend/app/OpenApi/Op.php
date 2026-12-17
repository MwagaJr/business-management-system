<?php

namespace App\OpenApi;

use OpenApi\Attributes as OA;

/**
 * Helpers for the compact OpenAPI operation attributes (ListOp, ShowOp, CreateOp, UpdateOp, DeleteOp),
 * which expand into full swagger-php operations so controllers stay readable.
 */
final class Op
{
    /** @return list<OA\Response> */
    public static function errors(int ...$codes): array
    {
        $map = [401 => 'Unauthenticated', 403 => 'Forbidden', 404 => 'NotFound', 409 => 'Conflict', 422 => 'ValidationError'];

        return array_map(fn (int $code) => new OA\Response(response: $code, ref: '#/components/responses/'.$map[$code]), $codes);
    }

    /**
     * @param  array<string, string>  $fields  name => type (string|integer|number|boolean|date|array)
     * @param  list<string>  $required
     */
    public static function body(array $fields, array $required = []): OA\RequestBody
    {
        $properties = [];

        foreach ($fields as $name => $type) {
            $properties[] = match ($type) {
                'date' => new OA\Property(property: $name, type: 'string', format: 'date'),
                'array' => new OA\Property(property: $name, type: 'array', items: new OA\Items(type: 'string')),
                default => new OA\Property(property: $name, type: $type),
            };
        }

        return new OA\RequestBody(required: true, content: new OA\JsonContent(required: $required ?: null, properties: $properties));
    }

    public static function idParam(): OA\Parameter
    {
        return new OA\Parameter(ref: '#/components/parameters/id');
    }
}
