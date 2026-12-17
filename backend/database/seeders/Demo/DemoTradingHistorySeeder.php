<?php

namespace Database\Seeders\Demo;

use App\Enums\CustomerStatus;
use App\Enums\CustomerType;
use App\Enums\PaymentMethod;
use App\Enums\StockMovementType;
use App\Enums\TransactionType;
use App\Models\Customer;
use App\Models\Department;
use App\Models\Employee;
use App\Models\FinancialCategory;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\User;
use App\Services\StockService;
use App\Support\Decimal;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Simulates day-by-day trading for the last DEMO_MONTHS months (default 12):
 *
 *  - sales orders      → income transaction + 'sale' stock movements (same reference)
 *  - replenishment     → 'purchase' movements + one expense per supplier PO
 *  - returns, damage, cycle-count adjustments
 *  - service income    → installations, consulting, monthly support contracts
 *  - payroll           → computed from the employees' actual salaries and employment dates
 *  - overheads         → rent, utilities, software, marketing, travel, taxes, ...
 *
 * Stock changes go through StockService, so balances, weighted average cost and
 * the "never negative" rule hold exactly as they do for real users.
 */
class DemoTradingHistorySeeder extends Seeder
{
    /** Demand multiplier by calendar month (Q4 peak, summer dip). */
    private const SEASONALITY = [1 => 0.85, 2 => 0.9, 3 => 1.0, 4 => 1.0, 5 => 1.05, 6 => 1.0, 7 => 0.9, 8 => 0.92, 9 => 1.1, 10 => 1.15, 11 => 1.2, 12 => 1.1];

    /** Month-over-month business growth. */
    private const MONTHLY_GROWTH = 0.012;

    /** Sales orders per weekday before seasonality/growth. */
    private const ORDERS_PER_WEEKDAY = [7, 11];

    /** Products on supplier backorder: not replenished in the final weeks, so they surface as low-stock alerts. */
    private const BACKORDERED_SKUS = ['MON-1003', 'NET-1002', 'PRN-1002', 'FUR-1003', 'STO-1005', 'ACC-1005', 'CMP-1002'];

    private const BACKORDER_DAYS = 30;

    private StockService $stock;

    private Carbon $today;

    private Carbon $start;

    /** @var Collection<string, FinancialCategory> */
    private Collection $categories;

    /** @var array<string, User> */
    private array $users;

    /** @var Collection<int, Product> */
    private Collection $products;

    /** @var array<int, array{qty: array{0: int, 1: int}, supplier: string, base_cost: string, weight: float, backordered: bool}> */
    private array $productMeta = [];

    /** @var list<array{customer: Customer, weight: float, from: Carbon, until: ?Carbon}> */
    private array $customers = [];

    /** @var array<int, array{customer: Customer, fee: int}> */
    private array $supportContracts = [];

    /** @var Collection<int, Employee> */
    private Collection $employees;

    /** @var array<string, string> product revenue by 'Y-m' (for shipping costs) */
    private array $productRevenue = [];

    /** @var list<array{product: Product, qty: int, customer: Customer, reference: string, date: Carbon}> */
    private array $recentSales = [];

    private int $poCounter = 0;

    /** Monotonic intra-day clock: ledger timestamps follow insertion order, so balance_after reads correctly by time. */
    private ?Carbon $clock = null;

    public function run(StockService $stock): void
    {
        $this->stock = $stock;
        $this->today = now()->startOfDay();
        $months = max(1, (int) env('DEMO_MONTHS', 12));
        $this->start = $this->today->copy()->startOfMonth()->subMonths($months - 1);

        $this->loadReferenceData();
        $this->recordOpeningStock();

        for ($day = $this->start->copy(); $day->lte($this->today); $day->addDay()) {
            $this->simulateDay($day->copy());
        }

        $this->command?->info(sprintf(
            'Trading history: %d transactions, %d stock movements, %d low-stock products.',
            Transaction::count(),
            StockMovement::count(),
            Product::lowStock()->count(),
        ));
    }

    // ---------------------------------------------------------------- setup

