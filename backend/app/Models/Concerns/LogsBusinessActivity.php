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
            ->dontSubmitEmptyLogs()
            ->setDescriptionForEvent(fn (string $event) => trim(sprintf(
                '%s %s %s',
                ucfirst($event),
                str(class_basename($this))->snake(' '),
                $this->activitySubjectLabel(),
            )));
    }

    /** Human-readable name of the record in audit descriptions, e.g. "Created department Legal". */
    protected function activitySubjectLabel(): string
    {
        return (string) ($this->getAttribute('name') ?? $this->getKey());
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
