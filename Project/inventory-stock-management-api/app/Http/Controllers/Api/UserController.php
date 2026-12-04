<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class UserController extends Controller
{
    // Public: Validasi akun & ajukan reset password ke Administrator
    public function requestReset(Request $request)
    {
        $validated = $request->validate([
            'email' => ['required', 'email'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $user = User::where('email', $validated['email'])->first();

        if (!$user) {
            return response()->json([
                'message' => 'Email tidak terdaftar. Akun tidak ditemukan di sistem.',
            ], 404);
        }

        if ($user->reset_requested_at) {
            return response()->json([
                'message' => "Permintaan reset password untuk akun {$user->name} sudah dikirim sebelumnya dan sedang menunggu tindakan Administrator.",
            ], 422);
        }

        $user->update([
            'reset_requested_at' => now(),
            'reset_request_note' => $validated['note'] ?? null,
        ]);

        return response()->json([
            'message' => "Permintaan reset password untuk akun {$user->name} ({$user->email}) berhasil dikirim ke Administrator.",
        ]);
    }

    // Admin: Daftar akun & pengajuan reset password
    public function index(Request $request)
    {
        if ($request->user()?->role !== 'administrator') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $query = User::query()
            ->select([
                'id',
                'name',
                'email',
                'role',
                'reset_requested_at',
                'reset_request_note',
                'must_change_password',
                'created_at',
            ])
            ->orderByRaw('reset_requested_at IS NULL ASC')
            ->orderByDesc('reset_requested_at')
            ->orderBy('name');

        if ($request->boolean('only_requests')) {
            $query->whereNotNull('reset_requested_at');
        }

        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        }

        return response()->json([
            'data' => $query->get(),
        ]);
    }

    // Admin: Generate password sementara untuk user
    public function resetPassword(Request $request, User $user)
    {
        if ($request->user()?->role !== 'administrator') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        if ($request->user()->id === $user->id) {
            return response()->json([
                'message' => 'Gunakan menu Account & Profile untuk mengubah password akun Anda sendiri.',
            ], 422);
        }

        $temporaryPassword = 'ISM-' . strtoupper(Str::random(4)) . random_int(10, 99);

        $user->update([
            'password' => Hash::make($temporaryPassword),
            'reset_requested_at' => null,
            'reset_request_note' => null,
            'must_change_password' => true,
        ]);

        // Putus sesi token lama milik user tersebut
        $user->tokens()->delete();

        return response()->json([
            'message' => "Password untuk {$user->name} berhasil di-reset.",
            'temporary_password' => $temporaryPassword,
            'user' => $user->only(['id', 'name', 'email', 'role']),
        ]);
    }

    // Admin: Tolak / abaikan permintaan reset yang tidak valid
    public function dismissReset(Request $request, User $user)
    {
        if ($request->user()?->role !== 'administrator') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $user->update([
            'reset_requested_at' => null,
            'reset_request_note' => null,
        ]);

        return response()->json([
            'message' => 'Permintaan reset password telah dihapus.',
        ]);
    }
}