    private function loadReferenceData(): void
    {
        $this->categories = FinancialCategory::all()->keyBy('name');
        $this->users = User::all()->keyBy('email')->all();
        $this->employees = Employee::withTrashed()->get();

        $catalog = DemoCatalog::products();
        $this->products = Product::with('category')->orderBy('id')->get()->keyBy('id');

        foreach ($this->products as $product) {
            $definition = $catalog[$product->category->name];
            $backordered = in_array($product->sku, self::BACKORDERED_SKUS, true);

            $this->productMeta[$product->id] = [
                'qty' => $definition['qty'],
                'supplier' => $definition['supplier'],
                'base_cost' => (string) $product->cost_price,
                'weight' => fake()->randomFloat(2, 0.5, 1.6) * ($backordered ? 2.0 : 1),
                'backordered' => $backordered,
            ];
        }

        // Pareto-style weights: a few key accounts generate most of the revenue.
        $buyers = Customer::query()->where('status', '!=', CustomerStatus::Lead)->orderBy('id')->get()->all();
        $buyers = fake()->shuffleArray($buyers);

        foreach (array_values($buyers) as $rank => $customer) {
            $this->customers[] = [
                'customer' => $customer,
                'weight' => ($customer->type === CustomerType::Company ? 1.0 : 0.35) / (($rank + 1) ** 0.75),
                'from' => $customer->created_at->copy()->startOfDay(),
                // Inactive customers stopped ordering some months ago.
                'until' => $customer->status === CustomerStatus::Inactive
                    ? $this->today->copy()->subDays(fake()->numberBetween(90, 240))
                    : null,
            ];
        }

        $companies = array_filter($buyers, fn (Customer $c) => $c->type === CustomerType::Company && $c->status === CustomerStatus::Active);

        foreach (fake()->randomElements($companies, min(34, count($companies))) as $customer) {
            $this->supportContracts[$customer->id] = [
                'customer' => $customer,
                'fee' => fake()->randomElement([1200, 1500, 2200, 2800, 3500, 3500, 4800, 6000, 7500]),
            ];
        }
    }

    private function recordOpeningStock(): void
    {
        $at = $this->start->copy()->setTime(7, 30);

        foreach ($this->products as $product) {
            $this->stock->record(
                $product,
                StockMovementType::Opening,
                max(10, $product->reorder_level * fake()->numberBetween(4, 7)),
                $this->users['inventory@meridian.test'],
                unitCost: $this->productMeta[$product->id]['base_cost'],
                reference: 'OPENING-BALANCE',
                notes: 'Opening balance from stock take',
                occurredAt: $at,
            );
        }
    }

    // ---------------------------------------------------------------- daily simulation

    private function simulateDay(Carbon $day): void
    {
        if ($day->isWeekend()) {
            // Small weekend web-shop trickle.
            if (fake()->boolean(35)) {
                $this->createSalesOrder($day);
            }

            return;
        }

        $this->recurringMonthlyItems($day);

        $monthsElapsed = $this->start->diffInMonths($day->copy()->startOfMonth());
        $factor = self::SEASONALITY[$day->month] * (1 + self::MONTHLY_GROWTH * $monthsElapsed);
        $orders = (int) round(fake()->numberBetween(...self::ORDERS_PER_WEEKDAY) * $factor);

        for ($i = 0; $i < $orders; $i++) {
            $this->createSalesOrder($day);
        }

        if (fake()->boolean(65)) {
            $this->serviceIncome($day, 'Installation Services', 1200, 9500, 'On-site installation: ');
        }
        if (fake()->boolean(30)) {
            $this->serviceIncome($day, 'Consulting', 2500, 14000, 'Consulting engagement: ');
        }

        if ($day->isMonday() || $day->isThursday()) {
            $this->replenish($day);
        }

        $this->occasionalExpenses($day);

        if (fake()->boolean(12)) {
            $this->recordDamage($day);
        }
        if (fake()->boolean(15)) {
            $this->recordReturn($day);
        }

        if ($this->isLastBusinessDay($day)) {
            $this->monthEnd($day);
        }
    }

