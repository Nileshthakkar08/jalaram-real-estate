<?php

namespace App\Http\Requests;

use App\Models\Locality;
use App\Models\Property;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** Listing fields editable by owners (and by admins on their behalf). */
class OwnerPropertyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Ownership is checked by PropertyPolicy in the controller.
    }

    protected function prepareForValidation(): void
    {
        foreach (['title', 'description', 'public_address', 'private_address', 'locality_name'] as $field) {
            if (is_string($this->{$field})) {
                $this->merge([$field => trim(strip_tags($this->{$field}))]);
            }
        }
    }

    public function rules(): array
    {
        $isPlot = $this->input('property_type') === 'plot';
        $isCommercialShop = $this->input('property_type') === 'commercial';

        return [
            'title' => ['required', 'string', 'min:10', 'max:160'],
            'description' => ['nullable', 'string', 'max:5000'],
            'listing_purpose' => ['required', Rule::in(Property::PURPOSES)],
            'property_type' => ['required', Rule::in(Property::TYPES)],
            'land_type' => ['nullable', Rule::in(Property::LAND_TYPES)],
            // Either pick a locality from the list, or type one in ("Other").
            'locality_id' => ['nullable', 'required_without:locality_name', 'integer', Rule::exists('localities', 'id')->where('is_active', true)],
            'locality_name' => ['nullable', 'required_without:locality_id', 'string', 'min:2', 'max:80', 'regex:/^[\pL\pN .,\'()&-]+$/u'],
            'public_address' => ['required', 'string', 'max:200'],
            'private_address' => ['nullable', 'string', 'max:300'],
            'pincode' => ['nullable', 'digits:6'],
            'price' => ['required', 'numeric', 'min:1000', 'max:9999999999'],
            'security_deposit' => ['nullable', 'numeric', 'min:0', 'max:9999999999', Rule::prohibitedIf($this->input('listing_purpose') === 'sale')],
            'maintenance_charges' => ['nullable', 'numeric', 'min:0', 'max:9999999'],
            'price_negotiable' => ['boolean'],
            // Up to ~2,300 acres, so large farmland fits.
            'area_sqft' => ['required', 'integer', 'min:50', 'max:100000000'],
            'area_unit' => ['nullable', Rule::in(array_keys(Property::AREA_UNITS))],
            'bedrooms' => [$isPlot || $isCommercialShop ? 'nullable' : 'required', 'integer', 'between:0,20'],
            'bathrooms' => ['nullable', 'integer', 'between:0,20'],
            'balconies' => ['nullable', 'integer', 'between:0,20'],
            'floor_number' => ['nullable', 'integer', 'between:-3,200'],
            'total_floors' => ['nullable', 'integer', 'between:1,200'],
            'furnishing' => ['nullable', Rule::in(Property::FURNISHING)],
            'facing' => ['nullable', Rule::in(Property::FACING)],
            'property_age_years' => ['nullable', 'integer', 'between:0,150'],
            'available_from' => ['nullable', 'date'],
            'owner_contact_name' => ['nullable', 'string', 'max:120'],
            'owner_contact_phone' => ['nullable', 'string', 'regex:/^\+?[0-9\s\-()]{10,20}$/'],
            'owner_contact_email' => ['nullable', 'email', 'max:160'],
            'amenity_ids' => ['nullable', 'array', 'max:50'],
            'amenity_ids.*' => ['integer', Rule::exists('amenities', 'id')->where('is_active', true)],
        ];
    }

    public function messages(): array
    {
        return [
            'locality_id.required_without' => 'Choose a locality, or select "Other" and type the area name.',
            'locality_name.required_without' => 'Type the area name.',
            'locality_name.regex' => 'Use letters, numbers, spaces and basic punctuation only.',
        ];
    }

    /** Callers run this inside a DB transaction: a typed-in locality may be created here. */
    public function propertyData(): array
    {
        $data = $this->safe()->only(Property::OWNER_EDITABLE);
        if (empty($data['locality_id']) && filled($this->input('locality_name'))) {
            $data['locality_id'] = Locality::findOrCreateByName($this->input('locality_name'))->id;
        }
        $data['description'] ??= '';
        $data['price_negotiable'] = $this->boolean('price_negotiable');
        if (($data['listing_purpose'] ?? null) === 'sale') {
            $data['security_deposit'] = null;
        }
        $data['area_unit'] ??= 'sqft';
        if (($data['property_type'] ?? null) === 'plot') {
            foreach (Property::BUILDING_ONLY as $field) {
                $data[$field] = null;
            }
        } else {
            $data['land_type'] = null;
        }

        return $data;
    }
}
