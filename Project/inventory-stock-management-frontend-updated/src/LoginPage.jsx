import { useState } from 'react';
import { login, register } from './services/auth';
import api from './services/api';
import './LoginPage.css';

function translateErrorText(raw) {
  if (!raw || typeof raw !== 'string') return '';

  const lower = raw.toLowerCase();

  if (
    lower.includes('invalid credentials') ||
    lower.includes('do not match our records') ||
    lower.includes('wrong password') ||
    lower.includes('incorrect password') ||
    lower.includes('user not found') ||
    lower === 'unauthorized'
  ) {
    return 'Email atau password yang Anda masukkan salah.';
  }

  if (lower.includes('already been taken') || lower.includes('already exists')) {
    return 'Email sudah terdaftar. Silakan gunakan email lain atau langsung masuk.';
  }

  if (lower.includes('at least') && lower.includes('password')) {
    return 'Password minimal harus terdiri dari 8 karakter.';
  }

  if (lower.includes('valid email')) {
    return 'Format alamat email tidak valid.';
  }

  if (lower.includes('too many attempts') || lower.includes('too many requests')) {
    return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.';
  }

  if (lower.includes('network error')) {
    return 'Gagal terhubung ke server. Periksa koneksi internet Anda.';
  }

  return raw;
}

function messageFromError(error) {
  const status = error?.response?.status;
  const data = error?.response?.data;

  if (status === 401) {
    return 'Email atau password yang Anda masukkan salah.';
  }

  if (status === 429) {
    return 'Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.';
  }

  if (data?.errors) {
    return Object.values(data.errors)
      .flat()
      .map((msg) => translateErrorText(msg))
      .join(' ');
  }

  const rawMessage = data?.message || error?.message;
  return translateErrorText(rawMessage) || 'Terjadi kesalahan. Silakan coba lagi.';
}

const REMEMBER_KEY = 'ism_remember_email';

function readSavedEmail() {
  try {
    return localStorage.getItem(REMEMBER_KEY) || '';
  } catch {
    return '';
  }
}

function writeSavedEmail(email) {
  try {
    if (email) {
      localStorage.setItem(REMEMBER_KEY, email);
    } else {
      localStorage.removeItem(REMEMBER_KEY);
    }
  } catch {
    /* abaikan jika storage dibatasi */
  }
}

function passwordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  return score;
}

const STRENGTH_LABELS = ['', 'Lemah', 'Cukup', 'Kuat', 'Sangat kuat'];

function IsmLogo({ className = '' }) {
  return (
    <svg
      className={className}
      viewBox="168 296 664 400"
      fill="currentColor"
      aria-label="Logo ISM"
      role="img"
    >
      {/* Huruf I */}
      <path d="M 188 364.5 L 250 328.5 Q 256 325 256 332 L 256 535 Q 256 542 250 545.5 L 188 581.5 Q 182 585 182 578 L 182 375 Q 182 368 188 364.5 Z" />

      {/* Monogram S - M */}
      <path d="M 280 362.1 L 366 312.5 Q 372 309 378 312.5 L 618 451.1 Q 624 454.6 630 451.1 L 790 358.8 Q 796 355.3 802 358.8 L 812 364.5 Q 818 368 818 375 L 818 631.1 Q 818 638.1 812 641.6 L 748 678.5 Q 742 682 742 675 L 742 544.9 Q 742 537.9 736 541.4 L 630 602.5 Q 624 606 624 599 L 624 540 Q 624 533 618 529.5 L 364 382.9 Q 352 376 352 389.9 L 352 396 Q 352 409.9 364 416.8 L 516 504.5 Q 522 508 522 515 L 522 615.2 Q 522 622.2 516 625.7 L 460 658 Q 454 661.5 448 658 L 352 602.7 Q 346 599.2 340 602.7 L 286 633.8 Q 280 637.3 274 633.8 L 210 596.9 Q 204 593.4 210 589.9 L 268 556.5 Q 274 553 274 546 L 274 372.6 Q 274 365.6 280 362.1 Z" />
    </svg>
  );
}

