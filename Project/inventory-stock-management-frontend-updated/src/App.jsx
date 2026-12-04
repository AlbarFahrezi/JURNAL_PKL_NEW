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

const MOBILE_TABLE_STYLES = `
@media (max-width: 768px) {
  main,
  .main-content,
  .app-content,
  .content {
    padding-bottom: 76px !important;
  }

  .toolbar,
  .filter-grid {
    display: grid !important;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .toolbar > .search,
  .filter-grid > input[placeholder*="Cari"],
  .toolbar > button:last-child,
  .filter-grid > button:last-child {
    grid-column: 1 / -1;
  }

  .table-wrap,
  .table-wrapper {
    overflow-x: visible !important;
    width: 100% !important;
    max-width: 100% !important;
  }

  .table-wrap table,
  .table-wrapper table,
  .table-wrap tbody,
  .table-wrapper tbody,
  .table-wrap tr,
  .table-wrapper tr,
  .table-wrap td,
  .table-wrapper td {
    display: block !important;
    width: 100% !important;
    min-width: 0 !important;
    max-width: 100% !important;
    box-sizing: border-box !important;
  }

  .table-wrap thead,
  .table-wrapper thead {
    display: none !important;
  }

  .table-wrap tbody tr,
  .table-wrapper tbody tr {
    border: 1px solid var(--border-color, rgba(148, 163, 184, 0.25));
    border-radius: 10px;
    padding: 12px 14px;
    margin-bottom: 10px;
    background: rgba(148, 163, 184, 0.04);
  }

  .table-wrap tbody tr:last-child,
  .table-wrapper tbody tr:last-child {
    margin-bottom: 0;
  }

  .table-wrap td.col-no,
  .table-wrapper td.col-no {
    display: none !important;
  }

  .table-wrap td.col-primary,
  .table-wrapper td.col-primary {
    font-size: 14.5px;
    font-weight: 700;
    padding: 0 0 8px 0 !important;
    margin-bottom: 6px;
    border-bottom: 1px solid var(--border-color, rgba(148, 163, 184, 0.18));
    text-align: left !important;
    white-space: normal !important;
  }

  .table-wrap td[data-label],
  .table-wrapper td[data-label] {
    display: flex !important;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 5px 0 !important;
    border: none !important;
    text-align: right;
    font-size: 13px;
    white-space: normal !important;
    word-break: break-word;
  }

  .table-wrap td[data-label]::before,
  .table-wrapper td[data-label]::before {
    content: attr(data-label);
    font-size: 12px;
    font-weight: 500;
    opacity: 0.7;
    text-align: left;
    flex-shrink: 0;
  }

  .table-wrap td.actions,
  .table-wrapper td.actions {
    display: flex !important;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 8px;
    padding: 10px 0 0 0 !important;
    border-top: 1px solid var(--border-color, rgba(148, 163, 184, 0.18));
  }

  .table-wrap td.actions::before,
  .table-wrapper td.actions::before {
    display: none !important;
  }

  .table-wrap td.actions button,
  .table-wrapper td.actions button {
    padding: 6px 12px;
    font-size: 12.5px;
  }

  .table-wrap td[colspan],
  .table-wrapper td[colspan] {
    text-align: center !important;
    padding: 16px 8px !important;
  }

  .notification-fab-wrap {
    right: 12px !important;
    bottom: 14px !important;
  }

  .notification-fab-btn {
    width: 38px !important;
    height: 38px !important;
  }

  .notification-popover {
    position: fixed !important;
    left: 12px !important;
    right: 12px !important;
    bottom: 60px !important;
    width: auto !important;
    max-width: none !important;
    margin: 0 !important;
  }

  .back-to-top {
    right: 58px !important;
    bottom: 14px !important;
    width: 38px !important;
    height: 38px !important;
    padding: 0 !important;
  }
}
`;

const emptyPagination = {
  current_page: 1,
  per_page: 10,
  total: 0,
  last_page: 1,
  from: 0,
  to: 0,
};

// Cache sesi per halaman (memori + sessionStorage) agar reload & pindah menu instan
const memoryCache = {};
const CACHE_PREFIX = 'inv_page_cache_';

function getPageCache(key) {
  if (memoryCache[key] !== undefined) {
    return memoryCache[key];
  }
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    memoryCache[key] = parsed;
    return parsed;
  } catch {
    return null;
  }
}

function setPageCache(key, value) {
  memoryCache[key] = value;
  try {
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // abaikan jika kuota sessionStorage penuh
  }
}

function clearPageCache() {
  Object.keys(memoryCache).forEach((key) => {
    delete memoryCache[key];
  });
  try {
    Object.keys(sessionStorage).forEach((key) => {
      if (key.startsWith(CACHE_PREFIX)) {
        sessionStorage.removeItem(key);
      }
    });
  } catch {
    // abaikan error storage
  }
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
| Helper untuk membaca response Laravel & Storage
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

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // abaikan jika storage penuh
  }
}

