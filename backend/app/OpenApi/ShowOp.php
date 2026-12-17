<?php

namespace App\OpenApi;

use Attribute;
use OpenApi\Attributes as OA;

#[Attribute(Attribute::TARGET_METHOD)]
final class ShowOp extends OA\Get
{
    /** @param list<OA\Parameter> $query */
    public function __construct(string $path, string $tag, string $summary, array $query = [], ?string $description = null)
    {
        parent::__construct(
            path: $path,
            summary: $summary,
            description: $description,
            tags: [$tag],
            parameters: [...(str_contains($path, '{id}') ? [Op::idParam()] : []), ...$query],
            responses: [new OA\Response(response: 200, description: 'OK'), ...Op::errors(401, 403, 404)],
        );
    }
}