    private function createSalesOrder(Carbon $day): void
    {
        $customer = $this->pickCustomer($day);

        if (! $customer) {
            return;
        }

        $isCompany = $customer->type === CustomerType::Company;
        $lineCount = $isCompany ? fake()->numberBetween(1, 3) : fake()->numberBetween(1, 2);
        $lines = [];

        foreach ($this->pickProducts($lineCount) as $product) {
            [$min, $max] = $this->productMeta[$product->id]['qty'];
            $qty = $isCompany ? fake()->numberBetween($min, $max) : fake()->numberBetween(1, min(2, $max));
            $qty = min($qty, $product->quantity_on_hand);

            if ($qty > 0) {
                $lines[] = [$product, $qty];
            }
        }

        if ($lines === []) {
            return;
        }

        $subtotal = '0';
        foreach ($lines as [$product, $qty]) {
            $subtotal = bcadd($subtotal, bcmul((string) $qty, (string) $product->selling_price, 2), 2);
        }

        $discount = $isCompany ? fake()->randomElement(['0', '0', '0', '0', '0.05', '0.08', '0.10']) : '0';
        $amount = Decimal::round(bcmul($subtotal, bcsub('1', $discount, 4), 6), 2);

        [$firstProduct, $firstQty] = $lines[0];
        $description = "{$firstQty} × {$firstProduct->name}".(count($lines) > 1 ? ' and '.(count($lines) - 1).' more item(s)' : '');

        $transaction = $this->recordTransaction(
            'Product Sales',
            $amount,
            $day,
            description: $description,
            customer: $customer,
            payment: $isCompany
                ? fake()->randomElement([PaymentMethod::BankTransfer, PaymentMethod::BankTransfer, PaymentMethod::Card, PaymentMethod::Cheque])
                : fake()->randomElement([PaymentMethod::Card, PaymentMethod::Card, PaymentMethod::Cash, PaymentMethod::MobileMoney]),
            notes: $discount !== '0' ? sprintf('Volume discount %d%% applied.', (int) bcmul($discount, '100')) : null,
            recorder: $this->users['sales@meridian.test'],
        );

        foreach ($lines as [$product, $qty]) {
            $this->stock->record(
                $product, StockMovementType::Sale, $qty, $this->users['inventory@meridian.test'],
                reference: $transaction->reference,
                notes: 'Dispatched to '.$customer->display_name,
                occurredAt: $transaction->created_at,
            );

            $this->recentSales[] = ['product' => $product, 'qty' => $qty, 'customer' => $customer, 'reference' => $transaction->reference, 'date' => $day->copy()];
        }

        $this->recentSales = array_slice($this->recentSales, -150);
        $month = $day->format('Y-m');
        $this->productRevenue[$month] = bcadd($this->productRevenue[$month] ?? '0', $amount, 2);
    }

    private function replenish(Carbon $day): void
    {
        $backorderWindow = $day->gt($this->today->copy()->subDays(self::BACKORDER_DAYS));
        $monthsElapsed = $this->start->diffInMonths($day->copy()->startOfMonth());

        $bySupplier = $this->products
            ->filter(fn (Product $p) => $p->is_active
                && $p->quantity_on_hand <= $p->reorder_level * 2
                && ! ($backorderWindow && $this->productMeta[$p->id]['backordered']))
            ->groupBy(fn (Product $p) => $this->productMeta[$p->id]['supplier']);

        foreach ($bySupplier as $supplier => $products) {
            $poNumber = sprintf('PO-%s-%03d', $day->format('ym'), ++$this->poCounter);
            $lines = [];
            $total = '0';

            foreach ($products as $product) {
                $qty = (int) (ceil(max($product->reorder_level * 4, 10) / 5) * 5);
                // Supplier prices drift up ~0.3%/month with ±4% noise.
                $factor = (1 + 0.003 * $monthsElapsed) * fake()->randomFloat(3, 0.96, 1.04);
                $unitCost = Decimal::round(bcmul($this->productMeta[$product->id]['base_cost'], (string) $factor, 6), 2);

                $lines[] = [$product, $qty, $unitCost];
                $total = bcadd($total, bcmul((string) $qty, $unitCost, 2), 2);
            }

            $transaction = $this->recordTransaction(
                'Inventory Purchases',
                $total,
                $day,
                description: "{$poNumber}: ".count($lines).' product line(s) from '.$supplier,
                payee: $supplier,
                payment: PaymentMethod::BankTransfer,
                notes: 'Goods received in full.',
            );

            foreach ($lines as [$product, $qty, $unitCost]) {
                $this->stock->record(
                    $product, StockMovementType::Purchase, $qty, $this->users['inventory@meridian.test'],
                    unitCost: $unitCost,
                    reference: $poNumber,
                    notes: "Received from {$supplier} ({$transaction->reference})",
                    occurredAt: $transaction->created_at,
                );
            }
        }
    }

