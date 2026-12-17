<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum CustomerType: string
{
    use HasOptions;

    case Individual = 'individual';
    case Company = 'company';
}
