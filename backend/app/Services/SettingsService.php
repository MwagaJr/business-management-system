<?php

namespace App\Services;

use App\Enums\SystemRole;
use App\Models\Setting;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Typed access to system settings with defaults and caching.
 * Unknown keys are rejected so the settings table cannot accumulate junk.
 */
class SettingsService
{
    private const CACHE_KEY = 'settings.all';

    /** @return array<string, mixed> */
    public static function defaults(): array
    {
        return [
            'company_name' => 'Meridian BMS',
            'company_email' => null,
            'company_phone' => null,
            'company_address' => null,
            'company_logo_url' => null,
            'currency' => 'USD',
            'date_format' => 'MMM d, y',
            'fiscal_year_start_month' => 1,
            'low_stock_threshold' => 10,
            'allow_registration' => true,
            'default_role' => SystemRole::Viewer->value,
        ];
    }

    /** Settings that may be exposed to unauthenticated visitors (login page). */
    public const PUBLIC_KEYS = ['company_name', 'company_logo_url', 'allow_registration', 'currency', 'date_format'];

    /** @return array<string, mixed> */
    public function all(): array
    {
        return Cache::rememberForever(self::CACHE_KEY, function () {
            $stored = Setting::query()->pluck('value', 'key')->all();

            return array_merge(self::defaults(), array_intersect_key($stored, self::defaults()));
        });
    }

    public function get(string $key, mixed $default = null): mixed
    {
        return $this->all()[$key] ?? $default;
    }

    /** @return array<string, mixed> */
    public function public(): array
    {
        return array_intersect_key($this->all(), array_flip(self::PUBLIC_KEYS));
    }

    /** @param array<string, mixed> $values */
    public function update(array $values): array
    {
        $values = array_intersect_key($values, self::defaults());

        DB::transaction(function () use ($values) {
            foreach ($values as $key => $value) {
                Setting::query()->updateOrCreate(['key' => $key], ['value' => $value]);
            }
        });

        Cache::forget(self::CACHE_KEY);

        return $this->all();
    }
}