    private function recordReturn(Carbon $day): void
    {
        $candidates = array_values(array_filter(
            $this->recentSales,
            fn (array $sale) => $sale['date']->diffInDays($day) <= 30 && $sale['date']->lt($day),
        ));

        if ($candidates === []) {
            return;
        }

        $sale = fake()->randomElement($candidates);
        $qty = fake()->numberBetween(1, min(2, $sale['qty']));
        /** @var Product $product */
        $product = $sale['product'];

        $transaction = $this->recordTransaction(
            'Refunds & Returns',
            bcmul((string) $qty, (string) $product->selling_price, 2),
            $day,
            description: "Refund: {$qty} × {$product->name} (order {$sale['reference']})",
            customer: $sale['customer'],
            payee: $sale['customer']->display_name,
            payment: PaymentMethod::BankTransfer,
            notes: fake()->randomElement(['Customer changed requirements.', 'Item arrived damaged.', 'Ordered wrong model.', 'Faulty on arrival — replaced under warranty.']),
        );

        $this->stock->record(
            $product, StockMovementType::Return, $qty, $this->users['inventory@meridian.test'],
            reference: $sale['reference'],
            notes: "Customer return, refunded via {$transaction->reference}",
            occurredAt: $transaction->created_at,
        );
    }

    private function recordDamage(Carbon $day): void
    {
        $product = $this->products->filter(fn (Product $p) => $p->quantity_on_hand > 0)->random();

        $this->stock->record(
            $product, StockMovementType::Damage, min($product->quantity_on_hand, fake()->numberBetween(1, 2)), $this->users['inventory@meridian.test'],
            reference: 'DMG-'.$day->format('ymd'),
            notes: fake()->randomElement(['Damaged in transit', 'Dropped during picking', 'Water damage in storage', 'Manufacturer defect, not returnable']),
            occurredAt: $this->tick($day),
        );
    }

    private function serviceIncome(Carbon $day, string $category, int $min, int $max, string $prefix): void
    {
        $customer = $this->pickCustomer($day, companiesOnly: true);

        if (! $customer) {
            return;
        }

        $work = fake()->randomElement([
            'network cabling and switch setup', 'workstation deployment', 'conference room AV setup',
            'printer fleet configuration', 'Wi-Fi site survey and installation', 'server rack installation',
            'office relocation IT move', 'backup and NAS configuration',
        ]);

        $this->recordTransaction(
            $category,
            (string) (round(fake()->numberBetween($min, $max) / 50) * 50),
            $day,
            description: $prefix.$work,
            customer: $customer,
            payment: fake()->randomElement([PaymentMethod::BankTransfer, PaymentMethod::BankTransfer, PaymentMethod::Card]),
        );
    }

    // ---------------------------------------------------------------- recurring finance

    private function recurringMonthlyItems(Carbon $day): void
    {
        $payees = DemoCatalog::PAYEES;

        if ($this->isBusinessDayOnOrAfter($day, 1)) {
            $this->recordTransaction('Rent', '24500.00', $day, 'Office & warehouse lease — '.$day->format('F Y'), payee: $payees['Rent'], payment: PaymentMethod::BankTransfer);
            $this->recordTransaction('Insurance', '4250.00', $day, 'Business liability & property premium — '.$day->format('F Y'), payee: $payees['Insurance'], payment: PaymentMethod::BankTransfer);

            foreach ($this->supportContracts as ['customer' => $customer, 'fee' => $fee]) {
                if ($customer->created_at->lte($day)) {
                    $this->recordTransaction('Support Contracts', (string) $fee, $day, 'Managed IT support — '.$day->format('F Y'), customer: $customer, payment: PaymentMethod::BankTransfer);
                }
            }
        }

        if ($this->isBusinessDayOnOrAfter($day, 5)) {
            $subscriptions = ['CloudSuite Inc.' => '1850.00', 'LedgerPro Software' => '420.00', 'TeamDesk Online' => '690.00', 'SecureMail Hosting' => '260.00'];
            foreach ($subscriptions as $vendor => $amount) {
                $this->recordTransaction('Software & Subscriptions', $amount, $day, "{$vendor} subscription — ".$day->format('F Y'), payee: $vendor, payment: PaymentMethod::Card);
            }
        }

        if ($this->isBusinessDayOnOrAfter($day, 18)) {
            $seasonal = match (true) {
                in_array($day->month, [12, 1, 2], true) => 1500,
                in_array($day->month, [6, 7, 8], true) => 900,
                default => 300,
            };
            $amount = (3200 + $seasonal) * fake()->randomFloat(3, 0.92, 1.08);
            $this->recordTransaction('Utilities', number_format($amount, 2, '.', ''), $day, 'Electricity, water & internet — '.$day->format('F Y'), payee: $payees['Utilities'], payment: PaymentMethod::BankTransfer);
        }

        if (in_array($day->month, [1, 4, 6, 9], true) && $this->isBusinessDayOnOrAfter($day, 15)) {
            $quarter = ['1' => 'Q4 (prior year)', '4' => 'Q1', '6' => 'Q2', '9' => 'Q3'][(string) $day->month];
            $this->recordTransaction('Taxes & Licenses', (string) (fake()->numberBetween(22, 34) * 1000), $day, "Estimated income tax payment — {$quarter}", payee: $payees['Taxes & Licenses'], payment: PaymentMethod::BankTransfer);
        }
    }

