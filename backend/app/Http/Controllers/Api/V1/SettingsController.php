<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\SettingsRequest;
use App\Services\SettingsService;
use Illuminate\Http\JsonResponse;
use OpenApi\Attributes as OA;

class SettingsController extends Controller
{
    public function __construct(private readonly SettingsService $settings) {}

    #[OA\Get(path: '/settings', summary: 'All system settings', tags: ['Administration'],
        responses: [new OA\Response(response: 200, description: 'Settings')])]
    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->settings->all(), 'options' => ['date_formats' => SettingsRequest::DATE_FORMATS]]);
    }

    #[OA\Put(path: '/settings', summary: 'Update settings (only the keys sent change)', tags: ['Administration'],
        requestBody: new OA\RequestBody(content: new OA\JsonContent(properties: [
            new OA\Property(property: 'company_name', type: 'string'),
            new OA\Property(property: 'currency', type: 'string', example: 'USD'),
            new OA\Property(property: 'allow_registration', type: 'boolean'),
            new OA\Property(property: 'default_role', type: 'string', example: 'Viewer'),
            new OA\Property(property: 'low_stock_threshold', type: 'integer'),
        ])),
        responses: [new OA\Response(response: 200, description: 'Updated settings'), new OA\Response(response: 422, ref: '#/components/responses/ValidationError')])]
    public function update(SettingsRequest $request): JsonResponse
    {
        $before = $this->settings->all();
        $after = $this->settings->update($request->validated());
        $changed = array_keys(array_diff_assoc(array_map('json_encode', $after), array_map('json_encode', $before)));

        if ($changed) {
            activity('settings')->causedBy($request->user())->event('updated')
                ->withProperties(['old' => array_intersect_key($before, array_flip($changed)), 'attributes' => array_intersect_key($after, array_flip($changed))])
                ->log('Updated settings: '.implode(', ', $changed));
        }

        return response()->json(['data' => $after]);
    }

    #[OA\Get(path: '/settings/public', summary: 'Public settings for the login page (company name, registration flag)', tags: ['System'], security: [],
        responses: [new OA\Response(response: 200, description: 'Public settings')])]
    public function public(): JsonResponse
    {
        return response()->json(['data' => $this->settings->public()]);
    }
}
