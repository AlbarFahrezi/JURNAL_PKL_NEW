import { useEffect, useRef, useState } from 'react';
import { login, register } from './services/auth';
import './LoginPage.css';

function messageFromError(error) {
  const data = error?.response?.data;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }

  return data?.message || error?.message || 'Terjadi kesalahan.';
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
    /* penyimpanan browser tidak tersedia, abaikan */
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

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Ilustrasi tumpukan kotak isometrik ---------- */
const SIZE = 44;
const HALF_W = SIZE * 0.866;
const ORIGIN_X = 260;
const ORIGIN_Y = 250;
const VIEW_W = 520;
const VIEW_H = 540;

const HEIGHTS = [
  [1, 2, 1, 0, 1],
  [2, 3, 2, 1, 0],
  [1, 2, 4, 2, 1],
  [0, 1, 2, 3, 1],
  [1, 0, 1, 1, 0],
];

const TOP_TONES = ['#f6f8fc', '#eff4fb', '#e8eff9', '#e1eaf7'];

function buildCubes() {
  const cubes = [];

  HEIGHTS.forEach((row, i) => {
    row.forEach((h, j) => {
      for (let k = 0; k < h; k += 1) {
        cubes.push({
          i,
          j,
          k,
          x: ORIGIN_X + (i - j) * HALF_W,
          y: ORIGIN_Y + ((i + j) * SIZE) / 2 - k * SIZE,
          accent: i === 2 && j === 2 && k === 3,
          float: (i === 2 && j === 2 && k === 3) || (i === 3 && j === 3 && k === 2),
        });
      }
    });
  });

  // gambar dari belakang ke depan agar tumpukan benar
  return cubes.sort((a, b) => a.i + a.j - (b.i + b.j) || a.k - b.k);
}

const CUBES = buildCubes();

function Cube({ x, y, k, accent, float, index }) {
  const s = SIZE;
  const w = HALF_W;

  const top = `${x},${y} ${x + w},${y + s / 2} ${x},${y + s} ${x - w},${y + s / 2}`;
  const left = `${x - w},${y + s / 2} ${x},${y + s} ${x},${y + 2 * s} ${x - w},${y + 1.5 * s}`;
  const right = `${x + w},${y + s / 2} ${x},${y + s} ${x},${y + 2 * s} ${x + w},${y + 1.5 * s}`;

  return (
    <g className={float ? 'lg-float' : undefined} style={float ? { '--d': `${index * 0.9}s` } : undefined}>
      {/* grup dalam ini yang terangkat saat kursor mendekat */}
      <g className="lg-lift" data-cube="1" data-x={x} data-y={y + s}>
        <polygon points={left} fill={accent ? '#1d4ed8' : '#cddaee'} />
        <polygon points={right} fill={accent ? '#1a43b8' : '#b8c9e5'} />
        <polygon points={top} fill={accent ? '#3b6ff0' : TOP_TONES[Math.min(k, 3)]} />
        <polyline
          points={`${x - w},${y + s / 2} ${x},${y + s} ${x + w},${y + s / 2}`}
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.85"
          strokeWidth="1.2"
        />
        <line x1={x} y1={y + s} x2={x} y2={y + 2 * s} stroke="#ffffff" strokeOpacity="0.85" strokeWidth="1.2" />
      </g>
    </g>
  );
}

function IsoArt({ svgRef }) {
  let floatIndex = 0;

  return (
    <svg className="lg-art" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} ref={svgRef} aria-hidden="true">
      {CUBES.map((c) => (
        <Cube
          key={`${c.i}-${c.j}-${c.k}`}
          {...c}
          index={c.float ? ++floatIndex : 0}
        />
      ))}
    </svg>
  );
}

