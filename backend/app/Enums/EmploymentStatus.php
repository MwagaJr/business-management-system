<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum EmploymentStatus: string
{
    use HasOptions;

    case Active = 'active';
    case Probation = 'probation';
    case OnLeave = 'on_leave';
    case Suspended = 'suspended';
    case Terminated = 'terminated';

    /** Statuses that count towards headcount and payroll. */
    public function isEmployed(): bool
    {
        return $this !== self::Terminated;
    }
}
