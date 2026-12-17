<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80)->unique();
            $table->string('description', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->string('sku', 40);
            $table->string('name', 150);
            $table->text('description')->nullable();
            $table->foreignId('category_id')->constrained('product_categories')->restrictOnDelete();
            $table->string('unit', 20)->default('pcs');
            // 4 dp: weighted average cost accumulates fractions of a cent.
            $table->decimal('cost_price', 14, 4)->default(0);
            $table->decimal('selling_price', 14, 2);
            // Maintained exclusively by StockService; always equals the sum of stock_movements.quantity_change.
            $table->integer('quantity_on_hand')->default(0);
            $table->integer('reorder_level')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->softDeletes();

            $table->index('is_active');
        });

        DB::statement(<<<'SQL'
            ALTER TABLE products
                ADD CONSTRAINT products_quantity_on_hand_check CHECK (quantity_on_hand >= 0),
                ADD CONSTRAINT products_reorder_level_check CHECK (reorder_level >= 0),
                ADD CONSTRAINT products_cost_price_check CHECK (cost_price >= 0),
                ADD CONSTRAINT products_selling_price_check CHECK (selling_price >= 0),
                ADD CONSTRAINT products_sku_format_check CHECK (sku = upper(sku) AND sku ~ '^[A-Z0-9][A-Z0-9-]*$')
        SQL);

        DB::statement('CREATE UNIQUE INDEX products_sku_unique_active ON products (sku) WHERE deleted_at IS NULL');
        DB::statement('CREATE INDEX products_name_trgm ON products USING gin (name gin_trgm_ops)');
        // Small partial index that makes the low-stock alert query an index scan.
        DB::statement('CREATE INDEX products_low_stock_idx ON products (quantity_on_hand) WHERE quantity_on_hand <= reorder_level AND deleted_at IS NULL');

        Schema::create('stock_movements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->string('type', 20);
            $table->integer('quantity_change');
            $table->integer('balance_after');
            $table->decimal('unit_cost', 14, 4)->nullable();
            $table->string('reference', 50)->nullable();
            $table->string('notes', 500)->nullable();
            // Movements are an immutable ledger: no updated_at, never updated or deleted.
            $table->timestamp('created_at')->useCurrent();

            $table->index(['product_id', 'created_at']);
            $table->index(['type', 'created_at']);
            $table->index('reference');
        });

        DB::statement(<<<'SQL'
            ALTER TABLE stock_movements
                ADD CONSTRAINT stock_movements_type_check
                    CHECK (type IN ('opening','purchase','sale','return','adjustment','damage')),
                ADD CONSTRAINT stock_movements_quantity_nonzero CHECK (quantity_change <> 0),
                ADD CONSTRAINT stock_movements_balance_check CHECK (balance_after >= 0),
                ADD CONSTRAINT stock_movements_unit_cost_check CHECK (unit_cost IS NULL OR unit_cost >= 0),
                ADD CONSTRAINT stock_movements_direction_check CHECK (
                    (type IN ('opening','purchase','return') AND quantity_change > 0)
                    OR (type IN ('sale','damage') AND quantity_change < 0)
                    OR type = 'adjustment'
                ),
                ADD CONSTRAINT stock_movements_purchase_cost_check
                    CHECK (type NOT IN ('opening','purchase') OR unit_cost IS NOT NULL)
        SQL);
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
        Schema::dropIfExists('products');
        Schema::dropIfExists('product_categories');
    }
};
