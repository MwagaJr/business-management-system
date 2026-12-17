<?php

namespace App\Enums;

use App\Enums\Concerns\HasOptions;

enum CustomerStatus: string
{
    use HasOptions;

    case Active = 'active';
    case Inactive = 'inactive';
    case Lead = 'lead';
}
