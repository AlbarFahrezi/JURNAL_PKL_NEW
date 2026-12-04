<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('reset_requested_at')->nullable()->after('password');
            $table->string('reset_request_note')->nullable()->after('reset_requested_at');
            $table->boolean('must_change_password')->default(false)->after('reset_request_note');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn([
                'reset_requested_at',
                'reset_request_note',
                'must_change_password',
            ]);
        });
    }
};