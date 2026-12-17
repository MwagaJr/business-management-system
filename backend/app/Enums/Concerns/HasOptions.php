<?php

namespace App\Enums\Concerns;

/**
 * Shared helpers for string-backed enums.
 *
 * @mixin \BackedEnum
 */
trait HasOptions
{
    /** @return list<string> */
    public static function values(): array
    {
        return array_map(fn (self $case) => $case->value, self::cases());
    }

    /**
     * Value/label pairs for select inputs in the SPA.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(
            fn (self $case) => ['value' => $case->value, 'label' => $case->label()],
            self::cases(),
        );
    }

    public function label(): string
    {
        return ucwords(str_replace('_', ' ', $this->value));
    }
}