    private function occasionalExpenses(Carbon $day): void
    {
        $payees = DemoCatalog::PAYEES;

        if (fake()->boolean(12)) {
            $this->recordTransaction('Marketing & Advertising', (string) (fake()->numberBetween(15, 90) * 100), $day,
                fake()->randomElement(['Search ads campaign', 'Trade show booth', 'Printed catalog run', 'Social media campaign', 'Email newsletter platform']),
                payee: fake()->randomElement($payees['Marketing & Advertising']), payment: PaymentMethod::Card);
        }
        if (fake()->boolean(12)) {
            $this->recordTransaction('Travel & Entertainment', (string) fake()->numberBetween(250, 3500), $day,
                fake()->randomElement(['Client visit — Seattle', 'Sales conference travel', 'Client lunch', 'Supplier meeting — Boise', 'Team offsite dinner']),
                payee: fake()->randomElement($payees['Travel & Entertainment']), payment: PaymentMethod::Card);
        }
        if (fake()->boolean(5)) {
            $this->recordTransaction('Equipment Maintenance', (string) fake()->numberBetween(300, 2800), $day,
                fake()->randomElement(['Forklift annual service', 'Delivery van repair', 'Warehouse HVAC maintenance']),
                payee: fake()->randomElement($payees['Equipment Maintenance']), payment: PaymentMethod::BankTransfer);
        }
        if (fake()->boolean(4)) {
            $this->recordTransaction('Professional Fees', (string) (fake()->numberBetween(15, 80) * 100), $day,
                fake()->randomElement(['Contract review', 'Quarterly bookkeeping review', 'Employment law advice', 'Tax planning advisory']),
                payee: fake()->randomElement($payees['Professional Fees']), payment: PaymentMethod::BankTransfer);
        }
    }

    private function monthEnd(Carbon $day): void
    {
        $monthStart = $day->copy()->startOfMonth();
        $monthEnd = $day->copy()->endOfMonth();
        $label = $day->format('F Y');

        foreach (Department::orderBy('id')->get() as $department) {
            $paid = $this->employees->filter(fn (Employee $e) => $e->department_id === $department->id
                && $e->hire_date->lte($monthEnd)
                && ($e->termination_date === null || $e->termination_date->gte($monthStart)));

            if ($paid->isEmpty()) {
                continue;
            }

            $monthly = '0';
            foreach ($paid as $employee) {
                $monthly = bcadd($monthly, bcdiv((string) $employee->salary, '12', 4), 4);
            }

            $this->recordTransaction('Salaries & Wages', Decimal::round($monthly, 2), $day,
                "Payroll — {$department->name} — {$label}",
                payee: "{$paid->count()} employees", payment: PaymentMethod::BankTransfer,
                recorder: $this->users['finance@meridian.test']);
        }

        $revenue = $this->productRevenue[$day->format('Y-m')] ?? '0';
        if (bccomp($revenue, '0', 2) > 0) {
            $this->recordTransaction('Shipping & Logistics', Decimal::round(bcmul($revenue, '0.025', 4), 2), $day,
                "Freight & courier charges — {$label}", payee: DemoCatalog::PAYEES['Shipping & Logistics'], payment: PaymentMethod::BankTransfer);
        }

        $this->recordTransaction('Bank Charges', (string) fake()->numberBetween(150, 450), $day,
            "Account & card processing fees — {$label}", payee: DemoCatalog::PAYEES['Bank Charges'], payment: PaymentMethod::BankTransfer);

        $this->recordTransaction('Interest Income', (string) fake()->numberBetween(250, 900), $day,
            "Interest — business savings account — {$label}", payment: PaymentMethod::BankTransfer);

        // Monthly cycle count: small corrections in either direction.
        foreach ($this->products->random(3) as $product) {
            $delta = fake()->randomElement([-2, -1, 1, 2]);
            if ($product->quantity_on_hand + $delta >= 0) {
                $this->stock->record($product, StockMovementType::Adjustment, $delta, $this->users['inventory@meridian.test'],
                    reference: 'CC-'.$day->format('ym'), notes: 'Cycle count correction',
                    occurredAt: $this->tick($day));
            }
        }
    }

