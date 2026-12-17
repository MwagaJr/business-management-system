<?php

namespace App\Exceptions;

class InsufficientStockException extends BusinessRuleException
{
    public function __construct(string $sku, int $available, int $requested)
    {
        parent::__construct(
            "Insufficient stock for {$sku}: {$available} available, {$requested} requested.",
            'INSUFFICIENT_STOCK',
            422,
        );
    }
}
