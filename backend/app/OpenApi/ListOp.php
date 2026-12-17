<?php

namespace App\OpenApi;

use Attribute;
use OpenApi\Attributes as OA;

#[Attribute(Attribute::TARGET_METHOD)]
final class ListOp extends OA\Get
{
    /**
     * @param  list<string>  $filters  filter[...] names (in addition to filter[search] when $search)
     * @param  list<string>  $sorts
     */
    public function __construct(string $path, string $tag, string $summary, array $filters = [], array $sorts = [], bool $search = true, ?string $description = null)
    {
        $parameters = [
            new OA\Parameter(ref: '#/components/parameters/page'),
            new OA\Parameter(ref: '#/components/parameters/per_page'),
        ];

        if ($sorts) {
            $parameters[] = new OA\Parameter(name: 'sort', in: 'query', description: 'One of: '.implode(', ', $sorts).' (prefix - for descending)', schema: new OA\Schema(type: 'string'));
        }
        if ($search) {
            $parameters[] = new OA\Parameter(ref: '#/components/parameters/search');
        }
        foreach ($filters as $filter) {
            $parameters[] = new OA\Parameter(name: "filter[{$filter}]", in: 'query', schema: new OA\Schema(type: 'string'));
        }

        if (str_contains($path, '{id}')) {
            $parameters[] = Op::idParam();
        }

        parent::__construct(
            path: $path,
            summary: $summary,
            description: $description,
            tags: [$tag],
            parameters: $parameters,
            responses: [
                new OA\Response(response: 200, description: 'Paginated list', content: new OA\JsonContent(properties: [
                    new OA\Property(property: 'data', type: 'array', items: new OA\Items(type: 'object')),
                    new OA\Property(property: 'meta', ref: '#/components/schemas/PaginationMeta'),
                    new OA\Property(property: 'links', type: 'object'),
                ])),
                ...Op::errors(401, 403),
            ],
        );
    }
}
