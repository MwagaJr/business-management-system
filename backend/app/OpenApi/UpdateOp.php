<?php

namespace App\OpenApi;

use Attribute;
use OpenApi\Attributes as OA;

#[Attribute(Attribute::TARGET_METHOD)]
final class UpdateOp extends OA\Put
{
    /** @param array<string, string> $fields */
    public function __construct(string $path, string $tag, string $summary, array $fields = [], ?string $description = null)
    {
        parent::__construct(
            path: $path,
            summary: $summary,
            description: $description,
            tags: [$tag],
            parameters: [Op::idParam()],
            requestBody: $fields ? Op::body($fields) : null,
            responses: [new OA\Response(response: 200, description: 'Updated'), ...Op::errors(401, 403, 404, 409, 422)],
        );
    }
}
