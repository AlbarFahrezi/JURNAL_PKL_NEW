import { useEffect, useRef, useState } from 'react';
import api from './services/api';
import Icon from './Icons';

const CROP_VIEWPORT_SIZE = 260;

function formatDate(value) {
  if (!value) return '-';
  try {
    return new Date(value).toLocaleString('id-ID');
  } catch {
    return String(value);
  }
}

function showToast(message, type = 'success') {
  window.dispatchEvent(
    new CustomEvent('app-toast', {
      detail: { message, type },
    })
  );
}

function messageFromError(error, fallback = 'Gagal memperbarui profil.') {
  const data = error?.response?.data;
  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }
  return data?.message || error?.message || fallback;
}

function clampCropOffset(x, y, zoom, naturalSize) {
  if (!naturalSize.width || !naturalSize.height) {
    return { x: 0, y: 0 };
  }

  const baseScale = Math.max(
    CROP_VIEWPORT_SIZE / naturalSize.width,
    CROP_VIEWPORT_SIZE / naturalSize.height
  );
  const scale = baseScale * zoom;

  const maxOffsetX = Math.max(
    0,
    (naturalSize.width * scale - CROP_VIEWPORT_SIZE) / 2
  );
  const maxOffsetY = Math.max(
    0,
    (naturalSize.height * scale - CROP_VIEWPORT_SIZE) / 2
  );

  return {
    x: Math.min(maxOffsetX, Math.max(-maxOffsetX, x)),
    y: Math.min(maxOffsetY, Math.max(-maxOffsetY, y)),
  };
}

