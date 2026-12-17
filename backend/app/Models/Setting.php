<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Key/value system setting. Read and written through SettingsService,
 * which caches the full set and applies defaults.
 */
class Setting extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['key', 'value'];

    protected function casts(): array
    {
        return [
            'value' => 'json',
        ];
    }
}
