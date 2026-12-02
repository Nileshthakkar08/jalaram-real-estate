<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PremiumService extends Model
{
    use HasFactory;

    protected $fillable = ['key', 'name', 'service_type', 'description', 'inclusions', 'price', 'pricing_unit', 'duration_days', 'is_active', 'display_order', 'cta_destination'];

    protected $casts = ['inclusions' => 'array', 'price' => 'decimal:2', 'is_active' => 'boolean'];

    public function orders(): HasMany
    {
        return $this->hasMany(PremiumServiceOrder::class);
    }
}
