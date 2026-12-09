import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import Icon from '../../Icons';
import CreateUserModal from './CreateUserModal';
import ForceResetCameraModal from './ForceResetCameraModal';

function unwrap(response) {
  const payload = response?.data?.data ?? response?.data ?? null;

  if (Array.isArray(payload)) {
    return payload;
  }

  if (Array.isArray(payload?.data)) {
    return payload.data;
  }

  return payload;
}

function messageFromError(error) {
  const data = error?.response?.data;

  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }

  return data?.message || error?.message || 'Terjadi kesalahan.';
}

function showToast(message, type = 'success') {
  window.dispatchEvent(
    new CustomEvent('app-toast', {
      detail: {
        message,
        type,
      },
    })
  );
}

function formatDate(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID');
}

function PageTitle({ title, subtitle, action }) {
  return (
    <div className="page-title">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

function Alert({ children, type = 'error' }) {
  return <div className={`alert ${type}`}>{children}</div>;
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

export default function UsersPage({ currentUser, onRefreshNotifications }) {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [error, setError] = useState('');

  // Modal tambah akun baru & info kredensial akun baru
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createdResult, setCreatedResult] = useState(null);

  // Modal kamera verifikasi & hasil password sementara
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [resetResult, setResetResult] = useState(null);

  // Modal riwayat bukti foto reset
  const [logsModalOpen, setLogsModalOpen] = useState(false);
  const [resetLogs, setResetLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const prevTempUserIdsRef = useRef(null);

  const load = useCallback(async (signal, silent = false) => {
    if (!silent) setLoading(true);
    setError('');

    try {
      const r = await api.get('/users', { signal });
      const list = unwrap(r) || [];
      setUsers(list);

      // Deteksi otomatis saat user selesai mengganti password sementara -> Normal
      const currentTempIds = list
        .filter((u) => Boolean(u.must_change_password))
        .map((u) => String(u.id));

      if (prevTempUserIdsRef.current !== null) {
        const completedUsers = list.filter(
          (u) =>
            prevTempUserIdsRef.current.includes(String(u.id)) &&
            !u.must_change_password &&
            !u.reset_requested_at
        );

        if (completedUsers.length > 0) {
          const names = completedUsers.map((u) => u.name).join(', ');
          showToast(
            `${names} telah memperbarui password pribadinya. Status kembali Normal.`,
            'success'
          );
        }
      }

      prevTempUserIdsRef.current = currentTempIds;
    } catch (e) {
      if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
      if (!silent) setError(messageFromError(e));
    } finally {
      if (!signal?.aborted && !silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal, false);

    // Auto-sync saat tab Admin aktif kembali atau setiap 15 detik
    const handleFocusSync = () => {
      if (document.visibilityState === 'visible') {
        load(undefined, true);
      }
    };

    document.addEventListener('visibilitychange', handleFocusSync);
    window.addEventListener('focus', handleFocusSync);
    const interval = setInterval(handleFocusSync, 15000);

    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', handleFocusSync);
      window.removeEventListener('focus', handleFocusSync);
      clearInterval(interval);
    };
  }, [load]);

  const openLogsModal = async () => {
    setLogsModalOpen(true);
    setLoadingLogs(true);
    try {
      const r = await api.get('/users/reset-logs');
      setResetLogs(unwrap(r) || []);
    } catch (e) {
      showToast(messageFromError(e), 'error');
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleUserCreated = async ({ user, plainPassword, mustChangePassword }) => {
    setCreateModalOpen(false);
    setCreatedResult({
      name: user?.name,
      email: user?.email,
      role: user?.role,
      password: plainPassword,
      mustChangePassword,
    });
    showToast(`Akun ${user?.name} berhasil dibuat!`, 'success');
    await load(undefined, false);
  };

  const handleCameraResetSuccess = async (responseData) => {
    const target = verifyTarget;
    setVerifyTarget(null);

    setResetResult({
      name: target?.name,
      email: target?.email,
      temporaryPassword: responseData?.temporary_password,
      photoUrl: responseData?.log?.photo_url,
    });

    showToast(`Password sementara untuk ${target?.name} dibuat.`, 'success');
    await load(undefined, false);
    onRefreshNotifications?.();
  };

  const handleDismiss = async (target) => {
    setProcessingId(target.id);
    setError('');

    try {
      await api.post(`/users/${target.id}/dismiss-reset`);
      showToast('Permintaan reset diabaikan.', 'success');
      await load(undefined, false);
      onRefreshNotifications?.();
    } catch (e) {
      const msg = messageFromError(e);
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const copyText = async (text, label = 'Teks') => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} disalin ke clipboard!`, 'success');
    } catch {
      showToast('Gagal menyalin otomatis. Silakan salin manual.', 'error');
    }
  };

  const pendingCount = useMemo(
    () => users.filter((u) => Boolean(u.reset_requested_at)).length,
    [users]
  );

  const tempCount = useMemo(
    () =>
      users.filter((u) => !u.reset_requested_at && Boolean(u.must_change_password))
        .length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'pending' && !u.reset_requested_at) return false;
      if (
        statusFilter === 'temp' &&
        (u.reset_requested_at || !u.must_change_password)
      ) {
        return false;
      }
      if (
        statusFilter === 'normal' &&
        (u.reset_requested_at || u.must_change_password)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.role?.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  return (
    <>
      <PageTitle
        title="Users & Reset Password"
        subtitle="Kelola pendaftaran akun baru serta reset password dengan verifikasi foto kamera."
        action={
          <div className="actions">
            <button
              type="button"
              className="primary"
              onClick={() => setCreateModalOpen(true)}
            >
              <Icon name="plus" size={15} />
              <span>Tambah User</span>
            </button>
            <button type="button" onClick={openLogsModal}>
              <span>Log Bukti Foto</span>
            </button>
            <button onClick={() => load(undefined, false)} disabled={loading}>
              <Icon name="refresh" size={14} />
              <span>{loading ? 'Memuat...' : 'Refresh'}</span>
            </button>
          </div>
        }
      />

      {error && <Alert>{error}</Alert>}

      {pendingCount > 0 && (
        <Alert>
          Terdapat <strong>{pendingCount} permintaan reset password</strong>{' '}
          yang menunggu persetujuan Administrator.
        </Alert>
      )}

      <section className="card">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Cari nama atau email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Semua Akun ({users.length})</option>
            <option value="pending">Minta Reset ({pendingCount})</option>
            <option value="temp">Menunggu Ganti Sandi ({tempCount})</option>
            <option value="normal">Normal</option>
          </select>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>No</th>
                <th>Nama</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status Keamanan</th>
                <th>Catatan</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="7" className="muted-text">
                    {loading
                      ? 'Sedang memuat data akun...'
                      : 'Tidak ada data pengguna.'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u, idx) => {
                  const isSelf = Number(u.id) === Number(currentUser?.id);
                  const isTargetAdmin = u.role === 'administrator';
                  const hasRequest = Boolean(u.reset_requested_at);
                  const isTempPassword = Boolean(u.must_change_password);

                  return (
                    <tr key={u.id}>
                      <td className="mono col-no">{idx + 1}</td>
                      <td className="col-primary">
                        {u.name} {isSelf ? '(Anda)' : ''}
                      </td>
                      <td data-label="Email">{u.email}</td>
                      <td data-label="Role">
                        <span
                          className={`badge ${
                            isTargetAdmin ? 'in' : 'draft'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td data-label="Status Keamanan">
                        {hasRequest ? (
                          <span className="badge cancelled">
                            Minta Reset • {formatDate(u.reset_requested_at)}
                          </span>
                        ) : isTempPassword ? (
                          <span className="badge draft">
                            Menunggu Ganti Sandi
                          </span>
                        ) : (
                          <span className="badge completed">Normal</span>
                        )}
                      </td>
                      <td data-label="Catatan">
                        {u.reset_request_note || '-'}
                      </td>
                      <td className="actions">
                        {isSelf ? (
                          <span className="muted-text">-</span>
                        ) : isTargetAdmin ? (
                          <span className="muted-text">Dilindungi</span>
                        ) : hasRequest ? (
                          <>
                            <button
                              className="primary"
                              disabled={processingId === u.id}
                              onClick={() => setVerifyTarget(u)}
                            >
                              Setujui Reset
                            </button>

                            <button
                              className="danger-text"
                              disabled={processingId === u.id}
                              onClick={() => handleDismiss(u)}
                            >
                              Abaikan
                            </button>
                          </>
                        ) : isTempPassword ? (
                          <button
                            onClick={() => setVerifyTarget(u)}
                            title="Buat ulang sandi sementara dengan verifikasi kamera"
                          >
                            Reset Ulang
                          </button>
                        ) : (
                          <button
                            onClick={() => setVerifyTarget(u)}
                            title="Reset paksa password akun ini dengan verifikasi kamera"
                          >
                            Force Reset
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {createModalOpen && (
        <CreateUserModal
          onClose={() => setCreateModalOpen(false)}
          onCreated={handleUserCreated}
        />
      )}

      {createdResult && (
        <Modal
          title="Akun Pengguna Berhasil Dibuat"
          onClose={() => setCreatedResult(null)}
        >
          <p style={{ marginBottom: 10 }}>
            Berikan detail login berikut kepada{' '}
            <strong>{createdResult.name}</strong> ({createdResult.role}):
          </p>

          <div
            style={{
              padding: '12px 14px',
              borderRadius: 8,
              border: '1px solid var(--border-color, #cbd5e1)',
              background: 'rgba(148, 163, 184, 0.08)',
              marginBottom: 12,
              fontSize: 13.5,
              lineHeight: 1.7,
            }}
          >
            <div>
              <span className="muted-text">Email:</span>{' '}
              <strong>{createdResult.email}</strong>
            </div>
            <div>
              <span className="muted-text">Password Awal:</span>{' '}
              <code style={{ fontWeight: 800, fontSize: 15 }}>
                {createdResult.password}
              </code>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <button
              type="button"
              className="primary"
              onClick={() =>
                copyText(
                  `Email: ${createdResult.email}\nPassword: ${createdResult.password}`,
                  'Email & Password'
                )
              }
            >
              Salin Email & Password
            </button>
          </div>

          {createdResult.mustChangePassword && (
            <p className="hint">
              Saat pertama kali login, <strong>{createdResult.name}</strong>{' '}
              akan otomatis diarahkan ke halaman{' '}
              <strong>Account & Profile</strong> untuk membuat password
              pribadinya.
            </p>
          )}

          <div className="form-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary"
              onClick={() => setCreatedResult(null)}
            >
              Selesai
            </button>
          </div>
        </Modal>
      )}

      {verifyTarget && (
        <ForceResetCameraModal
          target={verifyTarget}
          onClose={() => setVerifyTarget(null)}
          onSuccess={handleCameraResetSuccess}
        />
      )}

      {resetResult && (
        <Modal
          title="Password Sementara Berhasil Dibuat"
          onClose={() => setResetResult(null)}
        >
          <p style={{ marginBottom: 10 }}>
            Berikan password sementara berikut kepada{' '}
            <strong>{resetResult.name}</strong> ({resetResult.email}):
          </p>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '12px 14px',
              borderRadius: 8,
              border: '1px solid var(--border-color, #cbd5e1)',
              background: 'rgba(148, 163, 184, 0.08)',
              marginBottom: 12,
            }}
          >
            <code
              style={{
                fontSize: 16,
                fontWeight: 800,
                letterSpacing: '0.06em',
              }}
            >
              {resetResult.temporaryPassword}
            </code>

            <button
              type="button"
              className="primary"
              onClick={() =>
                copyText(resetResult.temporaryPassword, 'Password sementara')
              }
            >
              Salin Password
            </button>
          </div>

          <p className="hint">
            Bukti foto verifikasi telah tersimpan di{' '}
            <strong>Log Bukti Foto</strong>. Status akun kini menjadi{' '}
            <strong>Menunggu Ganti Sandi</strong> dan akan otomatis kembali{' '}
            <strong>Normal</strong> setelah {resetResult.name} membuat password
            barunya.
          </p>

          <div className="form-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary"
              onClick={() => setResetResult(null)}
            >
              Selesai
            </button>
          </div>
        </Modal>
      )}

      {logsModalOpen && (
        <Modal
          title="Log Bukti Foto Reset Password"
          onClose={() => setLogsModalOpen(false)}
        >
          {loadingLogs ? (
            <p className="muted-text">Memuat riwayat bukti foto...</p>
          ) : resetLogs.length === 0 ? (
            <p className="muted-text">
              Belum ada riwayat reset password yang tercatat.
            </p>
          ) : (
            <div style={{ maxHeight: 420, overflowY: 'auto' }}>
              {resetLogs.map((log) => (
                <div
                  key={log.id}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'flex-start',
                    padding: '10px 0',
                    borderBottom:
                      '1px solid var(--border-color, rgba(148,163,184,0.2))',
                  }}
                >
                  <a
                    href={log.photo_url}
                    target="_blank"
                    rel="noreferrer"
                    title="Klik untuk memperbesar foto"
                  >
                    <img
                      src={log.photo_url}
                      alt="Bukti Verifikasi"
                      style={{
                        width: 84,
                        height: 64,
                        objectFit: 'cover',
                        borderRadius: 6,
                        border: '1px solid var(--border-color, #475569)',
                      }}
                    />
                  </a>
                  <div style={{ flex: 1, fontSize: 12.5 }}>
                    <div>
                      <strong>Pelaku:</strong> {log.admin?.name || '-'} →{' '}
                      <strong>Target:</strong> {log.target_user?.name || '-'}
                    </div>
                    <div className="muted-text">
                      Waktu: {formatDate(log.created_at)} • IP:{' '}
                      {log.ip_address || '-'}
                    </div>
                    {log.reason && (
                      <div style={{ marginTop: 2 }}>
                        Alasan: <em>{log.reason}</em>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="form-actions" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="primary"
              onClick={() => setLogsModalOpen(false)}
            >
              Tutup
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}