/* ---------- Ikon ---------- */
function Icon({ name }) {
  const paths = {
    stock: (
      <>
        <path d="M21 8l-9-5-9 5 9 5 9-5z" />
        <path d="M3 8v8l9 5 9-5V8" />
        <path d="M12 13v8" />
      </>
    ),
    swap: (
      <>
        <path d="M7 7h13l-3-3" />
        <path d="M17 17H4l3 3" />
      </>
    ),
    report: (
      <>
        <path d="M4 20V10" />
        <path d="M10 20V4" />
        <path d="M16 20v-7" />
        <path d="M22 20H2" />
      </>
    ),
    eye: (
      <>
        <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        <path d="M3 3l18 18" />
      </>
    ),
    alert: (
      <>
        <path d="M12 3l10 18H2L12 3z" />
        <path d="M12 10v5" />
        <path d="M12 18h.01" />
      </>
    ),
  };

  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function AuthField({ label, type = 'text', value, onChange, right, autoComplete, inputProps }) {
  return (
    <label className="lg-field">
      <span className="lg-field-label">{label}</span>

      <span className="lg-field-box">
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required
          {...inputProps}
        />
        {right}
      </span>
    </label>
  );
}

const FEATURES = [
  { icon: 'stock', title: 'Stok otomatis & real-time', text: 'Jumlah barang selalu diperbarui setiap ada transaksi.' },
  { icon: 'swap', title: 'Transaksi draft & approval', text: 'Setiap perubahan stok tercatat dan bisa ditelusuri.' },
  { icon: 'report', title: 'Laporan & statistik detail', text: 'Ringkasan harian dan periode, siap cetak atau ekspor.' },
];

export default function LoginPage({ onSuccess }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState(readSavedEmail);
  const [remember, setRemember] = useState(() => Boolean(readSavedEmail()));
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const artRef = useRef(null);
  const frameRef = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  /* Kotak di ilustrasi terangkat saat kursor mendekat */
  const handleMove = (e) => {
    const svg = artRef.current;
    if (!svg || prefersReducedMotion()) return;

    const { clientX, clientY } = e;

    cancelAnimationFrame(frameRef.current);

    frameRef.current = requestAnimationFrame(() => {
      const rect = svg.getBoundingClientRect();
      const px = ((clientX - rect.left) / rect.width) * VIEW_W;
      const py = ((clientY - rect.top) / rect.height) * VIEW_H;

      svg.querySelectorAll('[data-cube]').forEach((el) => {
        const dist = Math.hypot(Number(el.dataset.x) - px, Number(el.dataset.y) - py);
        const lift = Math.max(0, 1 - dist / 160) * 14;

        el.style.transform = lift > 0.2 ? `translateY(${-lift}px)` : '';
      });
    });
  };

  const handleLeave = () => {
    const svg = artRef.current;
    if (!svg) return;

    cancelAnimationFrame(frameRef.current);
    svg.querySelectorAll('[data-cube]').forEach((el) => {
      el.style.transform = '';
    });
  };

  const trackCaps = (e) => {
    if (e.getModifierState) {
      setCapsOn(e.getModifierState('CapsLock'));
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setSuccess('');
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
      } else {
        await register(name, email, password);
        setSuccess('Registrasi berhasil. Silakan login.');
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setLoading(false);
    }
  };

  const strength = passwordStrength(password);
  const strengthScore = password ? Math.max(1, strength) : 0;

  return (
    <div className="lg-page" onMouseMove={handleMove} onMouseLeave={handleLeave}>
      <IsoArt svgRef={artRef} />

      <section className="lg-left">
        <div className="lg-brand lg-enter" style={{ '--i': 0 }}></div>

        <div className="lg-hero">
          <h1 className="lg-title lg-enter" style={{ '--i': 1 }}>
            Kelola stok barang dengan lebih terukur.
          </h1>

          <p className="lg-lead lg-enter" style={{ '--i': 2 }}>
            Satu sistem untuk mencatat barang masuk dan keluar, memantau sisa
            stok, dan menyusun laporan inventaris.
          </p>

          <ul className="lg-features">
            {FEATURES.map((f, i) => (
              <li className="lg-enter" style={{ '--i': 3 + i }} key={f.title}>
                <span className="lg-feature-icon">
                  <Icon name={f.icon} />
                </span>
                <span>
                  <strong>{f.title}</strong>
                  <small>{f.text}</small>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="lg-right">
        <div className="lg-card lg-enter" style={{ '--i': 2 }}>
          <h2 className="lg-heading">
            {mode === 'login' ? 'Masuk ke akun' : 'Buat akun baru'}
          </h2>
          <p className="lg-sub">
            {mode === 'login'
              ? 'Gunakan email dan password yang terdaftar.'
              : 'Isi data berikut untuk membuat akun.'}
          </p>

          <div className="lg-tabs" data-mode={mode}>
            <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>
              Masuk
            </button>
            <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => switchMode('register')}>
              Daftar
            </button>
          </div>

          {error && (
            <div className="lg-alert lg-alert-error" role="alert" key={error}>
              {error}
            </div>
          )}
          {success && (
            <div className="lg-alert lg-alert-success" role="status">
              {success}
            </div>
          )}

          <form onSubmit={submit} key={mode} className="lg-form">
            {mode === 'register' && (
              <AuthField label="Nama lengkap" value={name} onChange={setName} autoComplete="name" />
            )}

            <AuthField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" />

            <AuthField
              label="Password"
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={setPassword}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              inputProps={{
                onKeyDown: trackCaps,
                onKeyUp: trackCaps,
                onBlur: () => setCapsOn(false),
              }}
              right={
                <button
                  type="button"
                  className="lg-toggle"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label={showPass ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  <Icon name={showPass ? 'eyeOff' : 'eye'} />
                </button>
              }
            />

            {capsOn && (
              <p className="lg-hint" role="status">
                <Icon name="alert" /> Caps Lock sedang aktif
              </p>
            )}

            {mode === 'register' && password && (
              <div className="lg-meter" data-score={strengthScore}>
                <div className="lg-meter-bars">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <small>Kekuatan password: {STRENGTH_LABELS[strengthScore]}</small>
              </div>
            )}

            {mode === 'login' && (
              <label className="lg-check">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span>Ingat email saya</span>
              </label>
            )}

            <button type="submit" className="lg-submit" disabled={loading}>
              {loading ? (
                <>
                  <i className="lg-spinner" /> Memproses...
                </>
              ) : mode === 'login' ? (
                'Masuk'
              ) : (
                'Daftar'
              )}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}