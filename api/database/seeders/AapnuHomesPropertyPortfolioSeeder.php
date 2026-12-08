<?php

namespace Database\Seeders;

use App\Models\Locality;
use App\Models\Property;
use App\Models\User;
use Illuminate\Database\Seeder;
use RuntimeException;

/** Imports the complete portfolio records supported by the current properties schema. */
class AapnuHomesPropertyPortfolioSeeder extends Seeder
{
    private const IMPORT_MARKER = 'AAPNU_PORTFOLIO_IMPORT';

    /** @var array<int, array<string, mixed>> */
    private const RECORDS = [
        1 => [
            'title' => '3 BHK Flat for Sale in Odhav, Ahmedabad',
            'description' => 'Semi-furnished 3 BHK flat for sale in Odhav, Ahmedabad. 165 var (1,485 sq. ft.), on the 3rd floor. Asking ₹58 lakh, negotiable. Contact AAPNU HOMES to arrange a viewing.',
            'locality' => 'Odhav',
            'private_address' => 'Odhav, Ahmedabad',
            'price' => 5800000,
            'price_negotiable' => true,
            'area_sqft' => 1485,
            'area_unit' => 'sqyd',
            'bedrooms' => 3,
            'floor_number' => 3,
            'furnishing' => 'semi_furnished',
            'moderation_note' => 'Source states 165 var. Confirm exact address, area type and supporting documents before publication.',
        ],
        2 => [
            'title' => 'Apartment for Sale in Chandlodiya, Ahmedabad',
            'description' => 'Semi-furnished apartment for sale in Chandlodiya, Ahmedabad, near Chandlodiya Railway Station. 80 sq. yards (720 sq. ft.) on the 4th floor. Asking ₹35 lakh, negotiable. Contact AAPNU HOMES for details.',
            'locality' => 'Chandlodiya',
            'private_address' => 'Chandlodiya, Ahmedabad',
            'pincode' => '382481',
            'price' => 3500000,
            'price_negotiable' => true,
            'area_sqft' => 720,
            'area_unit' => 'sqyd',
            'floor_number' => 4,
            'furnishing' => 'semi_furnished',
            'moderation_note' => 'Source states 80 sq. yards. Bedroom configuration was not supplied; confirm before publication.',
        ],
        3 => [
            'title' => 'Commercial Shop for Sale near C.G. Road, Navrangpura, Ahmedabad',
            'description' => 'Commercial shop for sale in Navrangpura, Ahmedabad, near C.G. Road. Fully furnished, double-height premises with 1,450 sq. ft., two personal bathrooms and car parking as stated in the portfolio. Asking ₹2.30 crore; slight negotiation is possible.',
            'property_type' => 'commercial',
            'locality' => 'Navrangpura',
            'private_address' => 'C.G. Road, Navrangpura, Ahmedabad',
            'price' => 23000000,
            'price_negotiable' => true,
            'area_sqft' => 1450,
            'area_unit' => 'sqft',
            'bathrooms' => 2,
            'furnishing' => 'fully_furnished',
            'moderation_note' => 'Portfolio reports double-height configuration, main-road facing, parking and owner-stated clear title. Independently verify legal documents and property details before publication.',
        ],
        4 => [
            'title' => '1 BHK Flat for Sale in Chandlodiya, Ahmedabad',
            'description' => 'Urgent sale: fully furnished 1 BHK flat in Chandlodiya, Ahmedabad. 75 sq. yards (675 sq. ft.); property age stated as 5 years. Asking ₹36 lakh. Contact AAPNU HOMES for details.',
            'locality' => 'Chandlodiya',
            'private_address' => 'Chandlodiya, Ahmedabad',
            'price' => 3600000,
            'area_sqft' => 675,
            'area_unit' => 'sqyd',
            'bedrooms' => 1,
            'furnishing' => 'fully_furnished',
            'property_age_years' => 5,
            'moderation_note' => 'Source states 75 sq. yards. Confirm exact address, area type and supporting documents before publication.',
        ],
        5 => [
            'title' => '3 BHK Flat for Sale in Chharodi, Ahmedabad',
            'description' => 'Urgent sale: 3 BHK flat in Chharodi near Chharodi Lake and SG Highway, Ahmedabad. 2,412 sq. ft. saleable area and approximately 1,179 sq. ft. carpet area as supplied. Amenities include a pool, landscaped areas, community hall and parking. Asking ₹1.05 crore, including all as supplied.',
            'locality' => 'Chharodi',
            'private_address' => 'Near Chharodi Lake, Chharodi, Ahmedabad',
            'price' => 10500000,
            'area_sqft' => 2412,
            'area_unit' => 'sqft',
            'bedrooms' => 3,
            'moderation_note' => 'Source states 2,412 sq. ft. saleable area and approximately 1,179 sq. ft. RERA carpet area; four units per floor. Floor details and payment schedule require confirmation. No media supplied.',
        ],
        6 => [
            'title' => '2 BHK Penthouse for Sale in Gota, Ahmedabad',
            'description' => 'Fully furnished 2 BHK penthouse for sale in Gota, Ahmedabad. The supplied area is 157 sq. yards plus 157 sq. yards; whether these figures should be combined is unconfirmed. Located on the 14th floor with a garden view. Asking ₹1.11 crore, negotiable.',
            'locality' => 'Gota',
            'private_address' => 'Gota, Ahmedabad',
            'price' => 11100000,
            'price_negotiable' => true,
            'area_sqft' => null,
            'area_unit' => 'sqyd',
            'bedrooms' => 2,
            'floor_number' => 14,
            'furnishing' => 'fully_furnished',
            'moderation_note' => 'Do not combine the two area figures until the owner confirms what each represents. Site visit requires prior arrangement.',
        ],
        7 => [
            'title' => 'Pre-Leased Commercial Property for Sale in Science City, Ahmedabad',
            'description' => 'Pre-leased commercial property for sale in Science City, Ahmedabad. The supplied details state 4,110 sq. ft. across three units on the second floor, road-side. Asking price, rent, tenant details, lease term and deposit were not supplied.',
            'property_type' => 'commercial',
            'locality' => 'Science City',
            'private_address' => 'Science City, Ahmedabad',
            'price' => null,
            'area_sqft' => 4110,
            'area_unit' => 'sqft',
            'floor_number' => 2,
            'moderation_note' => 'Unit references 209 / 210 / 211. Confirm asking price, rent, tenant, lease term, deposit, address and lease documents before publication.',
        ],
        8 => [
            'title' => 'Two Commercial Shops for Sale in Ujala Circle, Ahmedabad',
            'description' => 'Two commercial shops for sale in the Ujala Circle area of Ahmedabad. The asking price and area have not been supplied. Further property details require confirmation.',
            'property_type' => 'commercial',
            'locality' => 'Ujala Circle',
            'private_address' => 'Ujala Circle, Ahmedabad',
            'price' => null,
            'area_sqft' => null,
            'area_unit' => 'sqft',
            'moderation_note' => 'Private source unit reference: FF-3. The source gives no price or area. Confirm property address, asking price, area and ownership documents. Owner contact numbers were omitted from the supplied shareable portfolio.',
        ],
        9 => [
            'title' => 'Portfolio Listing 009 — Property Details Pending',
            'description' => 'A supplied portfolio entry lists ₹25,00,000 and notes Power of Attorney status. Property type, location, area, configuration and supporting property details were not supplied. Keep this record in draft until the documents and listing particulars are reviewed.',
            'listing_purpose' => null,
            'property_type' => null,
            'locality' => null,
            'private_address' => null,
            'price' => 2500000,
            'area_sqft' => null,
            'area_unit' => 'sqft',
            'moderation_note' => 'Power of Attorney is stated but not verified. Do not publish before reviewing the POA and receiving the missing property details.',
        ],
        10 => [
            'title' => '3 BHK Penthouse for Sale in Bopal, Ahmedabad',
            'description' => '3 BHK penthouse for sale in Bopal, Ahmedabad. The supplied approximate area is 300–350 sq. yards, but whether this is plot, built-up or saleable area is unconfirmed. Includes two terraces. Property age stated as 21 years. Asking ₹63 lakh.',
            'locality' => 'Bopal',
            'private_address' => 'Bopal, Ahmedabad',
            'price' => 6300000,
            'area_sqft' => null,
            'area_unit' => 'sqyd',
            'bedrooms' => 3,
            'property_age_years' => 21,
            'moderation_note' => 'Confirm the area measurement type and exact area before publication. The supplied portfolio notes two terraces.',
        ],
        11 => [
            'title' => '3 BHK Apartment for Sale in New Vastral, Ahmedabad',
            'description' => '3 BHK apartment for sale in New Vastral, Ahmedabad, near Om Circle. Supplied inclusions: two air conditioners (LG and Daikin), 55-inch LG smart TV, 600L LG double-door refrigerator, LG water purifier, LG washing machine and LG music system. Personal rooftop solar is also stated. Asking ₹67 lakh; area was not supplied.',
            'locality' => 'New Vastral',
            'private_address' => 'New Vastral, Ahmedabad',
            'price' => 6700000,
            'area_sqft' => null,
            'area_unit' => 'sqft',
            'bedrooms' => 3,
            'moderation_note' => 'Confirm appliance condition, rooftop solar ownership and usage rights, and the status of the garden development before publication. Area was not supplied.',
        ],
        12 => [
            'title' => '2 BHK Penthouse for Sale in Vastral, Ahmedabad',
            'description' => 'Urgent sale: fully furnished 2 BHK penthouse in Vastral, Ahmedabad. 134 var (1,206 sq. ft.); described by the seller as airy, well ventilated and road-touch. Asking ₹44 lakh. Contact AAPNU HOMES for details.',
            'locality' => 'Vastral',
            'private_address' => 'Vastral, Ahmedabad',
            'price' => 4400000,
            'area_sqft' => 1206,
            'area_unit' => 'sqyd',
            'bedrooms' => 2,
            'furnishing' => 'fully_furnished',
            'moderation_note' => 'Source states 134 var. A video was mentioned but no video file was supplied. Confirm exact address and supporting documents before publication.',
        ],
    ];

