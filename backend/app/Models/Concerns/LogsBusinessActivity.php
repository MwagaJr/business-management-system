<?php

namespace App\Models\Concerns;

use Spatie\Activitylog\LogOptions;
use Spatie\Activitylog\Traits\LogsActivity;

/**
 * Consistent audit-log configuration for business models:
 * records only changed fillable attributes, under a per-module log name.
 */
trait LogsBusinessActivity
{
    use LogsActivity;

    public function getActivitylogOptions(): LogOptions
    {
        return LogOptions::defaults()
            ->useLogName($this->activityLogName())
            ->logFillable()
            ->logExcept($this->activityLogExcept())
            ->logOnlyDirty()
            ->dontSubmitEmptyLogs();
    }

    protected function activityLogName(): string
    {
        return str($this->getTable())->singular()->toString();
    }

    /** @return list<string> */
    protected function activityLogExcept(): array
    {
        return ['password', 'remember_token'];
    }
}
