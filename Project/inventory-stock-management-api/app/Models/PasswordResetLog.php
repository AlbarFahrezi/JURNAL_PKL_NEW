<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class PasswordResetLog extends Model
{
    protected $fillable = [
        'admin_id',
        'target_user_id',
        'action_type',
        'photo_path',
        'reason',
        'ip_address',
        'user_agent',
    ];

    protected $appends = ['photo_url'];

    public function getPhotoUrlAttribute(): ?string
    {
        if (!$this->photo_path) {
            return null;
        }

        return asset(Storage::url($this->photo_path));
    }

    public function admin()
    {
        return $this->belongsTo(User::class, 'admin_id');
    }

    public function targetUser()
    {
        return $this->belongsTo(User::class, 'target_user_id');
    }
}