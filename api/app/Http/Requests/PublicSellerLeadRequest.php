<?php

namespace App\Http\Requests;

use App\Models\Property;
use Illuminate\Validation\Rule;

/**
 * Quick "sell or rent out my property" form for visitors without an owner account.
 * It creates a lead for the team to call back; it never creates a listing or an account.
 */
class PublicSellerLeadRequest extends PublicEnquiryRequest
{
    public const PURPOSE_LABELS = ['sale' => 'Sell', 'rent' => 'Rent out'];

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();
        $this->merge([
            'interest' => 'sell',
            'property_id' => null,
            'details' => is_string($this->details) ? trim(strip_tags($this->details)) : $this->details,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return array_merge(parent::rules(), [
            'email' => ['required', 'email:rfc', 'max:160'],
            'preferred_locality_id' => ['required', 'integer', 'exists:localities,id'],
            'listing_purpose' => ['required', Rule::in(array_keys(self::PURPOSE_LABELS))],
            'property_type' => ['required', Rule::in(Property::TYPES)],
            'area_sqft' => ['nullable', 'integer', 'between:50,1000000'],
            'expected_price' => ['nullable', 'integer', 'between:1000,999999999999'],
            'details' => ['nullable', 'string', 'max:1000'],
        ]);
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return array_merge(parent::messages(), [
            'email.required' => 'Enter your email address.',
            'preferred_locality_id.required' => 'Choose the area your property is in.',
            'listing_purpose.required' => 'Choose whether you want to sell or rent out.',
            'property_type.required' => 'Choose the property type.',
        ]);
    }

    /**
     * Lead attributes, with the property details written into the requirements for the team.
     *
     * @return array<string, mixed>
     */
    public function leadData(): array
    {
        $data = $this->validated();
        $summary = array_filter([
            self::PURPOSE_LABELS[$data['listing_purpose']],
            ucwords(str_replace('_', ' ', $data['property_type'])),
            filled($data['preferred_bhk'] ?? null) ? $data['preferred_bhk'].' BHK' : null,
            filled($data['area_sqft'] ?? null) ? $data['area_sqft'].' sq ft' : null,
            filled($data['expected_price'] ?? null) ? 'Expected ₹'.number_format($data['expected_price']) : null,
        ]);

        $requirements = implode(' · ', $summary).(filled($data['details'] ?? null) ? "\n\n".$data['details'] : '');

        // The message carries the same text so a repeat submission keeps it in the lead's activity note.
        return array_merge(parent::leadData(), [
            'interest' => 'sell',
            'property_id' => null,
            'budget_min' => null,
            'budget_max' => null,
            'message' => $requirements,
            'requirements' => $requirements,
        ]);
    }
}
