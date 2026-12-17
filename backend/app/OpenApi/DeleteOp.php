<?php

namespace App\OpenApi;

use Attribute;
use OpenApi\Attributes as OA;

#[Attribute(Attribute::TARGET_METHOD)]
final class DeleteOp extends OA\Delete
{
    public function __construct(string $path, string $tag, string $summary, ?string $description = null)
    {
        parent::__construct(
            path: $path,
            summary: $summary,
            description: $description,
            tags: [$tag],
            parameters: [Op::idParam()],
            responses: [new OA\Response(response: 204, description: 'Deleted'), ...Op::errors(401, 403, 404, 409)],
        );
    }
}
