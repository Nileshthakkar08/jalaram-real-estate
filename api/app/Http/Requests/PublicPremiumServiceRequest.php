<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class PublicPremiumServiceRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        foreach (['customer_name', 'customer_phone', 'property_location', 'customer_message'] as $field) {
            if (is_string($this->input($field))) {
                $this->merge([$field => trim(strip_tags($this->input($field)))]);
            }
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'service_type' => ['required', Rule::in(['featured', 'media', 'verification', 'priority_marketing'])],
            'premium_service_id' => ['nullable', 'integer', 'exists:premium_services,id'],
            'submission_token' => ['required', 'uuid'],
            'customer_name' => ['required', 'string', 'min:2', 'max:120'],
            'customer_phone' => ['required', 'string', 'regex:/^\\+?[0-9\\s\\-()]{10,20}$/'],
            'property_location' => ['required', 'string', 'min:2', 'max:180'],
            'customer_message' => ['required', 'string', 'min:2', 'max:3000'],
            'consent_contact' => ['accepted'],
            'website' => ['nullable', 'max:0'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            $digits = preg_replace('/\\D+/', '', (string) $this->input('customer_phone')) ?? '';
            if (! preg_match('/^(?:91)?[6-9][0-9]{9}$/', $digits)) {
                $validator->errors()->add('customer_phone', 'Enter a valid Indian mobile number.');
            }
        }];
    }
}
