<?php

namespace App\Http\Requests;

use App\Models\Lead;
use App\Models\Property;
use Illuminate\Validation\Validator;

/**
 * Full listing submitted from the website by a visitor without an owner account.
 * The listing waits for the team to verify it; the visitor's details stay private to the team.
 */
class PublicPropertySubmissionRequest extends OwnerPropertyRequest
{
    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();
        $this->merge([
            'contact_name' => is_string($this->contact_name) ? trim(strip_tags($this->contact_name)) : $this->contact_name,
            'contact_email' => is_string($this->contact_email) && trim($this->contact_email) === '' ? null : $this->contact_email,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        $rules = parent::rules();
        // The visitor's own details replace the account-based contact fields.
        unset($rules['owner_contact_name'], $rules['owner_contact_phone'], $rules['owner_contact_email']);

        return array_merge($rules, [
            'description' => ['required', 'string', 'min:30', 'max:5000'],
            'contact_name' => ['required', 'string', 'min:2', 'max:120'],
            'contact_phone' => ['required', 'string', 'regex:/^\+?[0-9\s\-()]{10,20}$/'],
            'contact_email' => ['required', 'email:rfc', 'max:160'],
            'images' => ['required', 'array', 'min:1', 'max:'.Property::MAX_IMAGES],
            'images.*' => ['required', 'file', 'max:5120', 'mimes:jpg,jpeg,png,webp', 'mimetypes:image/jpeg,image/png,image/webp'],
            'source_page' => ['nullable', 'string', 'max:255'],
            'utm_source' => ['nullable', 'string', 'max:100'],
            'utm_medium' => ['nullable', 'string', 'max:100'],
            'utm_campaign' => ['nullable', 'string', 'max:100'],
            'consent_contact' => ['accepted'],
            // Honeypot: real users never see or fill this field.
            'website' => ['nullable', 'max:0'],
        ]);
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return array_merge(parent::messages(), [
            'description.required' => 'Describe the property in at least 30 characters.',
            'description.min' => 'Describe the property in at least 30 characters.',
            'contact_name.required' => 'Enter your name.',
            'contact_phone.required' => 'Enter your phone number.',
            'contact_phone.regex' => 'Enter a valid phone number with at least 10 digits.',
            'contact_email.required' => 'Enter your email address.',
            'images.required' => 'Add at least one photo of the property.',
            'images.max' => 'You can add up to '.Property::MAX_IMAGES.' photos.',
            'images.*.max' => 'Each photo must be 5 MB or smaller.',
            'images.*.mimes' => 'Photos must be JPEG, PNG or WebP.',
            'images.*.mimetypes' => 'Photos must be JPEG, PNG or WebP.',
            'consent_contact.accepted' => 'Please agree to be contacted about your property.',
            'website.max' => 'Your submission could not be accepted.',
        ]);
    }

    /**
     * @return array<int, callable>
     */
    public function after(): array
    {
        return [function (Validator $validator) {
            if (strlen(Lead::normalizePhone((string) $this->contact_phone)) < 10) {
                $validator->errors()->add('contact_phone', 'Enter a valid phone number with at least 10 digits.');
            }
        }];
    }

    /**
     * Listing attributes; the visitor's details become the private contact for visits.
     * Callers run this inside a DB transaction (a typed-in locality may be created).
     *
     * @return array<string, mixed>
     */
    public function propertyData(): array
    {
        return array_merge(parent::propertyData(), [
            'owner_contact_name' => $this->validated('contact_name'),
            'owner_contact_phone' => $this->validated('contact_phone'),
            'owner_contact_email' => $this->validated('contact_email'),
        ]);
    }

    /**
     * Lead for the team to call the visitor and verify the listing.
     *
     * @return array<string, mixed>
     */
    public function leadData(Property $property): array
    {
        $data = $this->validated();
        $bedrooms = $data['bedrooms'] ?? null;
        $summary = implode(' · ', array_filter([
            'Listing '.$property->reference_code.' submitted from the website without an account',
            PublicSellerLeadRequest::PURPOSE_LABELS[$property->listing_purpose],
            ucwords(str_replace('_', ' ', $property->property_type)),
            $bedrooms ? $bedrooms.' BHK' : null,
            $property->area_sqft.' sq ft',
            '₹'.number_format((float) $property->price),
        ]));
        $requirements = $summary."\n\nVerify the owner and the property, then approve the listing under Properties.";

        return [
            'name' => $data['contact_name'],
            'phone' => $data['contact_phone'],
            'email' => $data['contact_email'],
            'interest' => 'sell',
            'property_id' => null,
            'preferred_locality_id' => $property->locality_id,
            'preferred_bhk' => $bedrooms !== null && $bedrooms >= 1 && $bedrooms <= 10 ? $bedrooms : null,
            'message' => $requirements,
            'requirements' => $requirements,
            'source' => 'website',
            'source_page' => $data['source_page'] ?? null,
            'utm_source' => $data['utm_source'] ?? null,
            'utm_medium' => $data['utm_medium'] ?? null,
            'utm_campaign' => $data['utm_campaign'] ?? null,
            'consent_contact' => true,
            'consent_marketing' => false,
            'ip_address' => $this->ip(),
        ];
    }
}