function EyeIcon({ open }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {open ? (
        <>
          <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
          <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
          <line x1="1" y1="1" x2="23" y2="23" />
        </>
      ) : (
        <>
          <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

export default function LoginPage({ onSuccess }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState(readSavedEmail);
  const [remember, setRemember] = useState(() => Boolean(readSavedEmail()));
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const trackCaps = (e) => {
    if (e.getModifierState) {
      setCapsOn(e.getModifierState('CapsLock'));
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setSuccess('');
    setCapsOn(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      if (mode === 'login') {
        const data = await login(email, password);

        const token =
          data.token ||
          data.access_token ||
          data.data?.token ||
          data.data?.access_token;

        if (!token) {
          throw new Error('Token tidak ditemukan pada response login.');
        }

        localStorage.setItem('token', token);
        writeSavedEmail(remember ? email : '');
        onSuccess(token);
      } else if (mode === 'register') {
        await register(name, email, password);
        setSuccess('Akun berhasil dibuat. Silakan masuk.');
        setMode('login');
        setPassword('');
      } else if (mode === 'forgot') {
        const res = await api.post('/password-reset-requests', {
          email,
          note: resetNote.trim() || undefined,
        });
        setSuccess(
          res?.data?.message ||
            'Permintaan reset password berhasil dikirim ke Administrator.'
        );
        setResetNote('');
      }
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setLoading(false);
    }
  };

  const strengthScore = password ? Math.max(1, passwordStrength(password)) : 0;

  return (
    <main className="lg-page">
      <div className="lg-container">
        <div className="lg-brand">
          <IsmLogo className="lg-logo-svg" />
        </div>

        <div className="lg-card">
          <h1 className="lg-title">
            {mode === 'login'
              ? 'Masuk'
              : mode === 'register'
                ? 'Buat akun'
                : 'Lupa password'}
          </h1>
          <p className="lg-subtitle">
            {mode === 'login'
              ? 'Silakan masuk untuk melanjutkan.'
              : mode === 'register'
                ? 'Lengkapi data di bawah untuk mendaftar.'
                : 'Masukkan email akun Anda untuk meminta reset password ke Administrator.'}
          </p>

          {error && (
            <div className="lg-alert lg-alert-error" role="alert">
              {error}
            </div>
          )}

          {success && (
            <div className="lg-alert lg-alert-success" role="status">
              {success}
            </div>
          )}

          <form onSubmit={submit} className="lg-form">
            {mode === 'register' && (
              <label className="lg-field">
                <span className="lg-label">Nama</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  required
                />
              </label>
            )}

            <label className="lg-field">
              <span className="lg-label">Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>

            {mode !== 'forgot' && (
              <label className="lg-field">
                <span className="lg-label">Password</span>
                <div className="lg-pass-wrap">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    onKeyDown={trackCaps}
                    onKeyUp={trackCaps}
                    onBlur={() => setCapsOn(false)}
                    required
                  />
                  <button
                    type="button"
                    className="lg-eye"
                    onClick={() => setShowPass((s) => !s)}
                    aria-label={
                      showPass ? 'Sembunyikan password' : 'Tampilkan password'
                    }
                  >
                    <EyeIcon open={showPass} />
                  </button>
                </div>
              </label>
            )}

            {mode === 'forgot' && (
              <label className="lg-field">
                <span className="lg-label">Catatan (opsional)</span>
                <input
                  type="text"
                  placeholder="Contoh: Operator Gudang A, lupa password"
                  value={resetNote}
                  onChange={(e) => setResetNote(e.target.value)}
                />
              </label>
            )}

            {mode !== 'forgot' && capsOn && (
              <p className="lg-caps" role="status">
                Caps Lock aktif
              </p>
            )}

            {mode === 'register' && password && (
              <div className="lg-meter" data-score={strengthScore}>
                <div className="lg-meter-track">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <span className="lg-meter-text">
                  Password: {STRENGTH_LABELS[strengthScore]}
                </span>
              </div>
            )}

            {mode === 'login' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <label className="lg-remember" style={{ margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  <span>Ingat email</span>
                </label>

                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'inherit',
                    opacity: 0.85,
                    cursor: 'pointer',
                    textDecoration: 'underline',
                  }}
                >
                  Lupa password?
                </button>
              </div>
            )}

            <button type="submit" className="lg-btn" disabled={loading}>
              {loading
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk'
                  : mode === 'register'
                    ? 'Daftar'
                    : 'Kirim Permintaan Reset'}
            </button>
          </form>

          {mode === 'forgot' && (
            <div style={{ marginTop: 14, textAlign: 'center' }}>
              <button
                type="button"
                onClick={() => switchMode('login')}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'inherit',
                  opacity: 0.85,
                  cursor: 'pointer',
                }}
              >
                ← Kembali ke halaman Masuk
              </button>
              <p
                style={{
                  marginTop: 10,
                  fontSize: 12,
                  opacity: 0.65,
                  lineHeight: 1.4,
                }}
              >
                Untuk Administrator yang lupa password, hubungi Administrator
                lain atau lakukan pemulihan melalui CLI server.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}