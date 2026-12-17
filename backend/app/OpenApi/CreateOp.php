<?php

namespace App\OpenApi;

use Attribute;
use OpenApi\Attributes as OA;

#[Attribute(Attribute::TARGET_METHOD)]
final class CreateOp extends OA\Post
{
    /**
     * @param  array<string, string>  $fields
     * @param  list<string>  $required
     */
    public function __construct(string $path, string $tag, string $summary, array $fields = [], array $required = [], ?string $description = null, int $status = 201)
    {
        parent::__construct(
            path: $path,
            summary: $summary,
            description: $description,
            tags: [$tag],
            parameters: str_contains($path, '{id}') ? [Op::idParam()] : [],
            requestBody: $fields ? Op::body($fields, $required) : null,
            responses: [new OA\Response(response: $status, description: 'Created'), ...Op::errors(401, 403, 409, 422)],
        );
    }
}
