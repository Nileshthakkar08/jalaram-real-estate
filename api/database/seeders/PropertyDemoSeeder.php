<?php

namespace Database\Seeders;

use App\Models\Locality;
use App\Models\Property;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use RuntimeException;

class PropertyDemoSeeder extends Seeder
{
    public function run(): void
    {
        // Use the owner account you have already created.
        $owner = User::query()->first();

        if (! $owner) {
            throw new RuntimeException(
                'No owner account found. Create an owner account first.'
            );
        }

        $localities = Locality::query()->get()->keyBy('name');

        if ($localities->isEmpty()) {
            throw new RuntimeException(
                'No localities found. Seed localities first.'
            );
        }

        $ownerName = $owner->name ?? 'Demo Owner';

        $properties = [
            [
                'title' => 'Demo 2 BHK Apartment in Vastral',
                'listing_purpose' => 'sale',
                'property_type' => 'apartment',
                'locality' => 'Vastral',
                'price' => 4200000,
                'area_sqft' => 1100,
                'bedrooms' => 2,
                'bathrooms' => 2,
                'balconies' => 1,
                'floor_number' => 4,
                'total_floors' => 7,
                'furnishing' => 'semi_furnished',
                'facing' => 'East',
                'property_age_years' => 2,
                'featured' => true,
            ],
            [
                'title' => 'Demo 3 BHK Premium Apartment in Satellite',
                'listing_purpose' => 'sale',
                'property_type' => 'apartment',
                'locality' => 'Satellite',
                'price' => 9500000,
                'area_sqft' => 1650,
                'bedrooms' => 3,
                'bathrooms' => 3,
                'balconies' => 2,
                'floor_number' => 5,
                'total_floors' => 10,
                'furnishing' => 'fully_furnished',
                'facing' => 'North',
                'property_age_years' => 3,
                'featured' => true,
            ],
            [
                'title' => 'Demo 2 BHK Apartment in Bodakdev',
                'listing_purpose' => 'sale',
                'property_type' => 'apartment',
                'locality' => 'Bodakdev',
                'price' => 6500000,
                'area_sqft' => 1250,
                'bedrooms' => 2,
                'bathrooms' => 2,
                'balconies' => 1,
                'floor_number' => 3,
                'total_floors' => 8,
                'furnishing' => 'semi_furnished',
                'facing' => 'West',
                'property_age_years' => 4,
                'featured' => false,
            ],
            [
                'title' => 'Demo 4 BHK Luxury Villa in Shela',
                'listing_purpose' => 'sale',
                'property_type' => 'villa',
                'locality' => 'Shela',
                'price' => 18500000,
                'area_sqft' => 2800,
                'bedrooms' => 4,
                'bathrooms' => 4,
                'balconies' => 2,
                'floor_number' => 0,
                'total_floors' => 2,
                'furnishing' => 'fully_furnished',
                'facing' => 'East',
                'property_age_years' => 1,
                'featured' => true,
            ],
            [
                'title' => 'Demo Residential Plot in Gota',
                'listing_purpose' => 'sale',
                'property_type' => 'plot',
                'locality' => 'Gota',
                'price' => 5500000,
                'area_sqft' => 1500,
                'bedrooms' => null,
                'bathrooms' => null,
                'balconies' => null,
                'floor_number' => null,
                'total_floors' => null,
                'furnishing' => null,
                'facing' => 'North',
                'property_age_years' => null,
                'featured' => false,
            ],
            [
                'title' => 'Demo 3 BHK Apartment in Prahlad Nagar',
                'listing_purpose' => 'sale',
                'property_type' => 'apartment',
                'locality' => 'Prahlad Nagar',
                'price' => 11500000,
                'area_sqft' => 1800,
                'bedrooms' => 3,
                'bathrooms' => 3,
                'balconies' => 2,
                'floor_number' => 6,
                'total_floors' => 12,
                'furnishing' => 'semi_furnished',
                'facing' => 'North',
                'property_age_years' => 2,
                'featured' => false,
            ],
            [
                'title' => 'Demo 2 BHK Apartment for Rent in Vastral',
                'listing_purpose' => 'rent',
                'property_type' => 'apartment',
                'locality' => 'Vastral',
                'price' => 12000,
                'area_sqft' => 1000,
                'bedrooms' => 2,
                'bathrooms' => 2,
                'balconies' => 1,
                'floor_number' => 2,
                'total_floors' => 7,
                'furnishing' => 'unfurnished',
                'facing' => 'East',
                'property_age_years' => 3,
                'featured' => false,
            ],
            [
                'title' => 'Demo 3 BHK Furnished Flat for Rent in Satellite',
                'listing_purpose' => 'rent',
                'property_type' => 'apartment',
                'locality' => 'Satellite',
                'price' => 35000,
                'area_sqft' => 1600,
                'bedrooms' => 3,
                'bathrooms' => 3,
                'balconies' => 2,
                'floor_number' => 4,
                'total_floors' => 10,
                'furnishing' => 'fully_furnished',
                'facing' => 'North',
                'property_age_years' => 3,
                'featured' => false,
            ],
            [
                'title' => 'Demo 1 BHK Apartment for Rent in Bodakdev',
                'listing_purpose' => 'rent',
                'property_type' => 'apartment',
                'locality' => 'Bodakdev',
                'price' => 18000,
                'area_sqft' => 700,
                'bedrooms' => 1,
                'bathrooms' => 1,
                'balconies' => 1,
                'floor_number' => 3,
                'total_floors' => 8,
                'furnishing' => 'semi_furnished',
                'facing' => 'West',
                'property_age_years' => 5,
                'featured' => false,
            ],
            [
                'title' => 'Demo 4 BHK Villa for Rent in Shela',
                'listing_purpose' => 'rent',
                'property_type' => 'villa',
                'locality' => 'Shela',
                'price' => 55000,
                'area_sqft' => 2600,
                'bedrooms' => 4,
                'bathrooms' => 4,
                'balconies' => 2,
                'floor_number' => 0,
                'total_floors' => 2,
                'furnishing' => 'fully_furnished',
                'facing' => 'East',
                'property_age_years' => 1,
                'featured' => false,
            ],
            [
                'title' => 'Demo 2 BHK Independent House in Gota',
                'listing_purpose' => 'sale',
                'property_type' => 'independent_house',
                'locality' => 'Gota',
                'price' => 7200000,
                'area_sqft' => 1350,
                'bedrooms' => 2,
                'bathrooms' => 2,
                'balconies' => 1,
                'floor_number' => 0,
                'total_floors' => 2,
                'furnishing' => 'unfurnished',
                'facing' => 'South',
                'property_age_years' => 6,
                'featured' => false,
            ],
            [
                'title' => 'Demo 3 BHK Apartment for Rent in Prahlad Nagar',
                'listing_purpose' => 'rent',
                'property_type' => 'apartment',
                'locality' => 'Prahlad Nagar',
                'price' => 32000,
                'area_sqft' => 1550,
                'bedrooms' => 3,
                'bathrooms' => 3,
                'balconies' => 2,
                'floor_number' => 5,
                'total_floors' => 12,
                'furnishing' => 'semi_furnished',
                'facing' => 'North',
                'property_age_years' => 2,
                'featured' => false,
            ],
        ];

        $created = 0;
        $skipped = 0;

        foreach ($properties as $index => $data) {
            $localityName = $data['locality'];
            $locality = $localities->get($localityName);

            if (! $locality) {
                $this->command->warn(
                    "Skipping {$data['title']}: locality '{$localityName}' not found."
                );
                $skipped++;

                continue;
            }

            $slug = Str::slug($data['title']);
            $featured = $data['featured'];

            $attributes = [
                'owner_id' => $owner->id,
                'reference_code' => 'DEMO-'.str_pad((string) ($index + 1), 4, '0', STR_PAD_LEFT),
                'title' => $data['title'],
                'slug' => $slug,
                'description' => 'DEMO DATA ONLY: This sample property was created for website development and testing. It is not a verified or genuine property offer.',
                'listing_purpose' => $data['listing_purpose'],
                'property_type' => $data['property_type'],
                'locality_id' => $locality->id,
                'public_address' => 'Demo location, '.$localityName.', Ahmedabad',
                'private_address' => 'DEMO ONLY - '.$localityName.', Ahmedabad',
                'pincode' => null,
                'price' => $data['price'],
                'security_deposit' => $data['listing_purpose'] === 'rent'
                    ? $data['price'] * 2
                    : null,
                'maintenance_charges' => null,
                'price_negotiable' => true,
                'area_sqft' => $data['area_sqft'],
                'bedrooms' => $data['bedrooms'],
                'bathrooms' => $data['bathrooms'],
                'balconies' => $data['balconies'],
                'floor_number' => $data['floor_number'],
                'total_floors' => $data['total_floors'],
                'furnishing' => $data['furnishing'],
                'facing' => $data['facing'],
                'property_age_years' => $data['property_age_years'],
                'available_from' => now()->toDateString(),
                'owner_contact_name' => $ownerName,
                'owner_contact_phone' => null,
                'owner_contact_email' => $owner->email,
                'status' => 'published',
                'is_featured' => $featured,
                'submitted_at' => now(),
                'published_at' => now(),
                'expires_at' => now()->addDays(90),
            ];

            $property = Property::query()->firstOrCreate(
                ['slug' => $slug],
                $attributes
            );

            if ($property->wasRecentlyCreated) {
                $created++;
            } else {
                $skipped++;
            }
        }

        $this->command->info("Created: {$created} demo properties.");
        $this->command->info("Skipped: {$skipped} existing or missing-locality properties.");
        $this->command->warn('These records are DEMO DATA. Do not publish them as genuine property offers.');
    }
}
