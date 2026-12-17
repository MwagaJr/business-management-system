<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Spatie\Activitylog\Models\Activity;

/** @mixin Activity */
class ActivityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $properties = $this->properties ?? collect();

        return [
            'id' => $this->id,
            'module' => $this->log_name,
            'event' => $this->event,
            'description' => $this->description,
            'subject_type' => $this->subject_type ? class_basename($this->subject_type) : null,
            'subject_id' => $this->subject_id,
            'causer' => $this->whenLoaded('causer', fn () => $this->causer ? ['id' => $this->causer->id, 'name' => $this->causer->name] : null),
            // Before/after values of the change (ADM-04).
            'changes' => [
                'old' => $properties->get('old'),
                'new' => $properties->get('attributes'),
            ],
            'context' => $properties->except(['old', 'attributes', 'ip', 'user_agent'])->all() ?: null,
            'ip' => $properties->get('ip'),
            'user_agent' => $properties->get('user_agent'),
            'created_at' => $this->created_at,
        ];
    }
}
