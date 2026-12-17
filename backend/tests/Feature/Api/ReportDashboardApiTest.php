<?php

use App\Enums\SystemRole;
use App\Models\Customer;
use App\Models\Employee;
use App\Models\FinancialCategory;
use App\Models\Product;
use App\Models\Transaction;
use PhpOffice\PhpSpreadsheet\IOFactory;

beforeEach(function () {
    $income = FinancialCategory::factory()->income()->create(['name' => 'Consulting']);
    $expense = FinancialCategory::factory()->expense()->create(['name' => 'Payroll']);
    $customer = Customer::factory()->create(['name' => 'Blue Harbor']);

    Transaction::factory()->for($customer)->create(['category_id' => $income->id, 'amount' => '3000.00', 'transaction_date' => now()->toDateString()]);
    Transaction::factory()->create(['type' => 'expense', 'category_id' => $expense->id, 'amount' => '1200.00', 'transaction_date' => now()->toDateString()]);
    Employee::factory()->count(2)->create();
    Product::factory()->create(['quantity_on_hand' => 10, 'cost_price' => '3.0000']);
});

describe('reports', function () {
    it('returns every report as JSON with summary and sections', function (string $type) {
        actingAsRole(SystemRole::Administrator);

        $this->getJson("/api/v1/reports/{$type}?period=month")
            ->assertOk()
            ->assertJsonPath('key', $type)
            ->assertJsonStructure(['title', 'subtitle', 'meta', 'summary', 'sections' => [['title', 'columns', 'rows']]]);
    })->with(['financial', 'employees', 'customers', 'inventory']);

    it('calculates the financial report from the ledger', function () {
        actingAsRole(SystemRole::FinanceManager);

        $report = $this->getJson('/api/v1/reports/financial?period=month')->assertOk()->json();
        $summary = collect($report['summary'])->pluck('value', 'label');

        expect($summary->implode(' '))->toContain('3000.00')->toContain('1200.00')->toContain('1800.00');
    });

    it('streams a PDF and a real XLSX workbook', function () {
        actingAsRole(SystemRole::Administrator);

        $pdf = $this->get('/api/v1/reports/inventory?format=pdf')->assertOk()->assertHeader('content-type', 'application/pdf');
        expect(substr($pdf->getContent(), 0, 4))->toBe('%PDF')
            ->and($pdf->headers->get('content-disposition'))->toContain('.pdf');

        $xlsx = $this->get('/api/v1/reports/financial?format=xlsx&period=month')->assertOk();
        expect($xlsx->headers->get('content-type'))->toContain('spreadsheetml');

        $path = tempnam(sys_get_temp_dir(), 'rpt').'.xlsx';
        file_put_contents($path, $xlsx->streamedContent() ?: file_get_contents($xlsx->baseResponse->getFile()->getPathname()));
        $book = IOFactory::load($path);
        unlink($path);

        expect($book->getSheetCount())->toBeGreaterThan(1)
            ->and($book->getSheet(0)->getTitle())->toBe('Summary');
    });

    it('requires the module permission and the export permission', function () {
        actingAsRole(SystemRole::Viewer);
        $this->getJson('/api/v1/reports/financial')->assertOk();
        expectApiError($this->getJson('/api/v1/reports/financial?format=pdf'), 403, 'FORBIDDEN');

        actingAsRole(SystemRole::FinanceManager);
        expectApiError($this->getJson('/api/v1/reports/employees'), 403, 'FORBIDDEN');
    });

    it('rejects unknown report types and formats', function () {
        actingAsRole(SystemRole::Administrator);

        expectApiError($this->getJson('/api/v1/reports/payroll'), 404, 'NOT_FOUND');
        $this->getJson('/api/v1/reports/financial?format=docx')->assertJsonValidationErrors('format');
    });
});

describe('dashboard', function () {
    it('shows every section to an administrator', function () {
        actingAsRole(SystemRole::Administrator);

        $this->getJson('/api/v1/dashboard/summary?period=month')
            ->assertOk()
            ->assertJsonPath('finance.revenue.value', '3000.00')
            ->assertJsonPath('finance.expenses.value', '1200.00')
            ->assertJsonPath('finance.net_profit.value', '1800.00')
            ->assertJsonPath('employees.headcount', 2)
            ->assertJsonPath('inventory.value', '30.00')
            ->assertJsonStructure(['period', 'finance', 'employees', 'customers', 'inventory']);

        $this->getJson('/api/v1/dashboard/charts?months=6')->assertOk()->assertJsonCount(6, 'monthly');
    });

    it('hides sections the user cannot see', function () {
        actingAsRole(SystemRole::HrManager);

        $this->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonStructure(['employees'])
            ->assertJsonMissingPath('finance')
            ->assertJsonMissingPath('inventory');
    });

    it('validates the period', function () {
        actingAsRole(SystemRole::Administrator);

        $this->getJson('/api/v1/dashboard/summary?period=decade')->assertJsonValidationErrors('period');
        $this->getJson('/api/v1/dashboard/summary?period=custom&from=2026-11-10')->assertJsonValidationErrors('to');
    });
});

describe('error envelope', function () {
    it('uses one JSON shape for every error', function () {
        actingAsRole(SystemRole::Administrator);

        expectApiError($this->getJson('/api/v1/customers/999999'), 404, 'NOT_FOUND');
        expectApiError($this->getJson('/api/v1/nowhere'), 404, 'NOT_FOUND');
        expectApiError($this->patchJson('/api/v1/customers'), 405, 'METHOD_NOT_ALLOWED');
        expectApiError($this->postJson('/api/v1/customers', []), 422, 'VALIDATION_FAILED')->assertJsonStructure(['errors' => ['name']]);
    });

    it('answers health checks without authentication', function () {
        $this->getJson('/api/health')->assertOk()->assertJsonPath('status', 'ok');
    });
});
