<?php

namespace App\Http\Resources;

use App\Models\Customer;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Customer
 *
 * Revenue statistics are present when the query added them (Customer::withRevenueStats()).
 */
class CustomerResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $hasStats = array_key_exists('lifetime_revenue', $this->resource->getAttributes());

        return [
            'id' => $this->id,
            'customer_number' => $this->customer_number,
            'type' => $this->type->value,
            'name' => $this->name,
            'company_name' => $this->company_name,
            'display_name' => $this->display_name,
            'tax_number' => $this->tax_number,
            'email' => $this->email,
            'phone' => $this->phone,
            'website' => $this->website,
            'address_line1' => $this->address_line1,
            'address_line2' => $this->address_line2,
            'city' => $this->city,
            'region' => $this->region,
            'postal_code' => $this->postal_code,
            'country' => $this->country,
            'status' => $this->status->value,
            'notes' => $this->notes,
            'stats' => $this->when($hasStats, fn () => [
                'lifetime_revenue' => bcadd((string) ($this->lifetime_revenue ?? '0'), '0', 2),
                'transactions_count' => (int) $this->transactions_count,
                'last_transaction_date' => $this->last_transaction_date,
            ]),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
