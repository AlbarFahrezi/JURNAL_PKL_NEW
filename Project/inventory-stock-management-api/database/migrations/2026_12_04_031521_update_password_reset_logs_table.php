<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('password_reset_logs')) {
            Schema::create('password_reset_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('admin_id')->nullable()->constrained('users')->nullOnDelete();
                $table->foreignId('target_user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('action_type', 50)->default('force_reset');
                $table->string('photo_path');
                $table->string('reason', 255);
                $table->string('ip_address', 45)->nullable();
                $table->text('user_agent')->nullable();
                $table->timestamps();
            });
            return;
        }

        Schema::table('password_reset_logs', function (Blueprint $table) {
            if (!Schema::hasColumn('password_reset_logs', 'admin_id')) {
                $table->foreignId('admin_id')->nullable()->after('id')->constrained('users')->nullOnDelete();
            }
            if (!Schema::hasColumn('password_reset_logs', 'target_user_id')) {
                $table->foreignId('target_user_id')->nullable()->after('admin_id')->constrained('users')->nullOnDelete();
            }
            if (!Schema::hasColumn('password_reset_logs', 'action_type')) {
                $table->string('action_type', 50)->default('force_reset')->after('target_user_id');
            }
            if (!Schema::hasColumn('password_reset_logs', 'photo_path')) {
                $table->string('photo_path')->nullable()->after('action_type');
            }
            if (!Schema::hasColumn('password_reset_logs', 'reason')) {
                $table->string('reason', 255)->nullable()->after('photo_path');
            }
            if (!Schema::hasColumn('password_reset_logs', 'ip_address')) {
                $table->string('ip_address', 45)->nullable()->after('reason');
            }
            if (!Schema::hasColumn('password_reset_logs', 'user_agent')) {
                $table->text('user_agent')->nullable()->after('ip_address');
            }
        });

        // Ubah kolom bawaan lama (jika ada) menjadi nullable agar tidak error saat insert
        if (Schema::hasColumn('password_reset_logs', 'email')) {
            DB::statement('ALTER TABLE `password_reset_logs` MODIFY `email` VARCHAR(255) NULL');
        }
        if (Schema::hasColumn('password_reset_logs', 'token')) {
            DB::statement('ALTER TABLE `password_reset_logs` MODIFY `token` VARCHAR(255) NULL');
        }
    }

    public function down(): void
    {
        //
    }
};