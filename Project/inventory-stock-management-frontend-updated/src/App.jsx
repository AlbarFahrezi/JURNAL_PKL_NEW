import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import api from './services/api';
import LoginPage from './LoginPage';
import AppShell from './AppShell';
import ProfilePage from './ProfilePage';
import Icon from './Icons';
import './App.css';

const DashboardCharts = lazy(() => import('./DashboardCharts'));

const emptyPagination = {
  current_page: 1,
  per_page: 10,
  total: 0,
  last_page: 1,
  from: 0,
  to: 0,
};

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

function confirmDialog({
  title = 'Konfirmasi',
  message = 'Apakah Anda yakin?',
  confirmText = 'Hapus',
  cancelText = 'Batal',
  variant = 'danger',
}) {
  return new Promise((resolve) => {
    window.dispatchEvent(
      new CustomEvent('app-confirm', {
        detail: {
          title,
          message,
          confirmText,
          cancelText,
          variant,
          resolve,
        },
      })
    );
  });
}

/*
|--------------------------------------------------------------------------
| Helper untuk membaca response Laravel
|--------------------------------------------------------------------------
*/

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

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}

function formatDate(value) {
  if (!value) return '-';

  return new Date(value).toLocaleString('id-ID');
}

function getLocalDateString() {
  const date = new Date();
  const offset = date.getTimezoneOffset();

  const localDate = new Date(date.getTime() - offset * 60000);

  return localDate.toISOString().slice(0, 10);
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function Pagination({ pagination, onPage }) {
  if (!pagination || pagination.last_page <= 1) {
    return null;
  }

  return (
    <div className="pagination">
      <span>
        Menampilkan {pagination.from || 0}-{pagination.to || 0} dari{' '}
        {pagination.total} data
      </span>

      <div className="pagination-buttons">
        <button
          disabled={pagination.current_page <= 1}
          onClick={() => onPage(pagination.current_page - 1)}
        >
          ‹
        </button>

        <span>
          Halaman {pagination.current_page} / {pagination.last_page}
        </span>

        <button
          disabled={pagination.current_page >= pagination.last_page}
          onClick={() => onPage(pagination.current_page + 1)}
        >
          ›
        </button>
      </div>
    </div>
  );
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

function ConfirmModal({ state, onClose }) {
  if (!state) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={() => onClose(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="modal confirm-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 id="confirm-modal-title">{state.title}</h3>
          <button
            type="button"
            className="icon-button"
            onClick={() => onClose(false)}
            aria-label="Tutup"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <p className="confirm-message">{state.message}</p>

        <div className="form-actions">
          <button type="button" onClick={() => onClose(false)}>
            {state.cancelText || 'Batal'}
          </button>
          <button
            type="button"
            className={state.variant === 'danger' ? 'danger-btn' : 'primary'}
            onClick={() => onClose(true)}
            autoFocus
          >
            {state.confirmText || 'Ya, Lanjutkan'}
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ title, value }) {
  const displayValue =
    typeof value === 'string'
      ? value
      : Number(value ?? 0).toLocaleString('id-ID');

  return (
    <div className="stat-card">
      <span>{title}</span>
      <strong>{displayValue}</strong>
    </div>
  );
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

/*
|--------------------------------------------------------------------------
| NOTIFICATION CENTER (LONCENG MERAH)
|--------------------------------------------------------------------------
*/

function NotificationCenter({ items, onSelect }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  const totalCount = useMemo(
    () => items.reduce((sum, item) => sum + Number(item.count || 0), 0),
    [items]
  );

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleEsc = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'fixed',
        right: 18,
        bottom: 68,
        zIndex: 950,
      }}
    >
      {open && (
        <div
          style={{
            position: 'absolute',
            right: 0,
            bottom: 54,
            width: 320,
            maxWidth: 'calc(100vw - 32px)',
            background: 'var(--card-bg, #ffffff)',
            color: 'var(--text-color, #0f172a)',
            border: '1px solid var(--border-color, #cbd5e1)',
            borderRadius: 12,
            boxShadow: '0 14px 34px rgba(15, 23, 42, 0.22)',
            overflow: 'hidden',
          }}
          role="dialog"
          aria-label="Notifikasi Sistem"
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 14px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              fontWeight: 700,
              fontSize: 13.5,
            }}
          >
            <span>Notifikasi Masuk</span>
            {totalCount > 0 && (
              <span
                style={{
                  background: '#dc2626',
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                {totalCount} perlu tindakan
              </span>
            )}
          </div>

          {items.length === 0 ? (
            <div
              style={{
                padding: '18px 14px',
                fontSize: 13,
                opacity: 0.72,
                textAlign: 'center',
              }}
            >
              Semua aman. Tidak ada pesan atau permintaan baru.
            </div>
          ) : (
            <div style={{ maxHeight: 300, overflowY: 'auto' }}>
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelect(item);
                  }}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    background: 'transparent',
                    border: 'none',
                    borderBottom: '1px solid var(--border-color, #f1f5f9)',
                    borderRadius: 0,
                    padding: '11px 14px',
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 10,
                    cursor: 'pointer',
                    color: 'inherit',
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        marginBottom: 2,
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        opacity: 0.78,
                        lineHeight: 1.35,
                      }}
                    >
                      {item.description}
                    </div>
                  </div>

                  <span
                    style={{
                      background: '#dc2626',
                      color: '#ffffff',
                      fontSize: 11,
                      fontWeight: 700,
                      minWidth: 22,
                      height: 22,
                      padding: '0 6px',
                      borderRadius: 999,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {item.count}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Buka Notifikasi"
        title={
          totalCount > 0
            ? `${totalCount} notifikasi perlu tindakan`
            : 'Notifikasi'
        }
        style={{
          position: 'relative',
          width: 44,
          height: 44,
          borderRadius: '50%',
          background: '#0f172a',
          color: '#ffffff',
          border: '1px solid rgba(255,255,255,0.16)',
          boxShadow: '0 8px 20px rgba(15, 23, 42, 0.28)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {totalCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: -5,
              right: -5,
              background: '#dc2626',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 800,
              minWidth: 20,
              height: 20,
              padding: '0 5px',
              borderRadius: 999,
              border: '2px solid #ffffff',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              lineHeight: 1,
            }}
          >
            {totalCount > 99 ? '99+' : totalCount}
          </span>
        )}
      </button>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| DASHBOARD
|--------------------------------------------------------------------------
*/

function Dashboard({ user, onQuickRestock, onSyncDashboardStats }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('7days');

  const load = useCallback(
    async (showLoading = false, signal) => {
      if (showLoading) {
        setLoading(true);
      }

      setError('');

      try {
        const response = await api.get('/dashboard', {
          params: { period },
          signal,
        });

        const payload = unwrap(response);
        setData(payload);
        onSyncDashboardStats?.(payload);
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
      } finally {
        setLoading(false);
      }
    },
    [period, onSyncDashboardStats]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(true, controller.signal);

    return () => controller.abort();
  }, [load]);

  useEffect(() => {
    const interval = setInterval(() => {
      load(false);
    }, 60000);

    return () => clearInterval(interval);
  }, [load]);

  const numberFormat = (value) => Number(value ?? 0).toLocaleString('id-ID');

  const stockTrend = Array.isArray(data?.stock_trend) ? data.stock_trend : [];

  const rawCategories = data?.category_composition;
  const categories = Array.isArray(rawCategories)
    ? rawCategories
    : Array.isArray(rawCategories?.data)
      ? rawCategories.data
      : Array.isArray(rawCategories?.categories)
        ? rawCategories.categories
        : [];

  const rawTransactions = data?.transaction_composition;
  const transactions = Array.isArray(rawTransactions)
    ? rawTransactions
    : Array.isArray(rawTransactions?.data)
      ? rawTransactions.data
      : [];

  if (loading && !data) {
    return (
      <PageTitle
        title="Dashboard"
        subtitle="Memuat ringkasan operasional inventory..."
      />
    );
  }

  return (
    <>
      <PageTitle
        title="Dashboard"
        subtitle={`Ringkasan operasional inventory • ${user?.name || 'User'}`}
        action={
          <button onClick={() => load(false)} disabled={loading}>
            <Icon name="refresh" size={14} />
            <span>{loading ? 'Memuat...' : 'Refresh'}</span>
          </button>
        }
      />

      {error && <Alert>{error}</Alert>}

      {data && (
        <>
          <div className="dashboard-toolbar">
            <div>
              <strong>Ringkasan Metrik Inventory</strong>
              <span>Sinkronisasi otomatis setiap 60 detik</span>
            </div>

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              <option value="7days">7 Hari Terakhir</option>
              <option value="30days">30 Hari Terakhir</option>
              <option value="year">Tahun Ini</option>
            </select>
          </div>

          <div className="stats-grid">
            <Stat title="Total Produk" value={data.total_products} />
            <Stat title="Total Stok" value={data.total_stock} />
            <Stat title="Stok Rendah" value={data.low_stock_count} />
            <Stat title="Stok Habis" value={data.out_of_stock_count} />
            <Stat title="Stock In Hari Ini" value={data.stock_in_today} />
            <Stat title="Stock Out Hari Ini" value={data.stock_out_today} />

            {user?.role === 'administrator' && (
              <>
                <Stat title="Total Kategori" value={data.total_categories} />
                <Stat title="Total Supplier" value={data.total_suppliers} />
                <Stat title="Total Warehouse" value={data.total_warehouses} />
                <Stat
                  title="Adjustment Hari Ini"
                  value={data.stock_adjustment_today}
                />
              </>
            )}
          </div>

          <Suspense
            fallback={
              <section className="dashboard-chart-card">
                <p className="muted-text">Memuat grafik...</p>
              </section>
            }
          >
            <DashboardCharts
              stockTrend={stockTrend}
              categories={categories}
              transactions={transactions}
            />
          </Suspense>

          <section className="dashboard-chart-card">
            <div className="dashboard-chart-header">
              <div>
                <h3>Daftar Stok Rendah</h3>
                <p>
                  Produk dengan sisa stok antara 1 sampai{' '}
                  {data.low_stock_threshold}
                </p>
              </div>
            </div>

            {data.low_stock_products?.length > 0 ? (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Nama Produk</th>
                      <th>SKU</th>
                      <th>Sisa Stok</th>
                      {onQuickRestock && <th>Aksi Cepat</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {data.low_stock_products.map((product) => (
                      <tr key={product.id}>
                        <td>{product.name}</td>
                        <td className="mono">{product.sku}</td>
                        <td>
                          <span className="stock-low">
                            {numberFormat(product.stock)}
                          </span>
                        </td>
                        {onQuickRestock && (
                          <td className="actions">
                            <button
                              type="button"
                              onClick={() => onQuickRestock(product)}
                              title="Buat draft barang masuk (IN) untuk produk ini"
                            >
                              <Icon name="plus" size={13} />
                              <span>Draft IN</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="dashboard-empty">
                Tidak ada produk dengan stok rendah.
              </p>
            )}
          </section>

          <div className="dashboard-last-updated">
            Terakhir diperbarui: {data.last_updated || '-'}
          </div>
        </>
      )}
    </>
  );
}

/*
|--------------------------------------------------------------------------
| MASTER PAGE
|--------------------------------------------------------------------------
*/

function MasterPage({ type, canManage }) {
  const configs = {
    categories: {
      title: 'Categories',
      singular: 'Category',
      fields: [
        { key: 'name', label: 'Nama', required: true },
        { key: 'description', label: 'Deskripsi', textarea: true },
      ],
    },
    suppliers: {
      title: 'Suppliers',
      singular: 'Supplier',
      fields: [
        { key: 'name', label: 'Nama', required: true },
        { key: 'phone', label: 'Telepon' },
        { key: 'address', label: 'Alamat', textarea: true },
      ],
    },
    warehouses: {
      title: 'Warehouses',
      singular: 'Warehouse',
      fields: [
        { key: 'name', label: 'Nama', required: true },
        { key: 'location', label: 'Lokasi' },
        { key: 'description', label: 'Deskripsi', textarea: true },
      ],
    },
  };

  const cfg = configs[type];

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(emptyPagination);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== search) {
          setPage(1);
        }
        return search;
      });
    }, 350);

    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    async (targetPage = page, signal) => {
      setLoading(true);
      setError('');

      try {
        const r = await api.get(`/${type}`, {
          params: {
            search: debouncedSearch || undefined,
            page: targetPage,
            per_page: perPage,
            sort_by: sortBy,
            sort_order: sortOrder,
          },
          signal,
        });

        setItems(unwrap(r) || []);
        setPagination(r.data.pagination || emptyPagination);
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
      } finally {
        setLoading(false);
      }
    },
    [type, debouncedSearch, page, perPage, sortBy, sortOrder]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(page, controller.signal);

    return () => controller.abort();
  }, [load, page]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      if (modal === 'create') {
        await api.post(`/${type}`, form);
      } else {
        await api.put(`/${type}/${form.id}`, form);
      }

      showToast(
        modal === 'create'
          ? `${cfg.singular} berhasil ditambahkan!`
          : `${cfg.singular} berhasil diperbarui!`,
        'success'
      );
      setModal(null);
      setForm({});
      await load(page);
    } catch (e) {
      const errorMessage = messageFromError(e);
      setError(errorMessage);
      showToast(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  const remove = async (item) => {
    const confirmed = await confirmDialog({
      title: `Hapus ${cfg.singular}`,
      message: `Apakah Anda yakin ingin menghapus "${item.name}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Hapus',
      variant: 'danger',
    });

    if (!confirmed) return;
    setError('');

    try {
      await api.delete(`/${type}/${item.id}`);
      showToast(`${cfg.singular} berhasil dihapus!`, 'success');
      await load(page);
    } catch (e) {
      const errorMessage = messageFromError(e);
      setError(errorMessage);
      showToast(errorMessage, 'error');
    }
  };

  return (
    <>
      <PageTitle
        title={cfg.title}
        subtitle={`Kelola data master ${cfg.singular.toLowerCase()}.`}
        action={
          canManage && (
            <button
              className="primary"
              onClick={() => {
                setForm({});
                setModal('create');
              }}
            >
              <Icon name="plus" size={15} />
              <span>Tambah {cfg.singular}</span>
            </button>
          )
        }
      />

      {error && <Alert>{error}</Alert>}

      <section className="card">
        <div className="toolbar">
          <input
            className="search"
            placeholder={`Cari ${cfg.singular.toLowerCase()}...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setPage(1);
            }}
          >
            <option value="created_at">Terbaru</option>
            <option value="name">Nama</option>
          </select>

          <select
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value);
              setPage(1);
            }}
          >
            <option value="desc">Desc</option>
            <option value="asc">Asc</option>
          </select>

          <select
            value={perPage}
            onChange={(e) => {
              setPerPage(Number(e.target.value));
              setPage(1);
            }}
          >
            <option>10</option>
            <option>25</option>
            <option>50</option>
            <option>100</option>
          </select>

          <button
            onClick={() => {
              setSearch('');
              setDebouncedSearch('');
              setPage(1);
              setSortBy('created_at');
              setSortOrder('desc');
            }}
          >
            Reset
          </button>
        </div>

        {loading ? (
          <p className="muted-text">Memuat data...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  {cfg.fields.map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                  {canManage && <th>Aksi</th>}
                </tr>
              </thead>

              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={cfg.fields.length + (canManage ? 2 : 1)}>
                      Tidak ada data.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td className="mono">{item.id}</td>
                      {cfg.fields.map((f) => (
                        <td key={f.key}>{item[f.key] || '-'}</td>
                      ))}
                      {canManage && (
                        <td className="actions">
                          <button
                            onClick={() => {
                              setForm({ ...item });
                              setModal('edit');
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="danger-text"
                            onClick={() => remove(item)}
                          >
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination pagination={pagination} onPage={(p) => setPage(p)} />
      </section>

      {modal && (
        <Modal
          title={`${modal === 'create' ? 'Tambah' : 'Edit'} ${cfg.singular}`}
          onClose={() => setModal(null)}
        >
          <form onSubmit={submit}>
            {cfg.fields.map((f) => (
              <Field
                key={f.key}
                label={f.label}
                value={form[f.key] || ''}
                onChange={(v) => setForm({ ...form, [f.key]: v })}
                required={f.required}
                textarea={f.textarea}
              />
            ))}

            <div className="form-actions">
              <button type="button" onClick={() => setModal(null)}>
                Batal
              </button>
              <button className="primary" disabled={loading}>
                {loading ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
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

/*
|--------------------------------------------------------------------------
| PRODUCT PAGE
|--------------------------------------------------------------------------
*/

function ProductPage({ canManage, onRefreshNotifications }) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [pagination, setPagination] = useState(emptyPagination);

  const [filters, setFilters] = useState({
    search: '',
    category_id: '',
    date_from: '',
    date_to: '',
    per_page: 10,
    sort_by: 'created_at',
    sort_order: 'desc',
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== filters.search) {
          setPage(1);
        }
        return filters.search;
      });
    }, 350);

    return () => clearTimeout(timer);
  }, [filters.search]);

  const loadOptions = useCallback(async () => {
    try {
      const requests = [
        api.get('/categories', {
          params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
        }),
      ];

      if (canManage) {
        requests.push(
          api.get('/suppliers', {
            params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
          }),
          api.get('/warehouses', {
            params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
          })
        );
      }

      const [c, s, w] = await Promise.all(requests);
      setCategories(unwrap(c) || []);
      if (canManage) {
        setSuppliers(unwrap(s) || []);
        setWarehouses(unwrap(w) || []);
      }
    } catch (e) {
      setError(messageFromError(e));
    }
  }, [canManage]);

  const load = useCallback(
    async (targetPage = page, signal) => {
      setLoading(true);
      setError('');

      try {
        const r = await api.get('/products', {
          params: {
            category_id: filters.category_id || undefined,
            search: debouncedSearch || undefined,
            date_from: filters.date_from || undefined,
            date_to: filters.date_to || undefined,
            per_page: filters.per_page,
            sort_by: filters.sort_by,
            sort_order: filters.sort_order,
            page: targetPage,
          },
          signal,
        });

        setProducts(unwrap(r) || []);
        setPagination(r.data.pagination || emptyPagination);
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
      } finally {
        setLoading(false);
      }
    },
    [
      page,
      debouncedSearch,
      filters.category_id,
      filters.date_from,
      filters.date_to,
      filters.per_page,
      filters.sort_by,
      filters.sort_order,
    ]
  );

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    const controller = new AbortController();
    load(page, controller.signal);

    return () => controller.abort();
  }, [load, page]);

  const updateFilter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    if (key !== 'search') {
      setPage(1);
    }
  };

  const reset = () => {
    setFilters({
      search: '',
      category_id: '',
      date_from: '',
      date_to: '',
      per_page: 10,
      sort_by: 'created_at',
      sort_order: 'desc',
    });
    setDebouncedSearch('');
    setPage(1);
  };

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        category_id: Number(form.category_id),
        supplier_id: Number(form.supplier_id),
        warehouse_id: Number(form.warehouse_id),
        name: form.name,
        sku: form.sku,
        price: Number(form.price),
        description: form.description || undefined,
      };

      if (modal === 'edit') {
        payload.lock_version = Number(form.lock_version);
        await api.put(`/products/${form.id}`, payload);
      } else {
        await api.post('/products', payload);
      }

      setModal(null);
      setForm({});

      showToast(
        modal === 'create'
          ? 'Product berhasil ditambahkan!'
          : 'Product berhasil diperbarui!',
        'success'
      );

      await load(page);
      onRefreshNotifications?.();
    } catch (e) {
      setError(messageFromError(e));
      showToast(messageFromError(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  const remove = async (p) => {
    const confirmed = await confirmDialog({
      title: 'Hapus Product',
      message: `Apakah Anda yakin ingin menghapus product "${p.name}"?`,
      confirmText: 'Hapus',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      setError('');
      await api.delete(`/products/${p.id}`);
      setSuccess('Product berhasil dihapus.');
      showToast('Product berhasil dihapus!', 'success');
      await load(page);
      onRefreshNotifications?.();
    } catch (e) {
      setError(messageFromError(e));
    }
  };

  const startEdit = async (p) => {
    try {
      const r = await api.get(`/products/${p.id}`);
      setForm(unwrap(r));
      setModal('edit');
    } catch (e) {
      setError(messageFromError(e));
    }
  };

  return (
    <>
      <PageTitle
        title="Products"
        subtitle={
          canManage
            ? 'Master katalog produk, kontrol SKU, harga, dan ketersediaan stok.'
            : 'Katalog produk (Read-Only) untuk pengecekan SKU, harga, dan stok gudang.'
        }
        action={
          canManage && (
            <button
              className="primary"
              onClick={() => {
                setForm({
                  category_id: '',
                  supplier_id: '',
                  warehouse_id: '',
                  name: '',
                  sku: '',
                  price: '',
                  description: '',
                });
                setModal('create');
              }}
            >
              <Icon name="plus" size={15} />
              <span>Tambah Product</span>
            </button>
          )
        }
      />

      {success && <Alert type="success">{success}</Alert>}
      {error && <Alert>{error}</Alert>}

      <section className="card">
        <div className="filter-grid">
          <input
            placeholder="Cari nama / SKU..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
          />

          <select
            value={filters.category_id}
            onChange={(e) => updateFilter('category_id', e.target.value)}
          >
            <option value="">Semua kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label>
            <span>Dari</span>
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) => updateFilter('date_from', e.target.value)}
            />
          </label>

          <label>
            <span>Sampai</span>
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) => updateFilter('date_to', e.target.value)}
            />
          </label>

          <select
            value={filters.sort_by}
            onChange={(e) => updateFilter('sort_by', e.target.value)}
          >
            <option value="created_at">Tanggal</option>
            <option value="name">Nama</option>
            <option value="sku">SKU</option>
            <option value="price">Harga</option>
            <option value="stock">Stok</option>
            <option value="id">ID</option>
          </select>

          <select
            value={filters.sort_order}
            onChange={(e) => updateFilter('sort_order', e.target.value)}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>

          <select
            value={filters.per_page}
            onChange={(e) => updateFilter('per_page', Number(e.target.value))}
          >
            <option value="10">10 / halaman</option>
            <option value="25">25 / halaman</option>
            <option value="50">50 / halaman</option>
            <option value="100">100 / halaman</option>
          </select>

          <button onClick={reset}>Reset Filter</button>
        </div>

        {loading ? (
          <p className="muted-text">Memuat product...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nama</th>
                  <th>SKU</th>
                  <th>Kategori</th>
                  <th>Harga</th>
                  <th>Stok</th>
                  <th>Warehouse</th>
                  {canManage && <th>Aksi</th>}
                </tr>
              </thead>

              <tbody>
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 8 : 7}>
                      Tidak ada data product.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.id}>
                      <td className="mono">{p.id}</td>
                      <td>{p.name}</td>
                      <td className="mono">{p.sku}</td>
                      <td>{p.category?.name || '-'}</td>
                      <td className="num">{formatRupiah(p.price)}</td>
                      <td>
                        <span className={p.stock <= 5 ? 'stock-low' : 'num'}>
                          {p.stock}
                        </span>
                      </td>
                      <td>{p.warehouse?.name || '-'}</td>

                      {canManage && (
                        <td className="actions">
                          <button onClick={() => startEdit(p)}>Edit</button>
                          <button
                            className="danger-text"
                            onClick={() => remove(p)}
                          >
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination pagination={pagination} onPage={setPage} />
      </section>

      {modal && (
        <Modal
          title={`${modal === 'create' ? 'Tambah' : 'Edit'} Product`}
          onClose={() => setModal(null)}
        >
          <form onSubmit={submit}>
            <Field
              label="Nama"
              value={form.name || ''}
              onChange={(v) => setForm({ ...form, name: v })}
              required
            />
            <Field
              label="SKU"
              value={form.sku || ''}
              onChange={(v) => setForm({ ...form, sku: v })}
              required
            />
            <Field
              label="Harga"
              type="number"
              value={form.price ?? ''}
              onChange={(v) => setForm({ ...form, price: v })}
              required
            />
            <SelectField
              label="Category"
              value={form.category_id || ''}
              onChange={(v) => setForm({ ...form, category_id: v })}
              options={categories}
              required
            />
            <SelectField
              label="Supplier"
              value={form.supplier_id || ''}
              onChange={(v) => setForm({ ...form, supplier_id: v })}
              options={suppliers}
              required
            />
            <SelectField
              label="Warehouse"
              value={form.warehouse_id || ''}
              onChange={(v) => setForm({ ...form, warehouse_id: v })}
              options={warehouses}
              required
            />
            <Field
              label="Deskripsi"
              value={form.description || ''}
              onChange={(v) => setForm({ ...form, description: v })}
              textarea
            />

            {modal === 'edit' && (
              <p className="hint">
                Lock version saat ini: {form.lock_version}
              </p>
            )}

            <div className="form-actions">
              <button type="button" onClick={() => setModal(null)}>
                Batal
              </button>
              <button className="primary" disabled={loading}>
                {loading ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

function SelectField({ label, value, onChange, options, required }) {
  return (
    <label className="field">
      <span>
        {label}
        {required && ' *'}
      </span>

      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
      >
        <option value="">Pilih {label}</option>

        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/*
|--------------------------------------------------------------------------
| STOCK PAGE
|--------------------------------------------------------------------------
*/

function StockPage({ onRefreshNotifications, lowStockThreshold = 5 }) {
  const [products, setProducts] = useState([]);
  const [mode, setMode] = useState('IN');
  const [form, setForm] = useState({
    product_id: '',
    quantity: 1,
    stock: 0,
    note: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const loadProducts = useCallback(async (signal) => {
    setLoading(true);
    setError('');

    try {
      const response = await api.get('/products', {
        params: {
          per_page: 100,
          sort_by: 'stock',
          sort_order: 'asc',
        },
        signal,
      });
      setProducts(unwrap(response) || []);
    } catch (e) {
      if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
      setError(messageFromError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadProducts(controller.signal);

    return () => controller.abort();
  }, [loadProducts]);

  const alertProducts = useMemo(
    () =>
      products.filter(
        (p) => Number(p.stock ?? 0) <= Number(lowStockThreshold)
      ),
    [products, lowStockThreshold]
  );

  const selectedProduct = useMemo(
    () =>
      products.find((p) => Number(p.id) === Number(form.product_id)) || null,
    [products, form.product_id]
  );

  const productOptions = useMemo(
    () =>
      products.map((p) => {
        const currentStock = Number(p.stock ?? 0);
        const stockLabel =
          currentStock <= 0
            ? 'STOK HABIS (0)'
            : currentStock <= Number(lowStockThreshold)
              ? `Stok Rendah (${currentStock})`
              : `Stok: ${currentStock}`;

        return {
          id: p.id,
          name: `${p.name}${p.sku ? ` [${p.sku}]` : ''} — ${stockLabel}`,
        };
      }),
    [products, lowStockThreshold]
  );

  const handlePickAlertProduct = (product) => {
    setMode('IN');
    setForm((prev) => ({
      ...prev,
      product_id: String(product.id),
      quantity: 1,
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const path =
        mode === 'IN'
          ? '/stock-in'
          : mode === 'OUT'
            ? '/stock-out'
            : '/stock-adjustment';

      const payload =
        mode === 'ADJUSTMENT'
          ? {
              product_id: Number(form.product_id),
              stock: Number(form.stock),
              note: form.note || undefined,
            }
          : {
              product_id: Number(form.product_id),
              quantity: Number(form.quantity),
              note: form.note || undefined,
            };

      const r = await api.post(path, payload);
      showToast(r.data.message || 'Stok berhasil diproses.');

      setForm({
        product_id: '',
        quantity: 1,
        stock: 0,
        note: '',
      });

      await loadProducts();
      onRefreshNotifications?.();
    } catch (e) {
      setError(messageFromError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageTitle
        title="Stock Management"
        subtitle="Pencatatan Stock In, Stock Out, dan penyesuaian stok (Stock Adjustment)."
      />

      {error && <Alert>{error}</Alert>}

      {alertProducts.length > 0 && (
        <section className="card narrow" style={{ marginBottom: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <div>
              <strong style={{ display: 'block', fontSize: 14 }}>
                Perlu Restock ({alertProducts.length} Produk)
              </strong>
              <span className="muted-text" style={{ fontSize: 12.5 }}>
                Produk dengan stok habis atau mendekati batas minimum (≤{' '}
                {lowStockThreshold})
              </span>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Produk</th>
                  <th>SKU</th>
                  <th>Sisa Stok</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {alertProducts.map((p) => {
                  const isSelected =
                    Number(form.product_id) === Number(p.id) && mode === 'IN';
                  return (
                    <tr key={p.id}>
                      <td>{p.name}</td>
                      <td className="mono">{p.sku || '-'}</td>
                      <td>
                        <span className="stock-low">
                          {Number(p.stock ?? 0) <= 0
                            ? 'Habis (0)'
                            : `${p.stock} unit`}
                        </span>
                      </td>
                      <td className="actions">
                        <button
                          type="button"
                          className={isSelected ? 'primary' : ''}
                          onClick={() => handlePickAlertProduct(p)}
                        >
                          {isSelected ? 'Dipilih' : 'Isi Stok (IN)'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card narrow">
        <div className="tabs">
          {['IN', 'OUT', 'ADJUSTMENT'].map((x) => (
            <button
              key={x}
              type="button"
              className={mode === x ? 'active' : ''}
              onClick={() => setMode(x)}
            >
              {x === 'IN'
                ? 'Stock In'
                : x === 'OUT'
                  ? 'Stock Out'
                  : 'Adjustment'}
            </button>
          ))}
        </div>

        <form onSubmit={submit}>
          <SelectField
            label="Product"
            value={form.product_id}
            onChange={(v) => setForm({ ...form, product_id: v })}
            options={productOptions}
            required
          />

          {selectedProduct && (
            <p className="hint" style={{ marginTop: -6, marginBottom: 12 }}>
              Stok saat ini:{' '}
              <strong>{Number(selectedProduct.stock ?? 0)} unit</strong>
              {Number(selectedProduct.stock ?? 0) <= Number(lowStockThreshold)
                ? ' (Perlu restock)'
                : ''}
            </p>
          )}

          {mode === 'ADJUSTMENT' ? (
            <Field
              label="Stok baru"
              type="number"
              value={form.stock}
              onChange={(v) => setForm({ ...form, stock: v })}
              required
            />
          ) : (
            <Field
              label="Jumlah"
              type="number"
              value={form.quantity}
              onChange={(v) => setForm({ ...form, quantity: v })}
              required
            />
          )}

          <Field
            label="Catatan"
            value={form.note}
            onChange={(v) => setForm({ ...form, note: v })}
            textarea
          />

          <button className="primary" disabled={loading}>
            {loading ? 'Memproses...' : 'Simpan Perubahan Stok'}
          </button>
        </form>
      </section>
    </>
  );
}

/*
|--------------------------------------------------------------------------
| STOCK HISTORY
|--------------------------------------------------------------------------
*/

function StockHistoryPage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(emptyPagination);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== search) {
          setPage(1);
        }
        return search;
      });
    }, 350);

    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    async (p = page, signal) => {
      setLoading(true);
      setError('');

      try {
        const r = await api.get('/stock-history', {
          params: {
            search: debouncedSearch || undefined,
            type: type || undefined,
            page: p,
            per_page: perPage,
          },
          signal,
        });

        setItems(unwrap(r) || []);
        setPagination(r.data.pagination || emptyPagination);
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
        showToast(messageFromError(e), 'error');
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, type, page, perPage]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(page, controller.signal);

    return () => controller.abort();
  }, [load, page]);

  return (
    <>
      <PageTitle
        title="Stock History"
        subtitle="Audit trail perubahan stok dari mutasi manual maupun transaksi."
      />

      {error && <Alert>{error}</Alert>}

      <section className="card">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Cari product / catatan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Semua tipe</option>
            <option value="IN">IN</option>
            <option value="OUT">OUT</option>
            <option value="ADJUSTMENT">ADJUSTMENT</option>
          </select>

          <select
            value={perPage}
            onChange={(e) => {
              setPerPage(Number(e.target.value));
              setPage(1);
            }}
          >
            <option>10</option>
            <option>25</option>
            <option>50</option>
            <option>100</option>
          </select>

          <button
            onClick={() => {
              setSearch('');
              setDebouncedSearch('');
              setType('');
              setPage(1);
            }}
          >
            Reset Filter
          </button>
        </div>

        {loading ? (
          <p className="muted-text">Memuat riwayat...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Product</th>
                  <th>Tipe</th>
                  <th>Qty</th>
                  <th>Perubahan Stok</th>
                  <th>Catatan</th>
                  <th>Tanggal</th>
                </tr>
              </thead>

              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan="7">Tidak ada data.</td>
                  </tr>
                ) : (
                  items.map((i) => (
                    <tr key={i.id}>
                      <td className="mono">{i.id}</td>
                      <td>{i.product?.name || '-'}</td>
                      <td>
                        <span className={`badge ${i.type.toLowerCase()}`}>
                          {i.type}
                        </span>
                      </td>
                      <td className="num">{i.quantity}</td>
                      <td className="mono">
                        {i.stock_before} → {i.stock_after}
                      </td>
                      <td>{i.note || '-'}</td>
                      <td>{formatDate(i.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination pagination={pagination} onPage={setPage} />
      </section>
    </>
  );
}

/*
|--------------------------------------------------------------------------
| TRANSACTIONS
|--------------------------------------------------------------------------
*/

function TransactionsPage({
  canManage,
  currentUser,
  initialRestock,
  onClearInitialRestock,
  initialStatusFilter,
  onClearInitialStatusFilter,
  onRefreshNotifications,
}) {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(emptyPagination);
  const [products, setProducts] = useState([]);
  const [ownerFilter, setOwnerFilter] = useState('all');

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    type: '',
    per_page: 10,
  });
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [detail, setDetail] = useState(null);

  const [form, setForm] = useState({
    type: 'IN',
    note: '',
    details: [{ product_id: '', quantity: 1 }],
  });

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!initialStatusFilter) return;

    setFilters((prev) => ({ ...prev, status: initialStatusFilter }));
    setPage(1);
    onClearInitialStatusFilter?.();
  }, [initialStatusFilter, onClearInitialStatusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== filters.search) {
          setPage(1);
        }
        return filters.search;
      });
    }, 350);

    return () => clearTimeout(t);
  }, [filters.search]);

  const loadProducts = useCallback(async () => {
    try {
      const r = await api.get('/products', {
        params: { per_page: 100 },
      });
      setProducts(unwrap(r) || []);
    } catch (e) {
      setError(messageFromError(e));
    }
  }, []);

  const load = useCallback(
    async (p = page, signal) => {
      setLoading(true);
      setError('');

      try {
        const r = await api.get('/transactions', {
          params: {
            search: debouncedSearch || undefined,
            status: filters.status || undefined,
            type: filters.type || undefined,
            per_page: filters.per_page,
            page: p,
          },
          signal,
        });

        setItems(unwrap(r) || []);
        setPagination(r.data.pagination || emptyPagination);
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, filters.status, filters.type, filters.per_page, page]
  );

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    const controller = new AbortController();
    load(page, controller.signal);

    return () => controller.abort();
  }, [load, page]);

  useEffect(() => {
    if (!initialRestock?.product_id) return;

    setForm({
      type: 'IN',
      note: 'Pengajuan restock dari peringatan stok rendah',
      details: [
        {
          product_id: String(initialRestock.product_id),
          quantity: initialRestock.quantity || 1,
        },
      ],
    });
    setModal('create');

    if (onClearInitialRestock) {
      onClearInitialRestock();
    }
  }, [initialRestock, onClearInitialRestock]);

  const setDetailRow = (idx, key, val) => {
    setForm((f) => ({
      ...f,
      details: f.details.map((d, i) =>
        i === idx ? { ...d, [key]: val } : d
      ),
    }));
  };

  const addRow = () => {
    setForm((f) => ({
      ...f,
      details: [...f.details, { product_id: '', quantity: 1 }],
    }));
  };

  const removeRow = (idx) => {
    setForm((f) => ({
      ...f,
      details: f.details.filter((_, i) => i !== idx),
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const payload = {
        type: form.type,
        note: form.note || undefined,
        details: form.details.map((d) => ({
          product_id: Number(d.product_id),
          quantity: Number(d.quantity),
        })),
      };

      if (modal === 'create') {
        await api.post('/transactions', payload);
      } else {
        await api.put(`/transactions/${form.id}`, payload);
      }

      showToast(
        modal === 'create'
          ? 'Transaksi draft berhasil ditambahkan!'
          : 'Transaksi draft berhasil diperbarui!',
        'success'
      );

      setModal(null);
      await load(page);
      onRefreshNotifications?.();
    } catch (e) {
      const errorMessage = messageFromError(e);
      setError(errorMessage);
      showToast(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  const action = async (id, path, options) => {
    const confirmed = await confirmDialog(options);
    if (!confirmed) return;
    setError('');

    try {
      const r = await api.post(`/transactions/${id}/${path}`);
      showToast(r.data.message, 'success');
      await load(page);
      onRefreshNotifications?.();
    } catch (e) {
      const errorMessage = messageFromError(e);
      setError(errorMessage);
      showToast(errorMessage, 'error');
    }
  };

  const remove = async (id) => {
    const confirmed = await confirmDialog({
      title: 'Hapus Draft Transaksi',
      message: 'Apakah Anda yakin ingin menghapus draft transaksi ini?',
      confirmText: 'Hapus',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      await api.delete(`/transactions/${id}`);
      setSuccess('Draft berhasil dihapus.');
      showToast('Draft transaksi berhasil dihapus!', 'success');
      await load(page);
      onRefreshNotifications?.();
    } catch (e) {
      setError(messageFromError(e));
    }
  };

  const openDetail = async (id) => {
    try {
      const r = await api.get(`/transactions/${id}`);
      setDetail(unwrap(r));
    } catch (e) {
      setError(messageFromError(e));
    }
  };

  const printTransactionSlip = (trx) => {
    if (!trx) return;

    const printWindow = window.open('', '_blank', 'width=900,height=750');

    if (!printWindow) {
      setError(
        'Popup diblokir browser. Izinkan popup untuk mencetak bukti transaksi.'
      );
      return;
    }

    const escapeHtml = (value) =>
      String(value ?? '-')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const printedAt = new Date().toLocaleString('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short',
    });

    const docHeading =
      trx.type === 'IN'
        ? 'BUKTI PENERIMAAN BARANG (STOCK IN)'
        : 'SURAT JALAN / BUKTI BARANG KELUAR (STOCK OUT)';

    const resolvedCreatorRole =
      trx.user?.role ||
      (Number(trx.user?.id ?? trx.user_id) === Number(currentUser?.id)
        ? currentUser?.role
        : null) ||
      (trx.user?.name?.toLowerCase() === 'administrator'
        ? 'administrator'
        : trx.user?.name?.toLowerCase() === 'operator'
          ? 'operator'
          : null);

    const creatorRoleLabel =
      resolvedCreatorRole === 'administrator'
        ? 'Administrator'
        : resolvedCreatorRole === 'operator'
          ? 'Operator'
          : 'Petugas Input';

    const rowsHtml = (trx.details || [])
      .map(
        (d, idx) => `
        <tr>
          <td class="center">${idx + 1}</td>
          <td>${escapeHtml(d.product?.name || `Product #${d.product_id}`)}</td>
          <td class="mono">${escapeHtml(d.product?.sku || '-')}</td>
          <td class="num">${Number(d.quantity ?? 0).toLocaleString('id-ID')}</td>
          <td class="num">${escapeHtml(formatRupiah(d.price))}</td>
          <td class="num"><strong>${escapeHtml(formatRupiah(d.subtotal))}</strong></td>
        </tr>
      `
      )
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="id">
        <head>
          <meta charset="UTF-8" />
          <title>Bukti Transaksi ${escapeHtml(trx.transaction_code)}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 14mm 15mm;
            }
            * {
              box-sizing: border-box;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
              color: #0f172a;
              background: #ffffff;
              font-size: 12px;
              line-height: 1.45;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .slip-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 16px;
              padding-bottom: 12px;
              margin-bottom: 16px;
              border-bottom: 2px solid #0f172a;
            }
            .brand {
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.08em;
              text-transform: uppercase;
              color: #475569;
              margin-bottom: 4px;
            }
            .title {
              font-size: 17px;
              font-weight: 700;
              margin: 0 0 4px;
            }
            .code-box {
              border: 1px solid #94a3b8;
              background: #f8fafc;
              border-radius: 6px;
              padding: 8px 12px;
              text-align: right;
            }
            .code-box strong {
              display: block;
              font-family: Consolas, 'Courier New', monospace;
              font-size: 13px;
              margin-bottom: 2px;
            }
            .meta-grid {
              display: grid;
              grid-template-columns: repeat(2, minmax(0, 1fr));
              gap: 8px 20px;
              margin-bottom: 16px;
              padding: 10px 12px;
              border: 1px solid #cbd5e1;
              border-radius: 6px;
              background: #f8fafc;
            }
            .meta-item span {
              color: #475569;
              display: inline-block;
              width: 125px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 16px;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 7px 9px;
              font-size: 11.5px;
              text-align: left;
            }
            th {
              background: #f1f5f9;
              font-weight: 700;
            }
            .center { text-align: center; }
            .num {
              text-align: right;
              white-space: nowrap;
              font-variant-numeric: tabular-nums;
            }
            .mono {
              font-family: Consolas, 'Courier New', monospace;
              font-size: 11px;
            }
            .total-row td {
              background: #f8fafc;
              font-weight: 700;
              font-size: 12.5px;
            }
            .note-box {
              border: 1px dashed #cbd5e1;
              padding: 8px 12px;
              border-radius: 6px;
              margin-bottom: 28px;
              font-size: 11.5px;
            }
            .signatures {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              gap: 20px;
              margin-top: 32px;
              text-align: center;
            }
            .sig-col .sig-space {
              height: 64px;
              border-bottom: 1px solid #334155;
              margin: 0 14px 6px;
            }
            .sig-role {
              font-size: 11px;
              color: #475569;
            }
            .footer {
              margin-top: 28px;
              padding-top: 8px;
              border-top: 1px solid #e2e8f0;
              display: flex;
              justify-content: space-between;
              font-size: 10px;
              color: #64748b;
            }
          </style>
        </head>
        <body>
          <div class="slip-header">
            <div>
              <div class="brand">Inventory Stock Management</div>
              <h1 class="title">${docHeading}</h1>
              <div>Dokumen Operasional Pergerakan Barang</div>
            </div>
            <div class="code-box">
              <strong>${escapeHtml(trx.transaction_code)}</strong>
              <span>Status: ${escapeHtml(String(trx.status || '-').toUpperCase())}</span>
            </div>
          </div>

          <div class="meta-grid">
            <div class="meta-item"><span>Tanggal Transaksi</span>: <strong>${escapeHtml(formatDate(trx.created_at))}</strong></div>
            <div class="meta-item"><span>Tipe Mutasi</span>: <strong>${trx.type === 'IN' ? 'IN (Barang Masuk)' : 'OUT (Barang Keluar)'}</strong></div>
            <div class="meta-item"><span>Petugas Input</span>: <strong>${escapeHtml(trx.user?.name || currentUser?.name || '-')}</strong></div>
            <div class="meta-item"><span>Tanggal Cetak</span>: <strong>${escapeHtml(printedAt)}</strong></div>
          </div>

          <table>
            <thead>
              <tr>
                <th class="center" style="width: 38px;">No</th>
                <th>Nama Produk</th>
                <th>SKU</th>
                <th class="num">Qty</th>
                <th class="num">Harga Satuan</th>
                <th class="num">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr class="total-row">
                <td colspan="5" class="num">TOTAL NILAI TRANSAKSI</td>
                <td class="num">${escapeHtml(formatRupiah(trx.total))}</td>
              </tr>
            </tbody>
          </table>

          <div class="note-box">
            <strong>Catatan Operasional:</strong> ${escapeHtml(trx.note || 'Tidak ada catatan tambahan.')}
          </div>

          <div class="signatures">
            <div class="sig-col">
              <div class="sig-role">Dibuat Oleh (${escapeHtml(creatorRoleLabel)})</div>
              <div class="sig-space"></div>
              <strong>${escapeHtml(trx.user?.name || currentUser?.name || 'Petugas Gudang')}</strong>
            </div>
            <div class="sig-col">
              <div class="sig-role">${trx.type === 'IN' ? 'Diserahkan Oleh (Pengirim)' : 'Diterima Oleh (Penerima)'}</div>
              <div class="sig-space"></div>
              <strong>( .................................... )</strong>
            </div>
            <div class="sig-col">
              <div class="sig-role">Disetujui Oleh (Administrator)</div>
              <div class="sig-space"></div>
              <strong>( .................................... )</strong>
            </div>
          </div>

          <div class="footer">
            <span>Inventory Stock Management • Bukti Transaksi Resmi</span>
            <span>Dicetak pada ${escapeHtml(printedAt)}</span>
          </div>
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  const visibleItems = useMemo(() => {
    if (ownerFilter !== 'mine' || !currentUser?.id) {
      return items;
    }
    return items.filter(
      (t) => Number(t.user_id ?? t.user?.id) === Number(currentUser.id)
    );
  }, [items, ownerFilter, currentUser]);

  const totalPreview = useMemo(
    () =>
      form.details.reduce((sum, d) => {
        const p = products.find(
          (x) => Number(x.id) === Number(d.product_id)
        );
        return sum + Number(p?.price || 0) * Number(d.quantity || 0);
      }, 0),
    [form, products]
  );

  return (
    <>
      <PageTitle
        title="Transactions"
        subtitle={
          canManage
            ? 'Alur draft, approval penyelesaian (Complete), pembatalan, dan validasi stok.'
            : 'Input transaksi barang masuk/keluar (Draft) dan cetak bukti serah terima barang.'
        }
        action={
          <button
            className="primary"
            onClick={() => {
              setForm({
                type: 'IN',
                note: '',
                details: [{ product_id: '', quantity: 1 }],
              });
              setModal('create');
            }}
          >
            <Icon name="plus" size={15} />
            <span>Buat Transaksi</span>
          </button>
        }
      />

      {success && <Alert type="success">{success}</Alert>}
      {error && <Alert>{error}</Alert>}

      <section className="card">
        <div className="toolbar">
          <input
            className="search"
            placeholder="Cari kode transaksi..."
            value={filters.search}
            onChange={(e) =>
              setFilters({ ...filters, search: e.target.value })
            }
          />

          <select
            value={filters.type}
            onChange={(e) => {
              setFilters({ ...filters, type: e.target.value });
              setPage(1);
            }}
          >
            <option value="">Semua tipe</option>
            <option value="IN">IN</option>
            <option value="OUT">OUT</option>
          </select>

          <select
            value={filters.status}
            onChange={(e) => {
              setFilters({ ...filters, status: e.target.value });
              setPage(1);
            }}
          >
            <option value="">Semua status</option>
            <option value="draft">Draft</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
          >
            <option value="all">Semua Petugas</option>
            <option value="mine">
              Transaksi Saya ({currentUser?.name || 'Saya'})
            </option>
          </select>

          <select
            value={filters.per_page}
            onChange={(e) => {
              setFilters({ ...filters, per_page: Number(e.target.value) });
              setPage(1);
            }}
          >
            <option>10</option>
            <option>25</option>
            <option>50</option>
            <option>100</option>
          </select>
        </div>

        {loading ? (
          <p className="muted-text">Memuat transaksi...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Kode</th>
                  <th>Petugas</th>
                  <th>Tipe</th>
                  <th>Status</th>
                  <th>Total</th>
                  <th>Tanggal</th>
                  <th>Aksi</th>
                </tr>
              </thead>

              <tbody>
                {visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan="8">Tidak ada transaksi.</td>
                  </tr>
                ) : (
                  visibleItems.map((t) => (
                    <tr key={t.id}>
                      <td className="mono">{t.id}</td>
                      <td className="mono">{t.transaction_code}</td>
                      <td>{t.user?.name || '-'}</td>
                      <td>
                        <span className={`badge ${t.type.toLowerCase()}`}>
                          {t.type}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${t.status}`}>{t.status}</span>
                      </td>
                      <td className="num">{formatRupiah(t.total)}</td>
                      <td>{formatDate(t.created_at)}</td>

                      <td className="actions">
                        <button onClick={() => openDetail(t.id)}>Detail</button>

                        {t.status === 'draft' && (
                          <>
                            <button
                              onClick={() => {
                                setForm({
                                  id: t.id,
                                  type: t.type,
                                  note: t.note || '',
                                  details: (t.details || []).map((d) => ({
                                    product_id: d.product_id,
                                    quantity: d.quantity,
                                  })),
                                });
                                setModal('edit');
                              }}
                            >
                              Edit
                            </button>

                            {canManage && (
                              <button
                                className="success-text"
                                onClick={() =>
                                  action(t.id, 'complete', {
                                    title: 'Selesaikan Transaksi',
                                    message:
                                      'Apakah Anda yakin ingin menyelesaikan transaksi ini? Stok barang akan diperbarui.',
                                    confirmText: 'Complete',
                                    variant: 'primary',
                                  })
                                }
                              >
                                Complete
                              </button>
                            )}

                            <button
                              onClick={() =>
                                action(t.id, 'cancel', {
                                  title: 'Batalkan Transaksi',
                                  message:
                                    'Apakah Anda yakin ingin membatalkan transaksi draft ini?',
                                  confirmText: 'Batalkan',
                                  variant: 'danger',
                                })
                              }
                            >
                              Cancel
                            </button>

                            <button
                              className="danger-text"
                              onClick={() => remove(t.id)}
                            >
                              Hapus
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <Pagination pagination={pagination} onPage={setPage} />
      </section>

      {modal && (
        <Modal
          title={
            modal === 'create'
              ? 'Buat Draft Transaksi'
              : 'Edit Draft Transaksi'
          }
          onClose={() => setModal(null)}
        >
          <form onSubmit={submit}>
            <SelectSimple
              label="Tipe"
              value={form.type}
              onChange={(v) => setForm({ ...form, type: v })}
              options={[
                { id: 'IN', name: 'IN (Barang Masuk)' },
                { id: 'OUT', name: 'OUT (Barang Keluar)' },
              ]}
            />

            {form.details.map((d, i) => (
              <div className="detail-row" key={i}>
                <SelectField
                  label={`Product #${i + 1}`}
                  value={d.product_id}
                  onChange={(v) => setDetailRow(i, 'product_id', v)}
                  options={products}
                  required
                />

                <Field
                  label="Qty"
                  type="number"
                  value={d.quantity}
                  onChange={(v) => setDetailRow(i, 'quantity', v)}
                  required
                />

                {form.details.length > 1 && (
                  <button
                    type="button"
                    className="danger-text"
                    onClick={() => removeRow(i)}
                  >
                    Hapus baris
                  </button>
                )}
              </div>
            ))}

            <button type="button" onClick={addRow}>
              <Icon name="plus" size={14} />
              <span>Tambah Product</span>
            </button>

            <Field
              label="Catatan"
              value={form.note}
              onChange={(v) => setForm({ ...form, note: v })}
              textarea
            />

            <div className="total-preview">
              <span>Estimasi total transaksi</span>
              <strong>{formatRupiah(totalPreview)}</strong>
            </div>

            <div className="form-actions">
              <button type="button" onClick={() => setModal(null)}>
                Batal
              </button>
              <button className="primary" disabled={loading}>
                {loading ? 'Menyimpan...' : 'Simpan Draft'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal
          title={`Detail ${detail.transaction_code}`}
          onClose={() => setDetail(null)}
        >
          <div className="detail-summary">
            <p>
              <b>Petugas:</b> {detail.user?.name || '-'}
            </p>
            <p>
              <b>Tipe:</b> {detail.type}
            </p>
            <p>
              <b>Status:</b> {detail.status}
              {!canManage && detail.status === 'draft' && (
                <span className="muted-text">
                  {' '}
                  (Menunggu persetujuan Complete dari Administrator)
                </span>
              )}
            </p>
            <p>
              <b>Total:</b> {formatRupiah(detail.total)}
            </p>
            <p>
              <b>Catatan:</b> {detail.note || '-'}
            </p>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Harga</th>
                  <th>Subtotal</th>
                </tr>
              </thead>

              <tbody>
                {(detail.details || []).map((d) => (
                  <tr key={d.id}>
                    <td>
                      {d.product?.name || `Product #${d.product_id}`}
                    </td>
                    <td className="num">{d.quantity}</td>
                    <td className="num">{formatRupiah(d.price)}</td>
                    <td className="num">{formatRupiah(d.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4>Transaction Log</h4>

          {(detail.logs || []).map((l) => (
            <div className="log-item" key={l.id}>
              {l.old_status} → {l.new_status} — {l.note || '-'} —{' '}
              {formatDate(l.created_at)}
            </div>
          ))}

          <div className="form-actions" style={{ marginTop: 16 }}>
            <button type="button" onClick={() => setDetail(null)}>
              Tutup
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => printTransactionSlip(detail)}
            >
              <Icon name="printer" size={14} />
              <span>Cetak Bukti / Surat Jalan</span>
            </button>
          </div>
        </Modal>
      )}
    </>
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

/*
|--------------------------------------------------------------------------
| REPORT PAGE
|--------------------------------------------------------------------------
*/

function ReportPage() {
  const today = getLocalDateString();
  const currentYear = new Date().getFullYear();

  const [mode, setMode] = useState('period');
  const [date, setDate] = useState(today);
  const [dateFrom, setDateFrom] = useState(`${currentYear}-01-01`);
  const [dateTo, setDateTo] = useState(today);
  const [view, setView] = useState('summary');
  const [type, setType] = useState('');

  const [report, setReport] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDaily = async () => {
    if (!date) {
      setError('Tanggal laporan wajib dipilih.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const r = await api.get('/reports/daily', {
        params: { date },
      });

      setReport(unwrap(r));
      setStatistics(null);
    } catch (e) {
      setError(messageFromError(e));
      setReport(null);
      setStatistics(null);
    } finally {
      setLoading(false);
    }
  };

  const loadPeriod = async () => {
    if (!dateFrom || !dateTo) {
      setError('Tanggal awal dan tanggal akhir wajib diisi.');
      return;
    }

    if (dateFrom > dateTo) {
      setError('Tanggal awal tidak boleh lebih besar dari tanggal akhir.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [reportResponse, statisticsResponse] = await Promise.all([
        api.get('/reports/period', {
          params: {
            date_from: dateFrom,
            date_to: dateTo,
            view,
            type: type || undefined,
          },
        }),
        api.get('/reports/statistics', {
          params: {
            date_from: dateFrom,
            date_to: dateTo,
            type: type || undefined,
          },
        }),
      ]);

      setReport(unwrap(reportResponse));
      setStatistics(unwrap(statisticsResponse));
    } catch (e) {
      setError(messageFromError(e));
      setReport(null);
      setStatistics(null);
    } finally {
      setLoading(false);
    }
  };

  const load = async () => {
    if (mode === 'daily') {
      await loadDaily();
    } else {
      await loadPeriod();
    }
  };

  const exportReport = async (format) => {
    if (mode !== 'period' || !report) {
      const msg = 'Export hanya tersedia untuk laporan periode.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');

    try {
      const response = await api.get(`/reports/export/${format}`, {
        params: {
          date_from: dateFrom,
          date_to: dateTo,
          view,
          type: type || undefined,
        },
        responseType: 'blob',
      });

      const blob = new Blob([response.data], {
        type:
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `laporan-${dateFrom}-sampai-${dateTo}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);

      showToast(
        format === 'pdf'
          ? 'Laporan PDF berhasil diunduh!'
          : 'Laporan Excel berhasil diunduh!',
        'success'
      );
    } catch (e) {
      const msg = 'Gagal mengunduh laporan. Silakan coba lagi.';
      setError(msg);
      showToast(msg, 'error');
      console.error('Export error:', e);
    }
  };

  const summary = report?.summary || null;

  const transactions = Array.isArray(report?.transactions)
    ? report.transactions
    : Array.isArray(report?.transactions?.data)
      ? report.transactions.data
      : [];

  const printReport = () => {
    if (!report) return;

    const printWindow = window.open('', '_blank', 'width=1100,height=800');

    if (!printWindow) {
      setError(
        'Popup diblokir browser. Izinkan popup untuk mencetak laporan.'
      );
      return;
    }

    const escapeHtml = (value) =>
      String(value ?? '-')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const printedAt = new Date().toLocaleString('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short',
    });

    const periodText =
      mode === 'daily'
        ? `Tanggal: ${escapeHtml(report.date)}`
        : `Periode: ${escapeHtml(report.date_from)} s/d ${escapeHtml(report.date_to)}`;

    const filterTypeText =
      report.filter?.type === 'all' || !report.filter?.type
        ? 'Semua Tipe (IN & OUT)'
        : escapeHtml(report.filter.type);

    const viewText = view === 'summary' ? 'Summary (Ringkasan)' : 'Detail';

    const pctChange =
      statistics?.percentage_change === null ||
      statistics?.percentage_change === undefined
        ? 'N/A'
        : `${Number(statistics.percentage_change) > 0 ? '+' : ''}${Number(
            statistics.percentage_change
          ).toLocaleString('id-ID', {
            maximumFractionDigits: 2,
          })}%`;

    const summarySection = summary
      ? `
        <div class="section">
          <div class="section-title">Ringkasan Operasional</div>
          <div class="kpi-grid-4">
            <div class="kpi-card">
              <span class="kpi-label">Total Transaksi</span>
              <strong class="kpi-value">${Number(summary.total_transactions ?? 0).toLocaleString('id-ID')}</strong>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Total Barang Masuk (IN)</span>
              <strong class="kpi-value text-in">${Number(summary.total_in ?? 0).toLocaleString('id-ID')}</strong>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Total Barang Keluar (OUT)</span>
              <strong class="kpi-value text-out">${Number(summary.total_out ?? 0).toLocaleString('id-ID')}</strong>
            </div>
            <div class="kpi-card highlight">
              <span class="kpi-label">Total Nilai Transaksi</span>
              <strong class="kpi-value">${escapeHtml(formatRupiah(summary.total_value))}</strong>
            </div>
          </div>
          ${
            mode === 'period'
              ? `
            <div class="kpi-grid-3">
              <div class="kpi-card">
                <span class="kpi-label">Rata-rata Nilai</span>
                <strong class="kpi-value">${escapeHtml(formatRupiah(summary.average_value))}</strong>
              </div>
              <div class="kpi-card">
                <span class="kpi-label">Transaksi Tertinggi</span>
                <strong class="kpi-value">${escapeHtml(formatRupiah(summary.highest_value))}</strong>
              </div>
              <div class="kpi-card">
                <span class="kpi-label">Transaksi Terendah</span>
                <strong class="kpi-value">${escapeHtml(formatRupiah(summary.lowest_value))}</strong>
              </div>
            </div>
          `
              : ''
          }
        </div>
      `
      : '';

    const statisticsSection = statistics
      ? `
        <div class="section">
          <div class="section-title">Perbandingan Statistik Periode</div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Metrik</th>
                <th class="num">Periode Sekarang</th>
                <th class="num">Periode Sebelumnya</th>
                <th class="num">Perubahan Nilai</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Jumlah Transaksi</strong></td>
                <td class="num">${Number(statistics.current_period?.total_transactions ?? 0).toLocaleString('id-ID')} transaksi</td>
                <td class="num">${Number(statistics.previous_period?.total_transactions ?? 0).toLocaleString('id-ID')} transaksi</td>
                <td class="num" rowspan="2" style="vertical-align: middle;">
                  <span class="change-pill">${escapeHtml(pctChange)}</span>
                </td>
              </tr>
              <tr>
                <td><strong>Total Nilai Transaksi</strong></td>
                <td class="num"><strong>${escapeHtml(formatRupiah(statistics.current_period?.total_value))}</strong></td>
                <td class="num">${escapeHtml(formatRupiah(statistics.previous_period?.total_value))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `
      : '';

    const transactionRows = transactions
      .map(
        (trx, idx) => `
        <tr>
          <td class="center">${idx + 1}</td>
          <td class="mono">${escapeHtml(trx.transaction_code)}</td>
          <td>${escapeHtml(trx.user?.name || '-')}</td>
          <td class="center"><span class="pill">${escapeHtml(trx.type)}</span></td>
          <td class="center">${escapeHtml(trx.status)}</td>
          <td class="num">${escapeHtml(formatRupiah(trx.total))}</td>
          <td>${escapeHtml(formatDate(trx.created_at))}</td>
        </tr>
      `
      )
      .join('');

    const transactionsSection = `
      <div class="section">
        <div class="section-title">Detail Transaksi</div>
        ${
          transactions.length === 0
            ? `<div class="empty-note">${
                mode === 'period' && view === 'summary'
                  ? 'Laporan dicetak dalam mode <strong>Summary</strong>. Pilih tampilan <strong>Detail</strong> pada filter laporan untuk menampilkan daftar rincian transaksi.'
                  : 'Tidak ada data transaksi pada periode yang dipilih.'
              }</div>`
            : `
              <table class="data-table">
                <thead>
                  <tr>
                    <th class="center" style="width: 36px;">No</th>
                    <th>Kode Transaksi</th>
                    <th>Petugas</th>
                    <th class="center">Tipe</th>
                    <th class="center">Status</th>
                    <th class="num">Total</th>
                    <th>Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  ${transactionRows}
                </tbody>
              </table>
            `
        }
      </div>
    `;

    const productDetailRows =
      mode === 'period' && view === 'detail' && transactions.length > 0
        ? transactions
            .flatMap((trx) =>
              (trx.details || []).map(
                (d) => `
                <tr>
                  <td class="mono">${escapeHtml(trx.transaction_code)}</td>
                  <td>${escapeHtml(d.product?.name || `Product #${d.product_id}`)}</td>
                  <td class="mono">${escapeHtml(d.product?.sku || '-')}</td>
                  <td class="num">${Number(d.quantity ?? 0).toLocaleString('id-ID')}</td>
                  <td class="num">${escapeHtml(formatRupiah(d.price))}</td>
                  <td class="num">${escapeHtml(formatRupiah(d.subtotal))}</td>
                </tr>
              `
              )
            )
            .join('')
        : '';

    const productDetailSection = productDetailRows
      ? `
        <div class="section">
          <div class="section-title">Rincian Item Produk</div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Kode Transaksi</th>
                <th>Nama Produk</th>
                <th>SKU</th>
                <th class="num">Qty</th>
                <th class="num">Harga Satuan</th>
                <th class="num">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${productDetailRows}
            </tbody>
          </table>
        </div>
      `
      : '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="id">
        <head>
          <meta charset="UTF-8" />
          <title>Laporan Inventory Stock Management</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 14mm 15mm;
            }
            * {
              box-sizing: border-box;
            }
            body {
              margin: 0;
              padding: 0;
              font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
              color: #0f172a;
              background: #ffffff;
              font-size: 12px;
              line-height: 1.45;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .doc-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 16px;
              padding-bottom: 14px;
              margin-bottom: 18px;
              border-bottom: 2px solid #0f172a;
            }
            .doc-brand {
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.08em;
              text-transform: uppercase;
              color: #475569;
              margin-bottom: 4px;
            }
            .doc-title {
              font-size: 20px;
              font-weight: 700;
              margin: 0 0 6px;
              color: #0f172a;
            }
            .doc-meta-list {
              font-size: 11.5px;
              color: #334155;
            }
            .doc-meta-list span {
              display: inline-block;
              margin-right: 14px;
            }
            .doc-badge-box {
              text-align: right;
              border: 1px solid #cbd5e1;
              background: #f8fafc;
              border-radius: 6px;
              padding: 8px 12px;
              min-width: 170px;
            }
            .doc-badge-title {
              font-size: 10px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.06em;
              color: #0f172a;
              margin-bottom: 2px;
            }
            .doc-badge-sub {
              font-size: 10.5px;
              color: #475569;
            }
            .section {
              margin-bottom: 18px;
              break-inside: avoid;
            }
            .section-title {
              font-size: 12.5px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              color: #1e293b;
              margin-bottom: 8px;
              padding-bottom: 4px;
              border-bottom: 1px solid #e2e8f0;
            }
            .kpi-grid-4 {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 8px;
              margin-bottom: 8px;
            }
            .kpi-grid-3 {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              gap: 8px;
            }
            .kpi-card {
              border: 1px solid #cbd5e1;
              border-radius: 6px;
              padding: 9px 11px;
              background: #ffffff;
            }
            .kpi-card.highlight {
              background: #f8fafc;
              border-color: #94a3b8;
            }
            .kpi-label {
              display: block;
              font-size: 10.5px;
              color: #475569;
              margin-bottom: 4px;
            }
            .kpi-value {
              display: block;
              font-size: 13.5px;
              font-weight: 700;
              color: #0f172a;
              white-space: nowrap;
              font-variant-numeric: tabular-nums;
            }
            .text-in {
              color: #15803d;
            }
            .text-out {
              color: #b91c1c;
            }
            .data-table {
              width: 100%;
              border-collapse: collapse;
            }
            .data-table th,
            .data-table td {
              border: 1px solid #cbd5e1;
              padding: 7px 9px;
              text-align: left;
              font-size: 11px;
              vertical-align: top;
            }
            .data-table th {
              background: #f1f5f9;
              font-weight: 700;
              color: #1e293b;
            }
            .data-table tr {
              break-inside: avoid;
            }
            .num {
              text-align: right !important;
              white-space: nowrap;
              font-variant-numeric: tabular-nums;
            }
            .center {
              text-align: center !important;
            }
            .mono {
              font-family: Consolas, 'Courier New', monospace;
              font-size: 10.5px;
            }
            .pill,
            .change-pill {
              display: inline-block;
              padding: 2px 8px;
              border-radius: 999px;
              border: 1px solid #94a3b8;
              background: #f8fafc;
              font-size: 10px;
              font-weight: 700;
            }
            .empty-note {
              border: 1px dashed #cbd5e1;
              background: #f8fafc;
              border-radius: 6px;
              padding: 10px 12px;
              color: #475569;
              font-size: 11px;
            }
            .doc-footer {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-top: 24px;
              padding-top: 10px;
              border-top: 1px solid #cbd5e1;
              font-size: 10.5px;
              color: #64748b;
            }
          </style>
        </head>
        <body>
          <div class="doc-header">
            <div>
              <div class="doc-brand">Inventory Stock Management</div>
              <h1 class="doc-title">Laporan Operasional Inventory</h1>
              <div class="doc-meta-list">
                <span>${periodText}</span>
                ${
                  mode === 'period'
                    ? `<span>• Tipe: <strong>${filterTypeText}</strong></span>
                       <span>• Tampilan: <strong>${viewText}</strong></span>`
                    : ''
                }
              </div>
            </div>
            <div class="doc-badge-box">
              <div class="doc-badge-title">Dokumen Laporan</div>
              <div class="doc-badge-sub">Dicetak: ${escapeHtml(printedAt)}</div>
            </div>
          </div>

          ${summarySection}
          ${statisticsSection}
          ${transactionsSection}
          ${productDetailSection}

          <div class="doc-footer">
            <span>Inventory Stock Management • Sistem Manajemen Stok</span>
            <span>Dicetak pada ${escapeHtml(printedAt)}</span>
          </div>
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 300);
  };

  return (
    <>
      <PageTitle
        title="Reports"
        subtitle="Pratinjau laporan operasional, cetak dokumen, dan export PDF / Excel."
        action={
          <div className="actions">
            <button onClick={load} disabled={loading}>
              <Icon name="refresh" size={14} />
              <span>{loading ? 'Memuat...' : 'Refresh'}</span>
            </button>

            <button
              className="primary"
              onClick={printReport}
              disabled={!report}
            >
              <Icon name="printer" size={14} />
              <span>Print</span>
            </button>

            <button
              onClick={() => exportReport('pdf')}
              disabled={!report || mode !== 'period'}
            >
              <Icon name="filePdf" size={14} />
              <span>Export PDF</span>
            </button>

            <button
              onClick={() => exportReport('excel')}
              disabled={!report || mode !== 'period'}
            >
              <Icon name="fileExcel" size={14} />
              <span>Export Excel</span>
            </button>
          </div>
        }
      />

      {error && <Alert>{error}</Alert>}

      <section className="card report-filter">
        <h3>Filter Laporan</h3>

        <div className="filter-grid">
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setReport(null);
              setStatistics(null);
              setError('');
            }}
          >
            <option value="period">Laporan Periode</option>
            <option value="daily">Laporan Harian</option>
          </select>

          {mode === 'daily' ? (
            <label>
              <span>Tanggal</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          ) : (
            <>
              <label>
                <span>Dari</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </label>

              <label>
                <span>Sampai</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </label>

              <select value={view} onChange={(e) => setView(e.target.value)}>
                <option value="summary">Summary</option>
                <option value="detail">Detail</option>
              </select>

              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Semua tipe</option>
                <option value="IN">IN</option>
                <option value="OUT">OUT</option>
              </select>
            </>
          )}

          <button className="primary" onClick={load} disabled={loading}>
            {loading ? 'Memuat...' : 'Tampilkan Laporan'}
          </button>
        </div>
      </section>

      {loading ? (
        <section className="card">
          <p className="muted-text">Memuat preview laporan...</p>
        </section>
      ) : report ? (
        <section className="report-preview" id="report-print-area">
          <div className="card">
            <div className="report-header">
              <div>
                <h2>Laporan Inventory</h2>

                <p>
                  {mode === 'daily'
                    ? `Tanggal: ${report.date}`
                    : `Periode: ${report.date_from} s/d ${report.date_to}`}
                </p>

                {mode === 'period' && (
                  <>
                    <p>
                      Tipe:{' '}
                      {report.filter?.type === 'all'
                        ? 'Semua'
                        : report.filter?.type || 'Semua'}
                    </p>

                    <p>
                      Tampilan: {view === 'summary' ? 'Summary' : 'Detail'}
                    </p>
                  </>
                )}
              </div>

              <div className="report-status">Preview</div>
            </div>

            {summary && (
              <>
                <h3>Ringkasan</h3>

                <div className="stats-grid">
                  <Stat
                    title="Total Transaksi"
                    value={summary.total_transactions}
                  />
                  <Stat title="Total IN" value={summary.total_in} />
                  <Stat title="Total OUT" value={summary.total_out} />
                  <Stat
                    title="Total Nilai"
                    value={formatRupiah(summary.total_value)}
                  />

                  {mode === 'period' && (
                    <>
                      <Stat
                        title="Rata-rata"
                        value={formatRupiah(summary.average_value)}
                      />
                      <Stat
                        title="Nilai Tertinggi"
                        value={formatRupiah(summary.highest_value)}
                      />
                      <Stat
                        title="Nilai Terendah"
                        value={formatRupiah(summary.lowest_value)}
                      />
                    </>
                  )}
                </div>
              </>
            )}

            {statistics && (
              <div className="card report-statistics">
                <h3>Statistik Periode</h3>

                <div className="stats-grid">
                  <Stat
                    title="Transaksi Periode Sekarang"
                    value={statistics.current_period?.total_transactions}
                  />
                  <Stat
                    title="Nilai Periode Sekarang"
                    value={formatRupiah(statistics.current_period?.total_value)}
                  />
                  <Stat
                    title="Transaksi Periode Sebelumnya"
                    value={statistics.previous_period?.total_transactions}
                  />
                  <Stat
                    title="Nilai Periode Sebelumnya"
                    value={formatRupiah(
                      statistics.previous_period?.total_value
                    )}
                  />
                  <Stat
                    title="Perubahan Nilai"
                    value={
                      statistics.percentage_change === null ||
                      statistics.percentage_change === undefined
                        ? 'N/A'
                        : `${Number(
                            statistics.percentage_change
                          ).toLocaleString('id-ID', {
                            maximumFractionDigits: 2,
                          })}%`
                    }
                  />
                </div>
              </div>
            )}

            <h3>Detail Transaksi</h3>

            {transactions.length === 0 ? (
              <p className="muted-text">Tidak ada transaksi pada laporan ini.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Kode</th>
                      <th>User</th>
                      <th>Tipe</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Tanggal</th>
                    </tr>
                  </thead>

                  <tbody>
                    {transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="mono">{transaction.id}</td>
                        <td className="mono">{transaction.transaction_code}</td>
                        <td>{transaction.user?.name || '-'}</td>
                        <td>
                          <span
                            className={`badge ${transaction.type?.toLowerCase()}`}
                          >
                            {transaction.type}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${transaction.status}`}>
                            {transaction.status}
                          </span>
                        </td>
                        <td className="num">
                          {formatRupiah(transaction.total)}
                        </td>
                        <td>{formatDate(transaction.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {mode === 'period' &&
              view === 'detail' &&
              transactions.length > 0 && (
                <>
                  <h3>Detail Product</h3>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Transaksi</th>
                          <th>Product</th>
                          <th>SKU</th>
                          <th>Qty</th>
                          <th>Harga</th>
                          <th>Subtotal</th>
                        </tr>
                      </thead>

                      <tbody>
                        {transactions.flatMap((transaction) =>
                          (transaction.details || []).map((detail) => (
                            <tr key={`${transaction.id}-${detail.id}`}>
                              <td className="mono">
                                {transaction.transaction_code}
                              </td>
                              <td>
                                {detail.product?.name ||
                                  `Product #${detail.product_id}`}
                              </td>
                              <td className="mono">
                                {detail.product?.sku || '-'}
                              </td>
                              <td className="num">{detail.quantity}</td>
                              <td className="num">
                                {formatRupiah(detail.price)}
                              </td>
                              <td className="num">
                                {formatRupiah(detail.subtotal)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

            <div className="report-footer">
              <span>Inventory Stock Management</span>
              <span>Preview laporan</span>
            </div>
          </div>
        </section>
      ) : (
        <section className="card">
          <p className="muted-text">
            Silakan pilih parameter laporan lalu klik{' '}
            <strong>Tampilkan Laporan</strong>.
          </p>
        </section>
      )}
    </>
  );
}

/*
|--------------------------------------------------------------------------
| APP
|--------------------------------------------------------------------------
*/

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [user, setUser] = useState(() => readStoredUser());
  const [view, setView] = useState('dashboard');
  const [viewHistory, setViewHistory] = useState([]);
  const [booting, setBooting] = useState(() =>
    Boolean(localStorage.getItem('token') && !readStoredUser())
  );
  const [authError, setAuthError] = useState('');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [restockItem, setRestockItem] = useState(null);
  const [trxPresetStatus, setTrxPresetStatus] = useState('');

  const [notifications, setNotifications] = useState({
    draftTransactions: 0,
    lowStock: 0,
    outOfStock: 0,
    lowStockThreshold: 5,
    lowStockNames: [],
  });

  const prevDraftCountRef = useRef(null);

  const handleUserUpdate = useCallback((nextUser) => {
    setUser(nextUser);
    if (nextUser) {
      localStorage.setItem('user', JSON.stringify(nextUser));
    } else {
      localStorage.removeItem('user');
    }
  }, []);

  const handleSyncDashboardStats = useCallback((dashPayload) => {
    if (!dashPayload) return;

    const lowNames = Array.isArray(dashPayload.low_stock_products)
      ? dashPayload.low_stock_products.map(
          (p) => `${p.name} (sisa ${p.stock})`
        )
      : [];

    setNotifications((prev) => ({
      ...prev,
      lowStock: Number(dashPayload.low_stock_count || 0),
      outOfStock: Number(dashPayload.out_of_stock_count || 0),
      lowStockThreshold: Number(
        dashPayload.low_stock_threshold ?? prev.lowStockThreshold ?? 5
      ),
      lowStockNames: lowNames,
    }));
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!token || !user) return;

    const [trxRes, dashRes] = await Promise.allSettled([
      api.get('/transactions', {
        params: { status: 'draft', per_page: 1 },
      }),
      api.get('/dashboard', {
        params: { period: '7days' },
      }),
    ]);

    let nextDraftCount = 0;

    if (trxRes.status === 'fulfilled') {
      const payload = trxRes.value?.data;
      nextDraftCount = Number(
        payload?.pagination?.total ??
          (Array.isArray(unwrap(trxRes.value))
            ? unwrap(trxRes.value).length
            : 0)
      );
    }

    let nextLowStock = 0;
    let nextOutOfStock = 0;
    let nextThreshold = 5;
    let nextLowNames = [];

    if (dashRes.status === 'fulfilled') {
      const dash = unwrap(dashRes.value);
      nextLowStock = Number(dash?.low_stock_count || 0);
      nextOutOfStock = Number(dash?.out_of_stock_count || 0);
      nextThreshold = Number(dash?.low_stock_threshold ?? 5);
      nextLowNames = Array.isArray(dash?.low_stock_products)
        ? dash.low_stock_products.map((p) => `${p.name} (sisa ${p.stock})`)
        : [];
    }

    if (
      user.role === 'administrator' &&
      prevDraftCountRef.current !== null &&
      nextDraftCount > prevDraftCountRef.current
    ) {
      const diff = nextDraftCount - prevDraftCountRef.current;
      showToast(
        `Ada ${diff} permintaan transaksi draft baru menunggu approval!`,
        'error'
      );
    }

    prevDraftCountRef.current = nextDraftCount;

    setNotifications((prev) => ({
      draftTransactions:
        trxRes.status === 'fulfilled'
          ? nextDraftCount
          : prev.draftTransactions,
      lowStock: dashRes.status === 'fulfilled' ? nextLowStock : prev.lowStock,
      outOfStock:
        dashRes.status === 'fulfilled' ? nextOutOfStock : prev.outOfStock,
      lowStockThreshold:
        dashRes.status === 'fulfilled'
          ? nextThreshold
          : prev.lowStockThreshold,
      lowStockNames:
        dashRes.status === 'fulfilled' ? nextLowNames : prev.lowStockNames,
    }));
  }, [token, user]);

  useEffect(() => {
    if (!token || !user) {
      prevDraftCountRef.current = null;
      return undefined;
    }

    refreshNotifications();

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [token, user, refreshNotifications]);

  useEffect(() => {
    const handleToast = (event) => {
      setToast(event.detail);
    };

    window.addEventListener('app-toast', handleToast);

    return () => {
      window.removeEventListener('app-toast', handleToast);
    };
  }, []);

  useEffect(() => {
    const handleConfirm = (event) => {
      setConfirmState(event.detail);
    };

    window.addEventListener('app-confirm', handleConfirm);

    return () => {
      window.removeEventListener('app-confirm', handleConfirm);
    };
  }, []);

  useEffect(() => {
    if (!confirmState) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        confirmState.resolve(false);
        setConfirmState(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [confirmState]);

  const closeConfirm = (result) => {
    if (confirmState?.resolve) {
      confirmState.resolve(result);
    }
    setConfirmState(null);
  };

  useEffect(() => {
    if (!toast) return undefined;

    const timeoutId = window.setTimeout(() => {
      setToast(null);
    }, 3500);

    return () => window.clearTimeout(timeoutId);
  }, [toast]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  const navigateTo = (nextView) => {
    if (nextView === view) return;

    setViewHistory((prev) => [...prev, view]);
    setView(nextView);
    scrollToTop();
  };

  const handleQuickRestock = (product) => {
    setRestockItem({
      product_id: product.id,
      quantity: 1,
    });
    navigateTo('transactions');
  };

  const goBack = () => {
    if (viewHistory.length === 0) return;

    const previousView = viewHistory[viewHistory.length - 1];

    setViewHistory((prev) => prev.slice(0, -1));
    setView(previousView);
    scrollToTop();
  };

  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 300);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      handleUserUpdate(null);
      setBooting(false);
      return undefined;
    }

    let ignore = false;
    setBooting(!readStoredUser());
    setAuthError('');

    api
      .get('/profile')
      .then((r) => {
        if (ignore) return;
        handleUserUpdate(r.data.user);
        setBooting(false);
      })
      .catch((e) => {
        if (ignore) return;
        localStorage.removeItem('token');
        handleUserUpdate(null);
        setToken(null);
        setBooting(false);
        setAuthError(messageFromError(e));
      });

    return () => {
      ignore = true;
    };
  }, [token, handleUserUpdate]);

  const logout = async () => {
    try {
      await api.post('/logout');
    } catch {
      // abaikan error server saat logout
    } finally {
      localStorage.removeItem('token');
      handleUserUpdate(null);
      setToken(null);
      setView('dashboard');
      setViewHistory([]);
      setRestockItem(null);
      setNotifications({
        draftTransactions: 0,
        lowStock: 0,
        outOfStock: 0,
        lowStockThreshold: 5,
        lowStockNames: [],
      });
    }
  };

  const admin = user?.role === 'administrator';

  const notificationItems = useMemo(() => {
    const list = [];

    if (notifications.draftTransactions > 0) {
      list.push({
        id: 'draft-trx',
        targetView: 'transactions',
        presetStatus: 'draft',
        title: admin
          ? 'Permintaan Transaksi Draft'
          : 'Transaksi Draft Menunggu Approval',
        description: admin
          ? `${notifications.draftTransactions} transaksi draft menunggu persetujuan Complete.`
          : `${notifications.draftTransactions} draft transaksi belum diselesaikan Administrator.`,
        count: notifications.draftTransactions,
      });
    }

    if (notifications.outOfStock > 0) {
      list.push({
        id: 'out-of-stock',
        targetView: admin ? 'stock' : 'products',
        title: 'Produk Stok Habis',
        description: `${notifications.outOfStock} produk memiliki stok 0 dan perlu segera diisi ulang.`,
        count: notifications.outOfStock,
      });
    }

    if (notifications.lowStock > 0) {
      const previewNames =
        notifications.lowStockNames?.length > 0
          ? `: ${notifications.lowStockNames.slice(0, 3).join(', ')}${
              notifications.lowStockNames.length > 3 ? ', ...' : ''
            }`
          : '.';

      list.push({
        id: 'low-stock',
        targetView: admin ? 'stock' : 'products',
        title: 'Peringatan Stok Rendah',
        description: `${notifications.lowStock} produk mendekati batas minimum stok${previewNames}`,
        count: notifications.lowStock,
      });
    }

    return list;
  }, [notifications, admin]);

  const handleNotificationSelect = (item) => {
    if (item.presetStatus) {
      setTrxPresetStatus(item.presetStatus);
    }
    if (item.targetView === view) {
      scrollToTop();
    } else {
      navigateTo(item.targetView);
    }
  };

  if (!token) {
    return <LoginPage onSuccess={setToken} />;
  }

  if (booting) {
    return <div className="loading-screen">Memuat session...</div>;
  }

  if (authError) {
    return <LoginPage onSuccess={setToken} />;
  }

  const nav = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: 'dashboard',
      section: 'OVERVIEW',
    },
    {
      id: 'reports',
      label: 'Reports',
      icon: 'reports',
      section: 'OVERVIEW',
    },
    {
      id: 'products',
      label: 'Products',
      icon: 'products',
      section: 'INVENTORY',
      badge: notifications.outOfStock,
    },
    ...(admin
      ? [
          {
            id: 'categories',
            label: 'Categories',
            icon: 'categories',
            section: 'INVENTORY',
          },
          {
            id: 'suppliers',
            label: 'Suppliers',
            icon: 'suppliers',
            section: 'INVENTORY',
          },
          {
            id: 'warehouses',
            label: 'Warehouses',
            icon: 'warehouses',
            section: 'INVENTORY',
          },
          {
            id: 'stock',
            label: 'Stock Management',
            icon: 'stock',
            section: 'INVENTORY',
          },
        ]
      : []),
    {
      id: 'history',
      label: 'Stock History',
      icon: 'history',
      section: 'INVENTORY',
    },
    {
      id: 'transactions',
      label: 'Transactions',
      icon: 'transactions',
      section: 'OPERATIONS',
      badge: notifications.draftTransactions,
    },
    {
      id: 'profile',
      label: 'Account & Profile',
      icon: 'profile',
      section: 'SYSTEM',
    },
  ];

  const currentPage = nav.find((item) => item.id === view);

  let content;

  if (view === 'dashboard') {
    content = (
      <Dashboard
        user={user}
        onQuickRestock={handleQuickRestock}
        onSyncDashboardStats={handleSyncDashboardStats}
      />
    );
  } else if (view === 'reports') {
    content = <ReportPage />;
  } else if (view === 'products') {
    content = (
      <ProductPage
        canManage={admin}
        onRefreshNotifications={refreshNotifications}
      />
    );
  } else if (
    admin &&
    ['categories', 'suppliers', 'warehouses'].includes(view)
  ) {
    content = <MasterPage type={view} canManage={admin} />;
  } else if (admin && view === 'stock') {
    content = (
      <StockPage
        onRefreshNotifications={refreshNotifications}
        lowStockThreshold={notifications.lowStockThreshold}
      />
    );
  } else if (view === 'history') {
    content = <StockHistoryPage />;
  } else if (view === 'transactions') {
    content = (
      <TransactionsPage
        canManage={admin}
        currentUser={user}
        initialRestock={restockItem}
        onClearInitialRestock={() => setRestockItem(null)}
        initialStatusFilter={trxPresetStatus}
        onClearInitialStatusFilter={() => setTrxPresetStatus('')}
        onRefreshNotifications={refreshNotifications}
      />
    );
  } else {
    content = (
      <ProfilePage
        user={user}
        onLogout={logout}
        onNavigate={navigateTo}
        onUserUpdate={handleUserUpdate}
      />
    );
  }

  return (
    <>
      <AppShell
        user={user}
        view={view}
        currentLabel={currentPage?.label}
        nav={nav}
        onNavigate={navigateTo}
        canGoBack={viewHistory.length > 0}
        onBack={goBack}
        onLogout={logout}
      >
        {content}
      </AppShell>

      <NotificationCenter
        items={notificationItems}
        onSelect={handleNotificationSelect}
      />

      <ConfirmModal state={confirmState} onClose={closeConfirm} />

      {toast && (
        <div
          className={`app-toast app-toast-${toast.type || 'success'}`}
          role={toast.type === 'error' ? 'alert' : 'status'}
        >
          {toast.message}
        </div>
      )}

      {showBackToTop && (
        <button
          type="button"
          className="back-to-top"
          onClick={scrollToTop}
          aria-label="Kembali ke atas"
          title="Kembali ke atas"
        >
          <Icon name="arrowUp" size={16} />
        </button>
      )}
    </>
  );
}

export default App;