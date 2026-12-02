<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class PremiumServiceAsset extends Model
{
    protected $fillable = ['order_id', 'uploaded_by', 'asset_type', 'disk', 'path', 'mime_type', 'size_bytes', 'review_status', 'review_note', 'reviewed_at'];

    protected $casts = ['size_bytes' => 'integer', 'reviewed_at' => 'datetime'];

    protected $appends = ['url'];

    protected $hidden = ['disk', 'path'];

    public function getUrlAttribute(): string
    {
        if ($this->asset_type === 'verification_document' || $this->disk !== config('filesystems.property_image_disk', 'public')) {
            return '';
        }

        return Storage::disk($this->disk)->url($this->path);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(PremiumServiceOrder::class, 'order_id');
    }
}