    // ---------------------------------------------------------------- helpers

    /** Next timestamp on $day: starts 08:00 and advances 2–20 minutes per event (1 minute once past 18:30). */
    private function tick(Carbon $day): Carbon
    {
        if ($this->clock === null || ! $this->clock->isSameDay($day)) {
            $this->clock = $day->copy()->setTime(8, 0);
        }

        $this->clock->addMinutes($this->clock->hour >= 18 && $this->clock->minute >= 30 ? 1 : fake()->numberBetween(2, 20))
            ->setSecond(fake()->numberBetween(0, 59));

        return $this->clock->copy();
    }

    private function recordTransaction(
        string $category,
        string $amount,
        Carbon $day,
        string $description,
        ?Customer $customer = null,
        ?string $payee = null,
        PaymentMethod $payment = PaymentMethod::BankTransfer,
        ?string $notes = null,
        ?User $recorder = null,
    ): Transaction {
        $categoryModel = $this->categories[$category];
        $at = $this->tick($day);

        $transaction = new Transaction([
            'type' => $categoryModel->type,
            'category_id' => $categoryModel->id,
            'customer_id' => $customer?->id,
            'amount' => $amount,
            'transaction_date' => $day->toDateString(),
            'payment_method' => $payment,
            'payee' => $payee,
            'description' => $description,
            'notes' => $notes,
        ]);
        $transaction->recorded_by = ($recorder ?? $this->defaultRecorder($categoryModel->type))->id;
        $transaction->created_at = $at;
        $transaction->updated_at = $at;
        $transaction->save();

        return $transaction;
    }

    private function defaultRecorder(TransactionType $type): User
    {
        return $type === TransactionType::Income
            ? $this->users[fake()->randomElement(['finance@meridian.test', 'finance@meridian.test', 'admin@meridian.test'])]
            : $this->users['finance@meridian.test'];
    }

    private function pickCustomer(Carbon $day, bool $companiesOnly = false): ?Customer
    {
        $eligible = array_filter($this->customers, fn (array $c) => $c['from']->lte($day)
            && ($c['until'] === null || $c['until']->gt($day))
            && (! $companiesOnly || $c['customer']->type === CustomerType::Company));

        return $eligible === [] ? null : $this->weightedPick($eligible, fn (array $c) => $c['weight'])['customer'];
    }

    /** @return list<Product> distinct active products */
    private function pickProducts(int $count): array
    {
        $pool = $this->products->filter(fn (Product $p) => $p->is_active)->all();
        $picked = [];

        for ($i = 0; $i < $count && $pool !== []; $i++) {
            $product = $this->weightedPick($pool, fn (Product $p) => $this->productMeta[$p->id]['weight']);
            $picked[] = $product;
            unset($pool[$product->id]);
        }

        return $picked;
    }

    /**
     * @template T
     *
     * @param  array<array-key, T>  $items
     * @param  callable(T): float  $weight
     * @return T
     */
    private function weightedPick(array $items, callable $weight): mixed
    {
        $total = array_sum(array_map($weight, $items));
        $roll = fake()->randomFloat(6, 0, $total);

        foreach ($items as $item) {
            $roll -= $weight($item);
            if ($roll <= 0) {
                return $item;
            }
        }

        return end($items);
    }

    /** True when $day is the first weekday on or after the given day of its month. */
    private function isBusinessDayOnOrAfter(Carbon $day, int $dayOfMonth): bool
    {
        $target = $day->copy()->setDay($dayOfMonth);

        while ($target->isWeekend()) {
            $target->addDay();
        }

        return $day->isSameDay($target);
    }

    private function isLastBusinessDay(Carbon $day): bool
    {
        $last = $day->copy()->endOfMonth()->startOfDay();

        while ($last->isWeekend()) {
            $last->subDay();
        }

        return $day->isSameDay($last);
    }
}
