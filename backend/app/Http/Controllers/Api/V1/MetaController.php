<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\CustomerStatus;
use App\Enums\CustomerType;
use App\Enums\EmploymentStatus;
use App\Enums\EmploymentType;
use App\Enums\Gender;
use App\Enums\PaymentMethod;
use App\Enums\StockMovementType;
use App\Enums\TransactionType;
use App\Http\Controllers\Controller;
use App\Http\Requests\Inventory\StockMovementRequest;
use App\Reports\ReportService;
use App\Support\Period;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use OpenApi\Attributes as OA;

class MetaController extends Controller
{
    #[OA\Get(path: '/meta/options', summary: 'Enum values and labels for SPA select inputs', tags: ['System'],
        responses: [new OA\Response(response: 200, description: 'Options')])]
    public function options(): JsonResponse
    {
        return response()->json([
            'employment_statuses' => EmploymentStatus::options(),
            'employment_types' => EmploymentType::options(),
            'genders' => Gender::options(),
            'customer_types' => CustomerType::options(),
            'customer_statuses' => CustomerStatus::options(),
            'transaction_types' => TransactionType::options(),
            'payment_methods' => PaymentMethod::options(),
            'stock_movement_types' => StockMovementType::options(),
            'manual_stock_movement_types' => array_map(fn ($t) => ['value' => $t->value, 'label' => $t->label()], StockMovementRequest::MANUAL_TYPES),
            'report_types' => ReportService::TYPES,
            'periods' => Period::PRESETS,
        ]);
    }

    #[OA\Get(path: '/health', summary: 'Health check (database connectivity)', tags: ['System'], security: [], servers: [new OA\Server(url: '/api')],
        responses: [new OA\Response(response: 200, description: 'Healthy'), new OA\Response(response: 503, description: 'Database unavailable')])]
    public function health(): JsonResponse
    {
        try {
            DB::select('SELECT 1');
            $database = 'ok';
        } catch (\Throwable) {
            $database = 'unavailable';
        }

        return response()->json(
            ['status' => $database === 'ok' ? 'ok' : 'degraded', 'database' => $database, 'time' => now()->toIso8601String()],
            $database === 'ok' ? 200 : 503,
        );
    }
}
