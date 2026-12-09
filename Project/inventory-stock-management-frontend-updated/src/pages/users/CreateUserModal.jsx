import { useState } from 'react';
import api from '../../services/api';
import Icon from '../../Icons';

function messageFromError(error) {
  const data = error?.response?.data;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }

  return data?.message || error?.message || 'Terjadi kesalahan.';
}

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="icon-button" onClick={onClose} aria-label="Tutup">
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Alert({ children, type = 'error' }) {
  return <div className={`alert ${type}`}>{children}</div>;
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  textarea = false,
}) {
  return (
    <label className="field">
      <span>
        {label}
        {required && ' *'}
      </span>

      {textarea ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          rows="3"
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
        />
      )}
    </label>
  );
}

function SelectSimple({ label, value, onChange, options }) {
  return (
    <label className="field">
      <span>{label}</span>

      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function CreateUserModal({ onClose, onCreated }) {
  const generateInitialPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let randomPart = '';
    for (let i = 0; i < 4; i += 1) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const numPart = Math.floor(10 + Math.random() * 90);
    return `ISM-${randomPart}${numPart}`;
  };

  const [form, setForm] = useState({
    name: '',
    email: '',
    role: 'operator',
    password: generateInitialPassword(),
    must_change_password: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const r = await api.post('/users', {
        name: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
        password: form.password,
        must_change_password: form.must_change_password,
      });

      onCreated({
        user: r.data?.user,
        plainPassword: form.password,
        mustChangePassword: form.must_change_password,
      });
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Tambah Akun Pengguna Baru" onClose={onClose}>
      <p style={{ fontSize: 13, marginBottom: 12, opacity: 0.85 }}>
        Pendaftaran akun baru hanya dapat dilakukan oleh Administrator.
      </p>

      {error && <Alert>{error}</Alert>}

      <form onSubmit={handleSubmit}>
        <Field
          label="Nama Lengkap"
          value={form.name}
          onChange={(v) => setForm({ ...form, name: v })}
          required
        />

        <Field
          label="Email Login"
          type="email"
          value={form.email}
          onChange={(v) => setForm({ ...form, email: v })}
          required
        />

        <SelectSimple
          label="Role Akses *"
          value={form.role}
          onChange={(v) => setForm({ ...form, role: v })}
          options={[
            { id: 'operator', name: 'Operator (Staf Operasional Gudang)' },
            { id: 'administrator', name: 'Administrator (Akses Penuh Sistem)' },
          ]}
        />

        <div style={{ marginBottom: 12 }}>
          <label className="field" style={{ marginBottom: 6 }}>
            <span>Password Awal *</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                minLength={8}
                required
                style={{ flex: 1 }}
              />
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, password: generateInitialPassword() })
                }
                title="Buat password acak baru"
              >
                Acak
              </button>
            </div>
          </label>
          <p className="hint" style={{ marginTop: 2 }}>
            Minimal 8 karakter. Catat atau salin password ini untuk diberikan ke
            pengguna.
          </p>
        </div>

        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 13,
            cursor: 'pointer',
            marginBottom: 14,
            userSelect: 'none',
          }}
        >
          <input
            type="checkbox"
            checked={form.must_change_password}
            onChange={(e) =>
              setForm({ ...form, must_change_password: e.target.checked })
            }
          />
          <span>
            Wajibkan user membuat password pribadi saat login pertama kali
          </span>
        </label>

        <div className="form-actions">
          <button type="button" onClick={onClose} disabled={submitting}>
            Batal
          </button>
          <button type="submit" className="primary" disabled={submitting}>
            {submitting ? 'Membuat Akun...' : 'Buat Akun'}
          </button>
        </div>
      </form>
    </Modal>
  );
}