function isOwnedByUser(trx, targetUser) {
  if (!trx || !targetUser) return false;
  const trxUserId = trx.user_id ?? trx.user?.id;
  if (
    trxUserId !== undefined &&
    trxUserId !== null &&
    targetUser.id !== undefined &&
    targetUser.id !== null
  ) {
    return Number(trxUserId) === Number(targetUser.id);
  }
  return Boolean(trx.user?.name && trx.user.name === targetUser.name);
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
      className="notification-fab-wrap"
      style={{
        position: 'fixed',
        right: 18,
        bottom: 68,
        zIndex: 950,
      }}
    >
      {open && (
        <div
          className="card notification-popover"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 54,
            width: 320,
            maxWidth: 'calc(100vw - 32px)',
            padding: 0,
            margin: 0,
            borderRadius: 12,
            boxShadow: '0 14px 34px rgba(15, 23, 42, 0.32)',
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
              borderBottom:
                '1px solid var(--border-color, rgba(148, 163, 184, 0.22))',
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
                    borderBottom:
                      '1px solid var(--border-color, rgba(148, 163, 184, 0.16))',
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
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        marginBottom: 2,
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        opacity: 0.78,
                        lineHeight: 1.35,
                        wordBreak: 'break-word',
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
        className="notification-fab-btn"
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
  const [period, setPeriod] = useState('7days');
  const [data, setData] = useState(() => getPageCache('dashboard_7days'));
  const [loading, setLoading] = useState(
    () => !getPageCache('dashboard_7days')
  );
  const [error, setError] = useState('');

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
        setPageCache(`dashboard_${period}`, payload);
        setData(payload);
        onSyncDashboardStats?.(payload);
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [period, onSyncDashboardStats]
  );

  useEffect(() => {
    const cached = getPageCache(`dashboard_${period}`);
    if (cached) {
      setData(cached);
    }
    const controller = new AbortController();
    load(!cached, controller.signal);

    return () => controller.abort();
  }, [load, period]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load(false);
      }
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
        subtitle="Sedang memuat ringkasan operasional inventory..."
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
            <span>{loading ? 'Menyegarkan...' : 'Refresh'}</span>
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
                <p className="muted-text">Sedang memuat grafik...</p>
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
                        <td className="col-primary">{product.name}</td>
                        <td className="mono" data-label="SKU">
                          {product.sku}
                        </td>
                        <td data-label="Sisa Stok">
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
  const initialCache = getPageCache(`master_${type}`);

  const [items, setItems] = useState(() => initialCache?.items || []);
  const [pagination, setPagination] = useState(
    () => initialCache?.pagination || emptyPagination
  );
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [loading, setLoading] = useState(() => !initialCache);
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(initialCache));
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

        const nextItems = unwrap(r) || [];
        const nextPagination = r.data.pagination || emptyPagination;

        setItems(nextItems);
        setPagination(nextPagination);
        setHasLoaded(true);

        if (
          !debouncedSearch &&
          targetPage === 1 &&
          perPage === 10 &&
          sortBy === 'created_at' &&
          sortOrder === 'desc'
        ) {
          setPageCache(`master_${type}`, {
            items: nextItems,
            pagination: nextPagination,
          });
        }
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
        setHasLoaded(true);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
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

  const colCount = cfg.fields.length + (canManage ? 2 : 1);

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

        <div
          className="table-wrap"
          style={{ opacity: loading && items.length > 0 ? 0.7 : 1 }}
        >
          <table>
            <thead>
              <tr>
                <th>No</th>
                {cfg.fields.map((f) => (
                  <th key={f.key}>{f.label}</th>
                ))}
                {canManage && <th>Aksi</th>}
              </tr>
            </thead>

            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="muted-text">
                    {loading || !hasLoaded
                      ? 'Sedang memuat data...'
                      : 'Tidak ada data.'}
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="mono col-no">
                      {((pagination.current_page || page) - 1) *
                        (pagination.per_page || perPage) +
                        idx +
                        1}
                    </td>
                    {cfg.fields.map((f, fIdx) =>
                      fIdx === 0 ? (
                        <td key={f.key} className="col-primary">
                          {item[f.key] || '-'}
                        </td>
                      ) : (
                        <td key={f.key} data-label={f.label}>
                          {item[f.key] || '-'}
                        </td>
                      )
                    )}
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
  const initialCache = getPageCache('products');

  const [products, setProducts] = useState(() => initialCache?.items || []);
  const [categories, setCategories] = useState(
    () => getPageCache('opt_categories') || []
  );
  const [suppliers, setSuppliers] = useState(
    () => getPageCache('opt_suppliers') || []
  );
  const [warehouses, setWarehouses] = useState(
    () => getPageCache('opt_warehouses') || []
  );
  const [pagination, setPagination] = useState(
    () => initialCache?.pagination || emptyPagination
  );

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
  const [loading, setLoading] = useState(() => !initialCache);
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(initialCache));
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

  const loadCategoriesOnly = useCallback(async () => {
    if (getPageCache('opt_categories')?.length) return;
    try {
      const c = await api.get('/categories', {
        params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
      });
      const list = unwrap(c) || [];
      setCategories(list);
      setPageCache('opt_categories', list);
    } catch {
      // abaikan error opsi filter sekunder
    }
  }, []);

  const ensureFormOptions = useCallback(async () => {
    try {
      if (!getPageCache('opt_categories')?.length) {
        const c = await api.get('/categories', {
          params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
        });
        const list = unwrap(c) || [];
        setCategories(list);
        setPageCache('opt_categories', list);
      }

      if (canManage) {
        if (!getPageCache('opt_suppliers')?.length) {
          const s = await api.get('/suppliers', {
            params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
          });
          const list = unwrap(s) || [];
          setSuppliers(list);
          setPageCache('opt_suppliers', list);
        }

        if (!getPageCache('opt_warehouses')?.length) {
          const w = await api.get('/warehouses', {
            params: { per_page: 100, sort_by: 'name', sort_order: 'asc' },
          });
          const list = unwrap(w) || [];
          setWarehouses(list);
          setPageCache('opt_warehouses', list);
        }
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

        const nextProducts = unwrap(r) || [];
        const nextPagination = r.data.pagination || emptyPagination;

        setProducts(nextProducts);
        setPagination(nextPagination);
        setHasLoaded(true);

        if (
          !debouncedSearch &&
          !filters.category_id &&
          !filters.date_from &&
          !filters.date_to &&
          targetPage === 1 &&
          filters.per_page === 10 &&
          filters.sort_by === 'created_at' &&
          filters.sort_order === 'desc'
        ) {
          setPageCache('products', {
            items: nextProducts,
            pagination: nextPagination,
          });
        }

        loadCategoriesOnly();
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
        setHasLoaded(true);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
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
      loadCategoriesOnly,
    ]
  );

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
      ensureFormOptions();
      const r = await api.get(`/products/${p.id}`);
      setForm(unwrap(r));
      setModal('edit');
    } catch (e) {
      setError(messageFromError(e));
    }
  };

  const colCount = canManage ? 8 : 7;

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
                ensureFormOptions();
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

        <div
          className="table-wrap"
          style={{ opacity: loading && products.length > 0 ? 0.7 : 1 }}
        >
          <table>
            <thead>
              <tr>
                <th>No</th>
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
                  <td colSpan={colCount} className="muted-text">
                    {loading || !hasLoaded
                      ? 'Sedang memuat data...'
                      : 'Tidak ada data product.'}
                  </td>
                </tr>
              ) : (
                products.map((p, idx) => (
                  <tr key={p.id}>
                    <td className="mono col-no">
                      {((pagination.current_page || page) - 1) *
                        (pagination.per_page || filters.per_page) +
                        idx +
                        1}
                    </td>
                    <td className="col-primary">{p.name}</td>
                    <td className="mono" data-label="SKU">
                      {p.sku}
                    </td>
                    <td data-label="Kategori">{p.category?.name || '-'}</td>
                    <td className="num" data-label="Harga">
                      {formatRupiah(p.price)}
                    </td>
                    <td data-label="Stok">
                      <span className={p.stock <= 5 ? 'stock-low' : 'num'}>
                        {p.stock}
                      </span>
                    </td>
                    <td data-label="Warehouse">{p.warehouse?.name || '-'}</td>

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
  const [products, setProducts] = useState(
    () => getPageCache('opt_products_stock') || []
  );
  const [mode, setMode] = useState('IN');
  const [form, setForm] = useState({
    product_id: '',
    quantity: 1,
    stock: 0,
    note: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(
    () => !getPageCache('opt_products_stock')
  );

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
      const list = unwrap(response) || [];
      setProducts(list);
      setPageCache('opt_products_stock', list);
    } catch (e) {
      if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
      setError(messageFromError(e));
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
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
                      <td className="col-primary">{p.name}</td>
                      <td className="mono" data-label="SKU">
                        {p.sku || '-'}
                      </td>
                      <td data-label="Sisa Stok">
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
  const initialCache = getPageCache('history');

  const [items, setItems] = useState(() => initialCache?.items || []);
  const [pagination, setPagination] = useState(
    () => initialCache?.pagination || emptyPagination
  );
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(() => !initialCache);
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(initialCache));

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

        const nextItems = unwrap(r) || [];
        const nextPagination = r.data.pagination || emptyPagination;

        setItems(nextItems);
        setPagination(nextPagination);
        setHasLoaded(true);

        if (!debouncedSearch && !type && p === 1 && perPage === 10) {
          setPageCache('history', {
            items: nextItems,
            pagination: nextPagination,
          });
        }
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
        showToast(messageFromError(e), 'error');
        setHasLoaded(true);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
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

        <div
          className="table-wrap"
          style={{ opacity: loading && items.length > 0 ? 0.7 : 1 }}
        >
          <table>
            <thead>
              <tr>
                <th>No</th>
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
                  <td colSpan="7" className="muted-text">
                    {loading || !hasLoaded
                      ? 'Sedang memuat data...'
                      : 'Tidak ada data.'}
                  </td>
                </tr>
              ) : (
                items.map((i, idx) => (
                  <tr key={i.id}>
                    <td className="mono col-no">
                      {((pagination.current_page || page) - 1) *
                        (pagination.per_page || perPage) +
                        idx +
                        1}
                    </td>
                    <td className="col-primary">{i.product?.name || '-'}</td>
                    <td data-label="Tipe">
                      <span className={`badge ${i.type.toLowerCase()}`}>
                        {i.type}
                      </span>
                    </td>
                    <td className="num" data-label="Qty">
                      {i.quantity}
                    </td>
                    <td className="mono" data-label="Perubahan Stok">
                      {i.stock_before} → {i.stock_after}
                    </td>
                    <td data-label="Catatan">{i.note || '-'}</td>
                    <td data-label="Tanggal">{formatDate(i.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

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
  initialOwnerFilter,
  onClearInitialOwnerFilter,
  onRefreshNotifications,
}) {
  const initialCache = !initialStatusFilter
    ? getPageCache('transactions')
    : null;

  const [items, setItems] = useState(() => initialCache?.items || []);
  const [pagination, setPagination] = useState(
    () => initialCache?.pagination || emptyPagination
  );
  const [products, setProducts] = useState(
    () => getPageCache('opt_products_trx') || []
  );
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
  const [loading, setLoading] = useState(() => !initialCache);
  const [hasLoaded, setHasLoaded] = useState(() => Boolean(initialCache));

  useEffect(() => {
    if (!initialStatusFilter) return;

    setFilters((prev) => ({ ...prev, status: initialStatusFilter }));
    setPage(1);
    onClearInitialStatusFilter?.();
  }, [initialStatusFilter, onClearInitialStatusFilter]);

  useEffect(() => {
    if (!initialOwnerFilter) return;

    setOwnerFilter(initialOwnerFilter);
    onClearInitialOwnerFilter?.();
  }, [initialOwnerFilter, onClearInitialOwnerFilter]);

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

  const ensureProductsLoaded = useCallback(async () => {
    if (getPageCache('opt_products_trx')?.length) return;
    try {
      const r = await api.get('/products', {
        params: { per_page: 100 },
      });
      const list = unwrap(r) || [];
      setProducts(list);
      setPageCache('opt_products_trx', list);
    } catch {
      // abaikan error sekunder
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

        const nextItems = unwrap(r) || [];
        const nextPagination = r.data.pagination || emptyPagination;

        setItems(nextItems);
        setPagination(nextPagination);
        setHasLoaded(true);

        if (
          !debouncedSearch &&
          !filters.status &&
          !filters.type &&
          p === 1 &&
          filters.per_page === 10
        ) {
          setPageCache('transactions', {
            items: nextItems,
            pagination: nextPagination,
          });
        }

        ensureProductsLoaded();
      } catch (e) {
        if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
        setError(messageFromError(e));
        setHasLoaded(true);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      debouncedSearch,
      filters.status,
      filters.type,
      filters.per_page,
      page,
      ensureProductsLoaded,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(page, controller.signal);

    return () => controller.abort();
  }, [load, page]);

  useEffect(() => {
    const handleRefreshVisible = () => {
      if (document.visibilityState === 'visible') {
        load(page);
      }
    };

    document.addEventListener('visibilitychange', handleRefreshVisible);
    window.addEventListener('focus', handleRefreshVisible);

    return () => {
      document.removeEventListener('visibilitychange', handleRefreshVisible);
      window.removeEventListener('focus', handleRefreshVisible);
    };
  }, [load, page]);

  useEffect(() => {
    if (!initialRestock?.product_id) return;

    ensureProductsLoaded();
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
  }, [initialRestock, onClearInitialRestock, ensureProductsLoaded]);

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

  const remove = async (trx) => {
    const confirmed = await confirmDialog({
      title: 'Hapus Draft Transaksi',
      message: 'Apakah Anda yakin ingin menghapus draft transaksi ini?',
      confirmText: 'Hapus',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      await api.delete(`/transactions/${trx.id}`);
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
    return items.filter((t) => isOwnedByUser(t, currentUser));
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
            ? 'Alur draft, approval penyelesaian (Complete), penolakan (Tolak), dan validasi stok.'
            : 'Input transaksi barang masuk/keluar (Draft) dan cetak bukti serah terima barang.'
        }
        action={
          <button
            className="primary"
            onClick={() => {
              ensureProductsLoaded();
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

        <div
          className="table-wrap"
          style={{ opacity: loading && visibleItems.length > 0 ? 0.7 : 1 }}
        >
          <table>
            <thead>
              <tr>
                <th>No</th>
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
                  <td colSpan="8" className="muted-text">
                    {loading || !hasLoaded
                      ? 'Sedang memuat data...'
                      : 'Tidak ada transaksi.'}
                  </td>
                </tr>
              ) : (
                visibleItems.map((t, idx) => {
                  const isMine = isOwnedByUser(t, currentUser);
                  const isOtherUserDraft = canManage && !isMine;

                  return (
                    <tr key={t.id}>
                      <td className="mono col-no">
                        {((pagination.current_page || page) - 1) *
                          (pagination.per_page || filters.per_page) +
                          idx +
                          1}
                      </td>
                      <td className="mono col-primary">
                        {t.transaction_code}
                      </td>
                      <td data-label="Petugas">{t.user?.name || '-'}</td>
                      <td data-label="Tipe">
                        <span className={`badge ${t.type.toLowerCase()}`}>
                          {t.type}
                        </span>
                      </td>
                      <td data-label="Status">
                        <span className={`badge ${t.status}`}>{t.status}</span>
                      </td>
                      <td className="num" data-label="Total">
                        {formatRupiah(t.total)}
                      </td>
                      <td data-label="Tanggal">{formatDate(t.created_at)}</td>

                      <td className="actions">
                        <button onClick={() => openDetail(t.id)}>
                          Detail
                        </button>

                        {t.status === 'draft' && (
                          <>
                            {isMine && (
                              <button
                                onClick={() => {
                                  ensureProductsLoaded();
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
                            )}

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
                              className={
                                isOtherUserDraft ? 'danger-text' : ''
                              }
                              onClick={() =>
                                action(t.id, 'cancel', {
                                  title: isOtherUserDraft
                                    ? 'Tolak Pengajuan Transaksi'
                                    : 'Batalkan Transaksi',
                                  message: isOtherUserDraft
                                    ? `Tolak pengajuan "${t.transaction_code}"? Status akan berubah menjadi Cancelled dan Operator akan menerima notifikasi penolakan.`
                                    : 'Apakah Anda yakin ingin membatalkan transaksi draft ini?',
                                  confirmText: isOtherUserDraft
                                    ? 'Ya, Tolak'
                                    : 'Batalkan',
                                  variant: 'danger',
                                })
                              }
                            >
                              {isOtherUserDraft ? 'Tolak' : 'Cancel'}
                            </button>

                            {isMine && (
                              <button
                                className="danger-text"
                                onClick={() => remove(t)}
                              >
                                Hapus
                              </button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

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
              {!canManage && detail.status === 'cancelled' && (
                <span className="stock-low">
                  {' '}
                  (Pengajuan ditolak / dibatalkan)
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
                    <td className="col-primary">
                      {d.product?.name || `Product #${d.product_id}`}
                    </td>
                    <td className="num" data-label="Qty">
                      {d.quantity}
                    </td>
                    <td className="num" data-label="Harga">
                      {formatRupiah(d.price)}
                    </td>
                    <td className="num" data-label="Subtotal">
                      {formatRupiah(d.subtotal)}
                    </td>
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
            {loading ? 'Sedang memuat...' : 'Tampilkan Laporan'}
          </button>
        </div>
      </section>

      {loading ? (
        <section className="card">
          <p className="muted-text">Sedang memuat preview laporan...</p>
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
                      <th>No</th>
                      <th>Kode</th>
                      <th>User</th>
                      <th>Tipe</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Tanggal</th>
                    </tr>
                  </thead>

                  <tbody>
                    {transactions.map((transaction, idx) => (
                      <tr key={transaction.id}>
                        <td className="mono col-no">{idx + 1}</td>
                        <td className="mono col-primary">
                          {transaction.transaction_code}
                        </td>
                        <td data-label="User">
                          {transaction.user?.name || '-'}
                        </td>
                        <td data-label="Tipe">
                          <span
                            className={`badge ${transaction.type?.toLowerCase()}`}
                          >
                            {transaction.type}
                          </span>
                        </td>
                        <td data-label="Status">
                          <span className={`badge ${transaction.status}`}>
                            {transaction.status}
                          </span>
                        </td>
                        <td className="num" data-label="Total">
                          {formatRupiah(transaction.total)}
                        </td>
                        <td data-label="Tanggal">
                          {formatDate(transaction.created_at)}
                        </td>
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
                              <td className="mono col-primary">
                                {transaction.transaction_code}
                              </td>
                              <td data-label="Product">
                                {detail.product?.name ||
                                  `Product #${detail.product_id}`}
                              </td>
                              <td className="mono" data-label="SKU">
                                {detail.product?.sku || '-'}
                              </td>
                              <td className="num" data-label="Qty">
                                {detail.quantity}
                              </td>
                              <td className="num" data-label="Harga">
                                {formatRupiah(detail.price)}
                              </td>
                              <td className="num" data-label="Subtotal">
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
| USERS & RESET PASSWORD PAGE (ADMINISTRATOR ONLY + FACE DETECTION CAMERA)
|--------------------------------------------------------------------------
*/

function CreateUserModal({ onClose, onCreated }) {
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

function ForceResetCameraModal({ target, onClose, onSuccess }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const faceDetectorRef = useRef(null);
  const analyzeCanvasRef = useRef(null);

  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [faceStatus, setFaceStatus] = useState({
    detected: false,
    message: 'Memindai wajah di kamera...',
  });
  const [photoBlob, setPhotoBlob] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Deteksi wajah hybrid: Browser Native FaceDetector + Validasi Biometrik Oval & Kontur Canvas
  const evaluateFaceInFrame = useCallback(async (video) => {
    if (
      !video ||
      video.readyState < 2 ||
      !video.videoWidth ||
      !video.videoHeight
    ) {
      return {
        detected: false,
        message: 'Menunggu stream video kamera...',
      };
    }

    // 1. Gunakan FaceDetector bawaan browser (Chromium/Edge) jika tersedia
    if ('FaceDetector' in window) {
      try {
        if (!faceDetectorRef.current) {
          faceDetectorRef.current = new window.FaceDetector({
            fastMode: true,
            maxDetectedFaces: 2,
          });
        }
        const faces = await faceDetectorRef.current.detect(video);
        const minFaceWidth = video.videoWidth * 0.16;
        const minFaceHeight = video.videoHeight * 0.16;

        const validFaces = (faces || []).filter(
          (f) =>
            f?.boundingBox &&
            f.boundingBox.width >= minFaceWidth &&
            f.boundingBox.height >= minFaceHeight
        );

        if (validFaces.length > 0) {
          return {
            detected: true,
            message: 'Wajah terdeteksi • Siap ambil foto',
          };
        }

        return {
          detected: false,
          message:
            'Wajah tidak terdeteksi! Arahkan wajah Anda ke kamera (bukan tembok/objek kosong).',
        };
      } catch {
        // Jika FaceDetector gagal di platform tertentu, lanjut ke analisis canvas di bawah
        faceDetectorRef.current = null;
      }
    }

    // 2. Fallback universal untuk semua browser: Analisis zona oval wajah (YCbCr skin-tone + kontras fitur wajah)
    if (!analyzeCanvasRef.current) {
      analyzeCanvasRef.current = document.createElement('canvas');
      analyzeCanvasRef.current.width = 160;
      analyzeCanvasRef.current.height = 120;
    }

    const canvas = analyzeCanvasRef.current;
    const width = canvas.width;
    const height = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return { detected: false, message: 'Gagal memproses frame kamera.' };
    }

    ctx.drawImage(video, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.48;
    const rx = width * 0.22;
    const ry = height * 0.36;

    let centerPixels = 0;
    let centerSkinPixels = 0;
    let centerLumaSum = 0;
    let centerLumaSqSum = 0;
    let centerEdgeSum = 0;

    let outerPixels = 0;
    let outerSkinPixels = 0;

    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = (y * width + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

        const isSkin =
          r > 55 &&
          g > 35 &&
          b > 18 &&
          r > g &&
          r > b &&
          r - Math.min(g, b) > 12 &&
          cb >= 74 &&
          cb <= 132 &&
          cr >= 130 &&
          cr <= 178;

        const normDist =
          ((x - cx) * (x - cx)) / (rx * rx) +
          ((y - cy) * (y - cy)) / (ry * ry);

        if (normDist <= 1) {
          centerPixels += 1;
          if (isSkin) centerSkinPixels += 1;
          centerLumaSum += luma;
          centerLumaSqSum += luma * luma;

          // Gradien kontras fitur wajah (mata, alis, hidung, mulut)
          const rightIdx = idx + 4;
          const downIdx = idx + width * 4;
          const rightLuma =
            0.299 * data[rightIdx] +
            0.587 * data[rightIdx + 1] +
            0.114 * data[rightIdx + 2];
          const downLuma =
            0.299 * data[downIdx] +
            0.587 * data[downIdx + 1] +
            0.114 * data[downIdx + 2];

          centerEdgeSum +=
            Math.abs(luma - rightLuma) + Math.abs(luma - downLuma);
        } else {
          outerPixels += 1;
          if (isSkin) outerSkinPixels += 1;
        }
      }
    }

    if (centerPixels === 0) {
      return { detected: false, message: 'Memindai area wajah...' };
    }

    const meanLuma = centerLumaSum / centerPixels;
    if (meanLuma < 36) {
      return {
        detected: false,
        message: 'Kamera terlalu gelap. Pastikan wajah mendapat cahaya cukup.',
      };
    }

    if (meanLuma > 242) {
      return {
        detected: false,
        message: 'Terlalu silau / bidang putih polos terdeteksi.',
      };
    }

    const skinRatio = centerSkinPixels / centerPixels;
    const outerSkinRatio = outerPixels > 0 ? outerSkinPixels / outerPixels : 0;
    const variance = Math.max(
      0,
      centerLumaSqSum / centerPixels - meanLuma * meanLuma
    );
    const stdDev = Math.sqrt(variance);
    const avgEdge = centerEdgeSum / centerPixels;

    if (skinRatio < 0.15) {
      return {
        detected: false,
        message:
          'Wajah tidak terdeteksi! Posisikan wajah Anda di dalam bingkai oval.',
      };
    }

    if (stdDev < 13.5 || avgEdge < 4.2) {
      return {
        detected: false,
        message:
          'Bidang terlalu datar (terdeteksi seperti tembok/permukaan polos).',
      };
    }

    if (skinRatio > 0.78 && outerSkinRatio > 0.74 && stdDev < 24) {
      return {
        detected: false,
        message:
          'Latar belakang terlalu seragam. Arahkan kamera langsung ke wajah Anda.',
      };
    }

    return {
      detected: true,
      message: 'Wajah terdeteksi • Siap ambil foto',
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
    setFaceStatus({
      detected: false,
      message: 'Memindai wajah di kamera...',
    });
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError('');

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Browser atau koneksi saat ini tidak mendukung akses kamera. Pastikan membuka aplikasi lewat localhost atau HTTPS.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraReady(true);
    } catch (err) {
      if (err?.name === 'NotAllowedError') {
        setCameraError(
          'Izin kamera ditolak browser. Izinkan akses kamera di bilah alamat browser agar reset password dapat diverifikasi.'
        );
      } else if (err?.name === 'NotFoundError') {
        setCameraError(
          'Perangkat kamera/webcam tidak ditemukan. Sambungkan kamera terlebih dahulu.'
        );
      } else {
        setCameraError(
          'Gagal membuka kamera: ' + (err?.message || 'Perangkat sibuk.')
        );
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // Loop deteksi wajah otomatis selama preview kamera aktif
  useEffect(() => {
    if (!cameraReady || photoPreview) return undefined;

    let cancelled = false;

    const runDetection = async () => {
      if (cancelled || !videoRef.current) return;
      const result = await evaluateFaceInFrame(videoRef.current);
      if (!cancelled) {
        setFaceStatus(result);
      }
    };

    runDetection();
    const intervalId = window.setInterval(runDetection, 450);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [cameraReady, photoPreview, evaluateFaceInFrame]);

  useEffect(() => {
    return () => {
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  const handleCapture = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    // Verifikasi ulang tepat pada saat tombol ditekan agar tidak bisa diakali
    const finalCheck = await evaluateFaceInFrame(video);
    setFaceStatus(finalCheck);

    if (!finalCheck.detected) {
      setSubmitError(
        finalCheck.message ||
          'Wajah tidak terdeteksi! Arahkan wajah ke dalam bingkai kamera sebelum mengambil foto.'
      );
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror horizontal agar tampilan natural seperti cermin selfie
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (photoPreview) {
          URL.revokeObjectURL(photoPreview);
        }
        setPhotoBlob(blob);
        setPhotoPreview(URL.createObjectURL(blob));
        setSubmitError('');
        stopCamera();
      },
      'image/jpeg',
      0.85
    );
  };

  const handleRetake = () => {
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    setPhotoBlob(null);
    setPhotoPreview('');
    setSubmitError('');
    startCamera();
  };

  const trimmedReason = reason.trim();
  const isReasonValid = trimmedReason.length >= 5;
  const canSubmit = Boolean(photoBlob) && isReasonValid && !submitting;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!photoBlob) {
      setSubmitError('Ambil foto verifikasi wajah terlebih dahulu.');
      return;
    }

    if (!isReasonValid) {
      setSubmitError('Alasan reset wajib diisi minimal 5 karakter.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const formData = new FormData();
      formData.append(
        'verification_photo',
        new File([photoBlob], `verify-reset-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        })
      );
      formData.append('reason', trimmedReason);

      const r = await api.post(
        `/users/${target.id}/reset-password`,
        formData,
        {
          headers: { 'Content-Type': undefined },
        }
      );

      stopCamera();
      onSuccess(r.data);
    } catch (err) {
      setSubmitError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const hasRequest = Boolean(target.reset_requested_at);

  return (
    <Modal
      title={
        hasRequest
          ? `Verifikasi Kamera — Setujui Reset (${target.name})`
          : `Verifikasi Kamera — Force Reset (${target.name})`
      }
      onClose={() => {
        stopCamera();
        onClose();
      }}
    >
      <p style={{ fontSize: 13, marginBottom: 10, opacity: 0.85 }}>
        Posisikan wajah Anda di dalam bingkai kamera hingga terdeteksi{' '}
        <strong>dan</strong> isi alasan reset untuk akun{' '}
        <strong>{target.name}</strong> ({target.email}).
      </p>

      {cameraError && <Alert>{cameraError}</Alert>}

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxHeight: 240,
          aspectRatio: '16 / 10',
          borderRadius: 10,
          overflow: 'hidden',
          background: '#0f172a',
          border: photoPreview
            ? '2px solid #16a34a'
            : faceStatus.detected
              ? '2px solid #16a34a'
              : '2px solid #dc2626',
          marginBottom: 8,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {photoPreview ? (
          <img
            src={photoPreview}
            alt="Hasil Verifikasi Kamera"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scaleX(-1)',
              }}
            />

            {/* Bingkai Panduan Oval Wajah */}
            {cameraReady && (
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  width: '42%',
                  height: '76%',
                  borderRadius: '50%',
                  border: `2.5px dashed ${
                    faceStatus.detected
                      ? 'rgba(34, 197, 94, 0.95)'
                      : 'rgba(248, 113, 113, 0.9)'
                  }`,
                  boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.35)',
                  pointerEvents: 'none',
                  transition: 'border-color 0.2s ease',
                }}
              />
            )}
          </>
        )}

        <span
          style={{
            position: 'absolute',
            top: 10,
            left: 10,
            background:
              photoPreview || faceStatus.detected
                ? 'rgba(22, 163, 74, 0.92)'
                : 'rgba(220, 38, 38, 0.92)',
            color: '#fff',
            fontSize: 11,
            fontWeight: 700,
            padding: '3px 9px',
            borderRadius: 999,
          }}
        >
          {photoPreview
            ? '1. Foto Wajah Terkunci'
            : faceStatus.detected
              ? '1. Wajah Terdeteksi'
              : '1. Wajah Belum Terdeteksi'}
        </span>
      </div>

      {!photoPreview && cameraReady && (
        <p
          style={{
            fontSize: 12,
            textAlign: 'center',
            marginBottom: 10,
            fontWeight: 600,
            color: faceStatus.detected ? '#16a34a' : '#ef4444',
          }}
        >
          {faceStatus.message}
        </p>
      )}

      <div
        style={{
          display: 'flex',
          gap: 8,
          justifyContent: 'center',
          marginBottom: 12,
        }}
      >
        {!photoPreview ? (
          <button
            type="button"
            className="primary"
            disabled={!cameraReady || !faceStatus.detected}
            onClick={handleCapture}
            style={{
              opacity: cameraReady && faceStatus.detected ? 1 : 0.45,
              cursor:
                cameraReady && faceStatus.detected ? 'pointer' : 'not-allowed',
            }}
            title={
              faceStatus.detected
                ? 'Ambil foto verifikasi wajah'
                : 'Arahkan wajah ke kamera terlebih dahulu'
            }
          >
            Ambil Foto Verifikasi
          </button>
        ) : (
          <button type="button" onClick={handleRetake} disabled={submitting}>
            Ambil Ulang Foto
          </button>
        )}

        {cameraError && (
          <button type="button" onClick={startCamera}>
            Coba Nyalakan Kamera Lagi
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit}>
        <Field
          label="2. Alasan / Keterangan Reset"
          value={reason}
          onChange={setReason}
          required
        />

        <p
          className="hint"
          style={{
            marginTop: -6,
            marginBottom: 10,
            color: isReasonValid && photoBlob ? '#16a34a' : undefined,
          }}
        >
          {!photoBlob
            ? 'Ambil foto wajah terlebih dahulu, lalu isi alasan minimal 5 karakter.'
            : !isReasonValid
              ? `Wajib diisi minimal 5 karakter (${trimmedReason.length}/5) sebelum tombol aktif.`
              : 'Foto wajah dan alasan lengkap. Siap diproses.'}
        </p>

        {submitError && <Alert>{submitError}</Alert>}

        <div className="form-actions">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={submitting}
          >
            Batal
          </button>

          <button
            type="submit"
            className="danger-btn"
            disabled={!canSubmit}
            style={{
              opacity: canSubmit ? 1 : 0.45,
              cursor: canSubmit ? 'pointer' : 'not-allowed',
            }}
          >
            {submitting
              ? 'Memproses Reset...'
              : 'Konfirmasi & Reset Password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function UsersPage({ currentUser, onRefreshNotifications }) {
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
  const [trxPresetOwner, setTrxPresetOwner] = useState('');

  const [notifications, setNotifications] = useState({
    draftTransactions: 0,
    rejectedTransactions: [],
    passwordResetUsers: [],
    lowStock: 0,
    outOfStock: 0,
    lowStockThreshold: 5,
    lowStockNames: [],
  });

  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const prevDraftCountRef = useRef(null);
  const prevRejectedIdsRef = useRef(null);
  const prevResetUserIdsRef = useRef(null);
  const hasWarnedTempPassRef = useRef(false);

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

    const isAdmin = user.role === 'administrator';
    const shouldFetchDashboard = viewRef.current !== 'dashboard';

    const requests = [
      api.get('/transactions', {
        params: { status: 'draft', per_page: 1 },
      }),
      shouldFetchDashboard
        ? api.get('/dashboard', {
            params: { period: '7days' },
          })
        : Promise.resolve(null),
    ];

    if (isAdmin) {
      requests.push(
        api.get('/users', {
          params: { only_requests: 1 },
        })
      );
    } else {
      requests.push(
        api.get('/transactions', {
          params: { status: 'cancelled', per_page: 50 },
        })
      );
    }

    const [trxRes, dashRes, thirdRes] = await Promise.allSettled(requests);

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
    const hasDashData =
      shouldFetchDashboard &&
      dashRes.status === 'fulfilled' &&
      dashRes.value !== null;

    if (hasDashData) {
      const dash = unwrap(dashRes.value);
      nextLowStock = Number(dash?.low_stock_count || 0);
      nextOutOfStock = Number(dash?.out_of_stock_count || 0);
      nextThreshold = Number(dash?.low_stock_threshold ?? 5);
      nextLowNames = Array.isArray(dash?.low_stock_products)
        ? dash.low_stock_products.map((p) => `${p.name} (sisa ${p.stock})`)
        : [];
    }

    if (
      isAdmin &&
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

    let nextResetUsers = [];
    let nextRejectedList = [];

    if (isAdmin) {
      nextResetUsers =
        thirdRes?.status === 'fulfilled' ? unwrap(thirdRes.value) || [] : [];

      const currentResetIds = nextResetUsers.map((u) => String(u.id));
      if (
        prevResetUserIdsRef.current !== null &&
        currentResetIds.some((id) => !prevResetUserIdsRef.current.includes(id))
      ) {
        showToast(
          'Ada permintaan reset password baru dari Operator!',
          'error'
        );
      }
      prevResetUserIdsRef.current = currentResetIds;
    } else {
      const seenIds = readJsonStorage(
        `seen_rejected_trx_${user.id}`,
        []
      ).map(String);

      nextRejectedList =
        thirdRes?.status === 'fulfilled'
          ? (unwrap(thirdRes.value) || [])
              .filter(
                (t) =>
                  isOwnedByUser(t, user) && !seenIds.includes(String(t.id))
              )
              .map((t) => ({
                id: String(t.id),
                code: t.transaction_code || `#${t.id}`,
              }))
          : [];

      const currentIds = nextRejectedList.map((item) => item.id);

      if (prevRejectedIdsRef.current === null) {
        if (nextRejectedList.length > 0) {
          showToast(
            `Ada ${nextRejectedList.length} pengajuan transaksi Anda yang ditolak Administrator!`,
            'error'
          );
        }
      } else {
        const newlyAdded = nextRejectedList.filter(
          (item) => !prevRejectedIdsRef.current.includes(item.id)
        );
        if (newlyAdded.length > 0) {
          showToast(
            `Pengajuan transaksi ${newlyAdded.map((x) => x.code).join(', ')} ditolak oleh Administrator!`,
            'error'
          );
        }
      }

      prevRejectedIdsRef.current = currentIds;
    }

    setNotifications((prev) => ({
      draftTransactions:
        trxRes.status === 'fulfilled'
          ? nextDraftCount
          : prev.draftTransactions,
      rejectedTransactions: !isAdmin
        ? nextRejectedList
        : prev.rejectedTransactions,
      passwordResetUsers: isAdmin
        ? thirdRes?.status === 'fulfilled'
          ? nextResetUsers
          : prev.passwordResetUsers
        : [],
      lowStock: hasDashData ? nextLowStock : prev.lowStock,
      outOfStock: hasDashData ? nextOutOfStock : prev.outOfStock,
      lowStockThreshold: hasDashData ? nextThreshold : prev.lowStockThreshold,
      lowStockNames: hasDashData ? nextLowNames : prev.lowStockNames,
    }));
  }, [token, user]);

  useEffect(() => {
    if (!token || !user) {
      prevDraftCountRef.current = null;
      prevRejectedIdsRef.current = null;
      prevResetUserIdsRef.current = null;
      return undefined;
    }

    const initialTimer = window.setTimeout(() => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
      }
    }, 2000);

    const handleImmediateRefresh = () => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
      }
    };

    document.addEventListener('visibilitychange', handleImmediateRefresh);
    window.addEventListener('focus', handleImmediateRefresh);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshNotifications();
      }
    }, 30000);

    return () => {
      window.clearTimeout(initialTimer);
      document.removeEventListener('visibilitychange', handleImmediateRefresh);
      window.removeEventListener('focus', handleImmediateRefresh);
      clearInterval(interval);
    };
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
      hasWarnedTempPassRef.current = false;
      setBooting(false);
      return undefined;
    }

    let ignore = false;
    const cachedUser = readStoredUser();
    setBooting(!cachedUser);
    setAuthError('');

    const enforceTempPasswordRedirect = (targetUser) => {
      if (!targetUser?.must_change_password) {
        hasWarnedTempPassRef.current = false;
        return;
      }

      setView('profile');
      if (!hasWarnedTempPassRef.current) {
        hasWarnedTempPassRef.current = true;
        showToast(
          'Anda masuk dengan password sementara. Segera buat password baru di halaman Account & Profile.',
          'error'
        );
      }
    };

    if (cachedUser) {
      enforceTempPasswordRedirect(cachedUser);
    }

    const syncProfile = () => {
      api
        .get('/profile')
        .then((r) => {
          if (ignore) return;
          const nextUser = r.data.user;
          handleUserUpdate(nextUser);
          setBooting(false);
          enforceTempPasswordRedirect(nextUser);
        })
        .catch((e) => {
          if (ignore) return;
          localStorage.removeItem('token');
          clearPageCache();
          handleUserUpdate(null);
          setToken(null);
          setBooting(false);
          setAuthError(messageFromError(e));
        });
    };

    const timer = cachedUser ? window.setTimeout(syncProfile, 1500) : null;
    if (!cachedUser) {
      syncProfile();
    }

    return () => {
      ignore = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [token, handleUserUpdate]);

  const logout = async () => {
    try {
      await api.post('/logout');
    } catch {
      // abaikan error server saat logout
    } finally {
      localStorage.removeItem('token');
      clearPageCache();
      handleUserUpdate(null);
      hasWarnedTempPassRef.current = false;
      setToken(null);
      setView('dashboard');
      setViewHistory([]);
      setRestockItem(null);
      prevDraftCountRef.current = null;
      prevRejectedIdsRef.current = null;
      prevResetUserIdsRef.current = null;
      setNotifications({
        draftTransactions: 0,
        rejectedTransactions: [],
        passwordResetUsers: [],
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

    if (user?.must_change_password) {
      list.push({
        id: 'must-change-password',
        targetView: 'profile',
        title: 'Segera Ganti Password Sementara',
        description:
          'Akun Anda masih menggunakan password sementara dari Administrator. Klik untuk membuat password baru.',
        count: 1,
      });
    }

    if (admin && notifications.passwordResetUsers?.length > 0) {
      const names = notifications.passwordResetUsers
        .slice(0, 3)
        .map((u) => u.name)
        .join(', ');

      list.push({
        id: 'password-reset-requests',
        targetView: 'users',
        title: 'Permintaan Reset Password',
        description: `${notifications.passwordResetUsers.length} akun meminta reset password (${names}).`,
        count: notifications.passwordResetUsers.length,
      });
    }

    if (!admin && notifications.rejectedTransactions?.length > 0) {
      const codes = notifications.rejectedTransactions
        .slice(0, 3)
        .map((x) => x.code)
        .join(', ');

      list.push({
        id: 'rejected-trx',
        targetView: 'transactions',
        presetStatus: 'cancelled',
        presetOwner: 'mine',
        acknowledgeRejected: true,
        title: 'Pengajuan Transaksi Ditolak',
        description: `${notifications.rejectedTransactions.length} pengajuan transaksi Anda ditolak Administrator (${codes}).`,
        count: notifications.rejectedTransactions.length,
      });
    }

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
  }, [notifications, admin, user?.must_change_password]);

  const handleNotificationSelect = (item) => {
    if (item.acknowledgeRejected && user?.id) {
      const seenKey = `seen_rejected_trx_${user.id}`;
      const existingSeen = readJsonStorage(seenKey, []).map(String);
      const currentIds = (notifications.rejectedTransactions || []).map((x) =>
        String(x.id)
      );

      writeJsonStorage(
        seenKey,
        Array.from(new Set([...existingSeen, ...currentIds]))
      );

      setNotifications((prev) => ({
        ...prev,
        rejectedTransactions: [],
      }));
    }

    if (item.presetStatus !== undefined) {
      setTrxPresetStatus(item.presetStatus);
    }
    if (item.presetOwner) {
      setTrxPresetOwner(item.presetOwner);
    }
    if (item.targetView === view) {
      scrollToTop();
    } else {
      navigateTo(item.targetView);
    }
  };

  if (!token) {
    return (
      <>
        <style>{MOBILE_TABLE_STYLES}</style>
        <LoginPage onSuccess={setToken} />
      </>
    );
  }

  if (booting) {
    return <div className="loading-screen">Memuat session...</div>;
  }

  if (authError) {
    return (
      <>
        <style>{MOBILE_TABLE_STYLES}</style>
        <LoginPage onSuccess={setToken} />
      </>
    );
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
      badge: admin
        ? notifications.draftTransactions
        : notifications.rejectedTransactions?.length ||
          notifications.draftTransactions,
    },
    ...(admin
      ? [
          {
            id: 'users',
            label: 'Users & Reset',
            icon: 'profile',
            section: 'SYSTEM',
            badge: notifications.passwordResetUsers?.length || 0,
          },
        ]
      : []),
    {
      id: 'profile',
      label: 'Account & Profile',
      icon: 'profile',
      section: 'SYSTEM',
      badge: user?.must_change_password ? 1 : 0,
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
    content = <MasterPage key={view} type={view} canManage={admin} />;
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
        initialOwnerFilter={trxPresetOwner}
        onClearInitialOwnerFilter={() => setTrxPresetOwner('')}
        onRefreshNotifications={refreshNotifications}
      />
    );
  } else if (admin && view === 'users') {
    content = (
      <UsersPage
        currentUser={user}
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
      <style>{MOBILE_TABLE_STYLES}</style>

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