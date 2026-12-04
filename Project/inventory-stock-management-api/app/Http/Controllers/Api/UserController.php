<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PasswordResetLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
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

    // Authenticated (Operator & Admin): Ubah password memakai password saat ini / sementara
    public function changePassword(Request $request)
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'current_password.required' => 'Password saat ini / sementara wajib diisi.',
            'password.required' => 'Password baru wajib diisi.',
            'password.min' => 'Password baru minimal harus 8 karakter.',
            'password.confirmed' => 'Konfirmasi password baru tidak cocok.',
        ]);

        $user = $request->user();

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json([
                'message' => 'Password saat ini / sementara tidak sesuai.',
            ], 422);
        }

        if (Hash::check($validated['password'], $user->password)) {
            return response()->json([
                'message' => 'Password baru tidak boleh sama dengan password sementara atau password lama.',
            ], 422);
        }

        $user->update([
            'password' => Hash::make($validated['password']),
            'must_change_password' => false,
            'reset_requested_at' => null,
            'reset_request_note' => null,
        ]);

        return response()->json([
            'message' => 'Password berhasil diperbarui.',
            'user' => $user->fresh(),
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

    // Admin: Daftarkan / buat akun pengguna baru (Operator atau Administrator)
    public function store(Request $request)
    {
        if ($request->user()?->role !== 'administrator') {
            return response()->json(['message' => 'Akses ditolak. Hanya Administrator yang dapat membuat akun baru.'], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users,email'],
            'role' => ['required', 'in:operator,administrator'],
            'password' => ['required', 'string', 'min:8'],
            'must_change_password' => ['nullable', 'boolean'],
        ], [
            'name.required' => 'Nama lengkap wajib diisi.',
            'email.required' => 'Alamat email wajib diisi.',
            'email.email' => 'Format email tidak valid.',
            'email.unique' => 'Email ini sudah terdaftar pada akun lain.',
            'role.required' => 'Role pengguna wajib dipilih.',
            'role.in' => 'Role harus operator atau administrator.',
            'password.required' => 'Password awal wajib diisi.',
            'password.min' => 'Password awal minimal 8 karakter.',
        ]);

        $newUser = User::create([
            'name' => trim($validated['name']),
            'email' => strtolower(trim($validated['email'])),
            'role' => $validated['role'],
            'password' => Hash::make($validated['password']),
            'must_change_password' => $request->boolean('must_change_password', true),
        ]);

        return response()->json([
            'message' => "Akun {$newUser->name} berhasil dibuat.",
            'user' => $newUser->only([
                'id',
                'name',
                'email',
                'role',
                'must_change_password',
                'created_at',
            ]),
        ], 201);
    }

    // Admin: Generate password sementara + wajib bukti foto kamera & alasan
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

        if ($user->role === 'administrator') {
            return response()->json([
                'message' => 'Demi keamanan, sesama akun Administrator tidak dapat di-force reset.',
            ], 403);
        }

        $validated = $request->validate([
            'verification_photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'reason' => ['required', 'string', 'min:5', 'max:255'],
        ], [
            'verification_photo.required' => 'Foto verifikasi kamera wajib diambil sebelum melakukan reset password.',
            'verification_photo.image' => 'File verifikasi harus berupa gambar kamera yang valid.',
            'verification_photo.mimes' => 'Format foto verifikasi harus JPG, JPEG, PNG, atau WEBP.',
            'verification_photo.max' => 'Ukuran foto verifikasi maksimal 2 MB.',
            'reason.required' => 'Alasan reset password wajib diisi.',
            'reason.min' => 'Alasan reset password minimal 5 karakter.',
            'reason.max' => 'Alasan reset password maksimal 255 karakter.',
        ]);

        $actionType = $user->reset_requested_at ? 'approve_request' : 'force_reset';
        $photoPath = $request->file('verification_photo')->store('security-resets', 'public');
        $temporaryPassword = 'ISM-' . strtoupper(Str::random(4)) . random_int(10, 99);

        try {
            $log = DB::transaction(function () use ($request, $user, $actionType, $photoPath, $validated, $temporaryPassword) {
                $createdLog = PasswordResetLog::create([
                    'admin_id' => $request->user()->id,
                    'target_user_id' => $user->id,
                    'action_type' => $actionType,
                    'photo_path' => $photoPath,
                    'reason' => trim($validated['reason']),
                    'ip_address' => $request->ip(),
                    'user_agent' => Str::limit((string) $request->userAgent(), 500),
                ]);

                $user->update([
                    'password' => Hash::make($temporaryPassword),
                    'reset_requested_at' => null,
                    'reset_request_note' => null,
                    'must_change_password' => true,
                ]);

                // Putus sesi token lama milik user tersebut
                $user->tokens()->delete();

                return $createdLog;
            });
        } catch (\Throwable $e) {
            Storage::disk('public')->delete($photoPath);
            throw $e;
        }

        return response()->json([
            'message' => "Password untuk {$user->name} berhasil di-reset.",
            'temporary_password' => $temporaryPassword,
            'user' => $user->only(['id', 'name', 'email', 'role']),
            'log' => $log->load(['admin:id,name,email', 'targetUser:id,name,email']),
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

    // Admin: Riwayat audit foto verifikasi reset password
    public function resetLogs(Request $request)
    {
        if ($request->user()?->role !== 'administrator') {
            return response()->json(['message' => 'Akses ditolak.'], 403);
        }

        $logs = PasswordResetLog::with([
            'admin:id,name,email',
            'targetUser:id,name,email',
        ])
            ->latest()
            ->limit(30)
            ->get();

        return response()->json([
            'data' => $logs,
        ]);
    }
}