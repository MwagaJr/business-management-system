<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * A request that is well-formed but violates a business rule
 * (e.g. deleting a department that still has employees).
 *
 * Rendered as: { "message": ..., "code": ... } with HTTP 409 by default.
 */
class BusinessRuleException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly string $errorCode = 'BUSINESS_RULE_VIOLATION',
        public readonly int $status = 409,
    ) {
        parent::__construct($message);
    }
}