export default function ProfilePage({
  user,
  onUserUpdate,
  onNavigate,
  onLogout,
}) {
  const [currentUser, setCurrentUser] = useState(user);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [avatarFile, setAvatarFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);
  const [error, setError] = useState('');

  // State untuk form ubah password (sandi saat ini / sementara -> sandi baru)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  // State untuk modal crop (geser & zoom foto)
  const [cropImageSrc, setCropImageSrc] = useState('');
  const [cropNaturalSize, setCropNaturalSize] = useState({
    width: 0,
    height: 0,
  });
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef(null);
  const cropImgRef = useRef(null);
  const currentPasswordInputRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0, offsetX: 0, offsetY: 0 });

  useEffect(() => {
    setCurrentUser(user);
    setName(user?.name || '');
  }, [user]);

  useEffect(() => {
    if (currentUser?.must_change_password && currentPasswordInputRef.current) {
      currentPasswordInputRef.current.focus();
    }
  }, [currentUser?.must_change_password]);

  useEffect(() => {
    if (!avatarFile) {
      setPreviewUrl('');
      return undefined;
    }

    const objectUrl = URL.createObjectURL(avatarFile);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [avatarFile]);

  useEffect(() => {
    return () => {
      if (cropImageSrc) {
        URL.revokeObjectURL(cropImageSrc);
      }
    };
  }, [cropImageSrc]);

  const isAdmin = currentUser?.role === 'administrator';
  const rawName =
    typeof currentUser?.name === 'string' && currentUser.name.trim()
      ? currentUser.name.trim()
      : 'U';
  const initials = rawName
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  const activeAvatar = previewUrl || currentUser?.avatar_url || '';

  const closeCropModal = () => {
    if (cropImageSrc) {
      URL.revokeObjectURL(cropImageSrc);
    }
    setCropImageSrc('');
    setCropNaturalSize({ width: 0, height: 0 });
    setCropZoom(1);
    setCropOffset({ x: 0, y: 0 });
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      const msg = 'File harus berupa gambar (JPG, PNG, JFIF, atau WEBP).';
      setError(msg);
      showToast(msg, 'error');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      const msg = 'Ukuran file asli maksimal 5 MB.';
      setError(msg);
      showToast(msg, 'error');
      e.target.value = '';
      return;
    }

    setError('');
    if (cropImageSrc) {
      URL.revokeObjectURL(cropImageSrc);
    }
    const rawUrl = URL.createObjectURL(file);
    setCropZoom(1);
    setCropOffset({ x: 0, y: 0 });
    setCropNaturalSize({ width: 0, height: 0 });
    setCropImageSrc(rawUrl);
  };

  const handleCropImageLoad = (e) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    setCropNaturalSize({ width: naturalWidth, height: naturalHeight });
    setCropZoom(1);
    setCropOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      offsetX: cropOffset.x,
      offsetY: cropOffset.y,
    };
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const clamped = clampCropOffset(
      dragStartRef.current.offsetX + dx,
      dragStartRef.current.offsetY + dy,
      cropZoom,
      cropNaturalSize
    );
    setCropOffset(clamped);
  };

  const handlePointerUp = (e) => {
    if (!isDragging) return;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // abaikan jika pointer sudah terlepas
    }
  };

  const handleZoomChange = (nextZoomValue) => {
    const nextZoom = Math.min(3, Math.max(1, Number(nextZoomValue)));
    setCropZoom(nextZoom);
    setCropOffset((prev) =>
      clampCropOffset(prev.x, prev.y, nextZoom, cropNaturalSize)
    );
  };

  const handleCropWheel = (e) => {
    e.preventDefault();
    const step = e.deltaY < 0 ? 0.1 : -0.1;
    handleZoomChange((cropZoom + step).toFixed(2));
  };

  const handleApplyCrop = () => {
    const img = cropImgRef.current;
    if (!img || !cropNaturalSize.width || !cropNaturalSize.height) return;

    const OUTPUT_SIZE = 400;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const baseScale = Math.max(
      CROP_VIEWPORT_SIZE / cropNaturalSize.width,
      CROP_VIEWPORT_SIZE / cropNaturalSize.height
    );
    const scale = baseScale * cropZoom;
    const displayedW = cropNaturalSize.width * scale;
    const displayedH = cropNaturalSize.height * scale;
    const imgLeft = (CROP_VIEWPORT_SIZE - displayedW) / 2 + cropOffset.x;
    const imgTop = (CROP_VIEWPORT_SIZE - displayedH) / 2 + cropOffset.y;

    const ratio = OUTPUT_SIZE / CROP_VIEWPORT_SIZE;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    ctx.drawImage(
      img,
      imgLeft * ratio,
      imgTop * ratio,
      displayedW * ratio,
      displayedH * ratio
    );

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          showToast('Gagal memproses ukuran foto.', 'error');
          return;
        }
        const croppedFile = new File([blob], 'avatar.jpg', {
          type: 'image/jpeg',
        });
        setAvatarFile(croppedFile);
        setEditing(true);
        closeCropModal();
      },
      'image/jpeg',
      0.92
    );
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setError('');
    setName(currentUser?.name || '');
    setAvatarFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();

    if (!trimmedName) {
      const msg = 'Nama lengkap tidak boleh kosong.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setSaving(true);
    setError('');

    try {
      let response;

      if (avatarFile) {
        const formData = new FormData();
        formData.append('name', trimmedName);
        formData.append('avatar', avatarFile);

        response = await api.post('/profile', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        response = await api.post('/profile', {
          name: trimmedName,
        });
      }

      const updatedUser =
        response?.data?.user ||
        response?.data?.data?.user || {
          ...currentUser,
          name: trimmedName,
          avatar_url: previewUrl || currentUser?.avatar_url,
        };

      setCurrentUser(updatedUser);
      if (onUserUpdate) {
        onUserUpdate(updatedUser);
      }

      setAvatarFile(null);
      setEditing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      showToast('Profil berhasil diperbarui!', 'success');
    } catch (err) {
      const msg = messageFromError(err);
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!currentUser?.avatar_url) return;
    setRemovingAvatar(true);
    setError('');

    try {
      const response = await api.delete('/profile/avatar');
      const updatedUser =
        response?.data?.user || {
          ...currentUser,
          avatar: null,
          avatar_url: null,
        };

      setCurrentUser(updatedUser);
      if (onUserUpdate) {
        onUserUpdate(updatedUser);
      }

      setAvatarFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      showToast('Foto profil berhasil dihapus.', 'success');
    } catch (err) {
      const msg = messageFromError(err);
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    if (!currentPassword) {
      const msg = 'Password saat ini / sementara wajib diisi.';
      setPasswordError(msg);
      showToast(msg, 'error');
      return;
    }

    if (newPassword.length < 8) {
      const msg = 'Password baru minimal harus 8 karakter.';
      setPasswordError(msg);
      showToast(msg, 'error');
      return;
    }

    if (newPassword === currentPassword) {
      const msg =
        'Password baru tidak boleh sama dengan password sementara atau password lama.';
      setPasswordError(msg);
      showToast(msg, 'error');
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = 'Konfirmasi password baru tidak cocok.';
      setPasswordError(msg);
      showToast(msg, 'error');
      return;
    }

    setChangingPassword(true);

    try {
      const response = await api.post('/profile/password', {
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      });

      const updatedUser = {
        ...currentUser,
        ...(response?.data?.user || {}),
        must_change_password: false,
      };

      setCurrentUser(updatedUser);
      if (onUserUpdate) {
        onUserUpdate(updatedUser);
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);

      const okMsg =
        response?.data?.message ||
        'Password berhasil diperbarui. Akun Anda sekarang menggunakan password baru.';
      setPasswordSuccess(okMsg);
      showToast('Password berhasil diperbarui!', 'success');
    } catch (err) {
      const msg = messageFromError(err, 'Gagal mengubah password.');
      setPasswordError(msg);
      showToast(msg, 'error');
    } finally {
      setChangingPassword(false);
    }
  };

  // Hitung gaya transform gambar di dalam area crop
  const cropBaseScale =
    cropNaturalSize.width && cropNaturalSize.height
      ? Math.max(
          CROP_VIEWPORT_SIZE / cropNaturalSize.width,
          CROP_VIEWPORT_SIZE / cropNaturalSize.height
        )
      : 1;
  const cropScale = cropBaseScale * cropZoom;
  const cropImgStyle =
    cropNaturalSize.width && cropNaturalSize.height
      ? {
          width: `${cropNaturalSize.width * cropScale}px`,
          height: `${cropNaturalSize.height * cropScale}px`,
          transform: `translate(-50%, -50%) translate(${cropOffset.x}px, ${cropOffset.y}px)`,
        }
      : { opacity: 0 };

  const permissions = isAdmin
    ? [
        {
          allowed: true,
          module: 'Master Data',
          title: 'Products, Categories, Suppliers & Warehouses',
          desc: 'Akses penuh untuk membuat, memperbarui, dan menghapus data master inventory.',
        },
        {
          allowed: true,
          module: 'Inventory Control',
          title: 'Stock In, Stock Out & Stock Adjustment',
          desc: 'Wewenang melakukan penyesuaian stok fisik (stock opname) secara langsung.',
        },
        {
          allowed: true,
          module: 'Transactions',
          title: 'Draft, Complete & Cancel Approval',
          desc: 'Membuat dan menyetujui penyelesaian transaksi barang masuk maupun keluar.',
        },
        {
          allowed: true,
          module: 'Reporting',
          title: 'Analitik, Cetak & Export Dokumen',
          desc: 'Mengakses statistik perbandingan periode serta mengunduh laporan PDF / Excel.',
        },
      ]
    : [
        {
          allowed: true,
          module: 'Monitoring',
          title: 'Ringkasan Dashboard & Stok',
          desc: 'Memantau ketersediaan stok, tren pergerakan barang, dan peringatan stok rendah.',
        },
        {
          allowed: true,
          module: 'Transactions',
          title: 'Pemrosesan Transaksi Operasional',
          desc: 'Membuat draft transaksi dan memproses pergerakan barang harian.',
        },
        {
          allowed: true,
          module: 'Reporting',
          title: 'Riwayat Stok & Laporan Harian/Periode',
          desc: 'Menelusuri log audit stok dan mencetak laporan transaksi.',
        },
        {
          allowed: false,
          module: 'Administrator Only',
          title: 'Perubahan Master Data & Stock Adjustment',
          desc: 'Dibatasi khusus untuk peran Administrator guna menjaga integritas data.',
        },
      ];

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Pengaturan Akun &amp; Profil</h2>
          <p>
            Identitas pengguna terdaftar, keamanan password, dan matriks hak
            akses peran.
          </p>
        </div>

        <div className="actions">
          {onNavigate && (
            <button type="button" onClick={() => onNavigate('dashboard')}>
              <Icon name="dashboard" size={15} />
              <span>Dashboard</span>
            </button>
          )}
          {onLogout && (
            <button type="button" className="danger-outline" onClick={onLogout}>
              <Icon name="logout" size={15} />
              <span>Keluar Akun</span>
            </button>
          )}
        </div>
      </div>

      {currentUser?.must_change_password && (
        <div className="alert error" style={{ marginBottom: 16 }}>
          <strong>Perhatian — Wajib Ganti Password:</strong> Akun Anda baru saja
          di-reset dan saat ini memakai{' '}
          <strong>password sementara dari Administrator</strong>. Masukkan
          password sementara tersebut pada bagian{' '}
          <strong>Keamanan &amp; Ubah Password</strong> di bawah untuk membuat
          password pribadi yang baru.
        </div>
      )}

      <div className="profile-layout">
        <section className="card profile-hero">
          <div
            className="profile-hero-avatar profile-avatar-editable"
            onClick={() => fileInputRef.current?.click()}
            title="Klik untuk ganti & atur foto profil"
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            {activeAvatar ? (
              <img
                src={activeAvatar}
                alt={currentUser?.name || 'Foto Profil'}
                className="profile-avatar-img"
              />
            ) : (
              initials
            )}
            <span className="profile-avatar-overlay">Ubah Foto</span>
            <span className="profile-online-badge" title="Sesi Aktif" />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            hidden
          />

          <div className="profile-hero-info">
            <div className="profile-hero-top">
              <h3>{currentUser?.name || 'Pengguna'}</h3>
              <span className={`badge ${isAdmin ? 'completed' : 'in'}`}>
                {isAdmin ? 'Administrator' : currentUser?.role || 'Staff'}
              </span>
              <span className="badge in">Sesi Aktif</span>
            </div>
            <p className="profile-hero-email">{currentUser?.email || '-'}</p>
            <p className="profile-hero-meta">
              User ID: <strong>#{currentUser?.id ?? '-'}</strong>
              {user?.created_at && (
                <>
                  {' '}
                  • Terdaftar sejak{' '}
                  <strong>{formatDate(user.created_at)}</strong>
                </>
              )}
            </p>
          </div>

          <div className="profile-hero-actions">
            {!editing && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setEditing(true);
                }}
              >
                Edit Profil
              </button>
            )}
          </div>
        </section>

        <div className="profile-grid">
          <section className="card">
            <div className="card-header-line">
              <div>
                <h3 className="profile-section-title">Informasi Identitas</h3>
                <p className="profile-section-sub">
                  {editing
                    ? 'Perbarui nama tampilan dan foto profil akun Anda.'
                    : 'Detail kredensial yang terhubung dengan sesi saat ini.'}
                </p>
              </div>
              {!editing && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setEditing(true);
                  }}
                >
                  Ubah
                </button>
              )}
            </div>

            {error && (
              <div className="alert error" style={{ marginTop: 12 }}>
                {error}
              </div>
            )}

            {editing ? (
              <form onSubmit={handleSaveProfile} className="profile-edit-form">
                <label className="field">
                  <span>Nama Lengkap *</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Masukkan nama lengkap"
                    required
                  />
                </label>

                <div className="field">
                  <span>Foto Profil (Bulat, Geser &amp; Atur Ukuran)</span>
                  <div className="profile-photo-controls">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {avatarFile || currentUser?.avatar_url
                        ? 'Pilih & Atur Foto Baru'
                        : 'Upload & Atur Foto'}
                    </button>

                    {avatarFile && (
                      <span className="muted-text">Foto siap disimpan</span>
                    )}

                    {currentUser?.avatar_url && !avatarFile && (
                      <button
                        type="button"
                        className="danger-text"
                        onClick={handleRemoveAvatar}
                        disabled={removingAvatar}
                      >
                        {removingAvatar ? 'Menghapus...' : 'Hapus Foto'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="form-actions">
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    disabled={saving}
                  >
                    Batal
                  </button>
                  <button type="submit" className="primary" disabled={saving}>
                    {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="profile-info-list">
                <div className="profile-info-row">
                  <span>Nama Lengkap</span>
                  <strong>{currentUser?.name || '-'}</strong>
                </div>

                <div className="profile-info-row">
                  <span>Email Korporat / Akun</span>
                  <strong>{currentUser?.email || '-'}</strong>
                </div>

                <div className="profile-info-row">
                  <span>Peran (Role)</span>
                  <strong style={{ textTransform: 'capitalize' }}>
                    {currentUser?.role || '-'}
                  </strong>
                </div>

                <div className="profile-info-row">
                  <span>Metode Autentikasi</span>
                  <strong className="text-success">
                    Bearer Token Terverifikasi
                  </strong>
                </div>
              </div>
            )}

            {onNavigate && (
              <div className="profile-quick-links">
                <button type="button" onClick={() => onNavigate('transactions')}>
                  <Icon name="transactions" size={14} />
                  <span>Transaksi</span>
                </button>
                <button type="button" onClick={() => onNavigate('history')}>
                  <Icon name="history" size={14} />
                  <span>Riwayat Stok</span>
                </button>
                <button type="button" onClick={() => onNavigate('reports')}>
                  <Icon name="reports" size={14} />
                  <span>Laporan</span>
                </button>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header-line">
              <div>
                <h3 className="profile-section-title">
                  Matriks Hak Akses (RBAC)
                </h3>
                <p className="profile-section-sub">
                  Kebijakan akses modul untuk peran{' '}
                  <strong>{isAdmin ? 'Administrator' : 'Staff'}</strong>.
                </p>
              </div>
            </div>

            <div className="permission-list">
              {permissions.map((perm, idx) => (
                <div
                  key={idx}
                  className={`permission-item ${perm.allowed ? 'allowed' : 'restricted'}`}
                >
                  <div className="permission-icon">
                    <Icon name={perm.allowed ? 'check' : 'close'} size={13} />
                  </div>
                  <div className="permission-body">
                    <span className="permission-module">{perm.module}</span>
                    <strong>{perm.title}</strong>
                    <p>{perm.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Kartu Keamanan & Ubah Password */}
        <section className="card" id="change-password-section">
          <div className="card-header-line">
            <div>
              <h3 className="profile-section-title">
                Keamanan &amp; Ubah Password
              </h3>
              <p className="profile-section-sub">
                Verifikasi password saat ini (atau password sementara dari
                Administrator) untuk membuat password baru.
              </p>
            </div>
            {currentUser?.must_change_password && (
              <span className="badge cancelled">Wajib Diperbarui</span>
            )}
          </div>

          {passwordError && (
            <div className="alert error" style={{ marginTop: 12 }}>
              {passwordError}
            </div>
          )}

          {passwordSuccess && (
            <div
              className="alert success"
              style={{
                marginTop: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <span>{passwordSuccess}</span>
              {onNavigate && (
                <button
                  type="button"
                  className="primary"
                  onClick={() => onNavigate('dashboard')}
                >
                  Lanjut ke Dashboard →
                </button>
              )}
            </div>
          )}

          <form
            onSubmit={handleChangePassword}
            className="profile-edit-form"
            style={{ marginTop: 12, maxWidth: 540 }}
          >
            <label className="field">
              <span>Password Saat Ini / Sementara *</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  ref={currentPasswordInputRef}
                  type={showCurrentPassword ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password sementara atau sandi lama"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                >
                  {showCurrentPassword ? 'Sembunyikan' : 'Lihat'}
                </button>
              </div>
            </label>

            <label className="field">
              <span>Password Baru (minimal 8 karakter) *</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Buat password baru yang kuat"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  {showNewPassword ? 'Sembunyikan' : 'Lihat'}
                </button>
              </div>
            </label>

            <label className="field">
              <span>Konfirmasi Password Baru *</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                >
                  {showConfirmPassword ? 'Sembunyikan' : 'Lihat'}
                </button>
              </div>
            </label>

            <div className="form-actions">
              {(currentPassword || newPassword || confirmPassword) && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setPasswordError('');
                    setPasswordSuccess('');
                  }}
                  disabled={changingPassword}
                >
                  Reset Form
                </button>
              )}
              <button
                type="submit"
                className="primary"
                disabled={changingPassword}
              >
                {changingPassword ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Modal Atur Posisi & Ukuran Foto Profil (Bulat) */}
      {cropImageSrc && (
        <div className="modal-backdrop" onMouseDown={closeCropModal}>
          <div
            className="modal avatar-crop-modal"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>Atur Posisi &amp; Ukuran Foto</h3>
              <button
                type="button"
                className="icon-button"
                onClick={closeCropModal}
                aria-label="Tutup"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <p className="crop-hint">
              Geser foto untuk memposisikan wajah/objek di dalam lingkaran, lalu
              atur ukuran zoom.
            </p>

            <div className="avatar-crop-stage-wrap">
              <div
                className={`avatar-crop-stage ${isDragging ? 'dragging' : ''}`}
                style={{
                  width: `${CROP_VIEWPORT_SIZE}px`,
                  height: `${CROP_VIEWPORT_SIZE}px`,
                }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleCropWheel}
              >
                <img
                  ref={cropImgRef}
                  src={cropImageSrc}
                  alt="Preview Potong Foto"
                  className="avatar-crop-source"
                  style={cropImgStyle}
                  onLoad={handleCropImageLoad}
                  draggable={false}
                />
                <div className="avatar-crop-circle-mask" />
              </div>
            </div>

            <div className="avatar-crop-controls">
              <label className="avatar-zoom-label">
                <span>Zoom ({Math.round(cropZoom * 100)}%)</span>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.02"
                  value={cropZoom}
                  onChange={(e) => handleZoomChange(e.target.value)}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setCropZoom(1);
                  setCropOffset({ x: 0, y: 0 });
                }}
              >
                Reset Posisi
              </button>
            </div>

            <div className="form-actions">
              <button type="button" onClick={closeCropModal}>
                Batal
              </button>
              <button
                type="button"
                className="primary"
                onClick={handleApplyCrop}
              >
                Terapkan Foto
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}