    public function run(): void
    {
        $ownerEmail = trim((string) env('AAPNU_SEED_OWNER_EMAIL', ''));
        if ($ownerEmail === '') {
            throw new RuntimeException('Set AAPNU_SEED_OWNER_EMAIL to the existing active owner account before running this seeder.');
        }

        $owner = User::query()
            ->where('email', $ownerEmail)
            ->where('role', User::ROLE_OWNER)
            ->where('is_active', true)
            ->first();

        if (! $owner) {
            throw new RuntimeException('AAPNU_SEED_OWNER_EMAIL must match an existing active owner account.');
        }

        $created = 0;
        $alreadyImported = 0;

        foreach (self::RECORDS as $reference => $record) {
            $marker = self::IMPORT_MARKER.':'.sprintf('%03d', $reference);
            if (Property::query()->where('moderation_note', 'like', '%'.$marker.'%')->exists()) {
                $alreadyImported++;

                continue;
            }

            $locality = $record['locality'] ? Locality::findOrCreateByName($record['locality']) : null;
            Property::query()->create([
                'owner_id' => $owner->id,
                'title' => $record['title'],
                'description' => $record['description'],
                'listing_purpose' => array_key_exists('listing_purpose', $record) ? $record['listing_purpose'] : 'sale',
                'property_type' => array_key_exists('property_type', $record) ? $record['property_type'] : 'apartment',
                'locality_id' => $locality?->id,
                'public_address' => $locality ? $locality->name.', Ahmedabad' : null,
                'private_address' => $record['private_address'] ?? null,
                'pincode' => $record['pincode'] ?? null,
                'price' => $record['price'],
                'price_negotiable' => $record['price_negotiable'] ?? false,
                'area_sqft' => $record['area_sqft'],
                'area_unit' => $record['area_unit'] ?? 'sqft',
                'bedrooms' => $record['bedrooms'] ?? null,
                'floor_number' => $record['floor_number'] ?? null,
                'furnishing' => $record['furnishing'] ?? null,
                'property_age_years' => $record['property_age_years'] ?? null,
                'status' => 'draft',
                'moderation_note' => $marker.' | '.$record['moderation_note'],
            ]);

            $created++;
        }

        $this->command?->info("Portfolio import complete: {$created} drafts created; {$alreadyImported} existing imports left unchanged.");
        $this->command?->warn('Record 014 remains unseeded because its supplied area is in vigha and no confirmed conversion or area measurement was provided. Record 013 was not supplied.');
        $this->command?->warn('All imported listings remain drafts. Attach authorized media and have an administrator review and approve them before publication.');
    }
}
