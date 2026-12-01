import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Filler,
} from 'chart.js';
import { Chart } from 'react-chartjs-2';
import api from './services/api';
import { Icon } from './AppShell';
import './Dashboard.css';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Tooltip,
  Filler
);

/* ---------- Helpers ---------- */
function unwrap(response) {
  const payload = response?.data?.data ?? response?.data ?? null;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  return payload;
}

function messageFromError(error) {
  const data = error?.response?.data;
  if (data?.errors) {
    return Object.values(data.errors).flat().join(' ');
  }
  return data?.message || error?.message || 'Terjadi kesalahan.';
}

function notify(message, type = 'success') {
  window.dispatchEvent(
    new CustomEvent('app-toast', { detail: { message, type } })
  );
}

const fmt = (value) => Number(value ?? 0).toLocaleString('id-ID');

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`;
}

function formatShortTime(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function asArray(value, alt) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  if (alt && Array.isArray(value?.[alt])) return value[alt];
  return [];
}

function formatTick(label) {
  const text = String(label ?? '');
  const daily = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (daily) {
    return new Date(+daily[1], +daily[2] - 1, +daily[3]).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
    });
  }
  const monthly = text.match(/^(\d{4})-(\d{2})$/);
  if (monthly) {
    return new Date(+monthly[1], +monthly[2] - 1, 1).toLocaleDateString('id-ID', {
      month: 'short',
      year: '2-digit',
    });
  }
  return text;
}

const PERIODS = [
  { id: '7days', label: '7 Hari' },
  { id: '30days', label: '30 Hari' },
  { id: 'year', label: 'Tahun Ini' },
];

const SERIES = [
  { key: 'stock_in', label: 'Stock In', color: '#16a34a' },
  { key: 'stock_out', label: 'Stock Out', color: '#dc2626' },
  { key: 'adjustment', label: 'Adjustment', color: '#2563eb' },
];

const STATUS_META = {
  draft: { label: 'Draft Menunggu', color: '#d97706', cls: 'is-draft' },
  completed: { label: 'Selesai', color: '#16a34a', cls: 'is-completed' },
  cancelled: { label: 'Dibatalkan', color: '#dc2626', cls: 'is-cancelled' },
};

function useTheme() {
  const read = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const [theme, setTheme] = useState(read);

  useEffect(() => {
    const onChange = () => setTheme(read());
    window.addEventListener('ism-theme-change', onChange);
    return () => window.removeEventListener('ism-theme-change', onChange);
  }, []);

  return theme;
}

/* ---------- Modal Quick Restock ---------- */
function QuickRestockModal({ product, threshold, onClose, onSuccess }) {
  const [quantity, setQuantity] = useState(() =>
    Math.max(threshold - Number(product.stock || 0) + 10, 10)
  );
  const [note, setNote] = useState('Restock cepat dari Dashboard');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      setError('Jumlah stok masuk harus lebih dari 0.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      await api.post('/stock-in', {
        product_id: Number(product.id),
        quantity: qty,
        note: note.trim() || undefined,
      });
      notify(`Stok "${product.name}" berhasil ditambah +${fmt(qty)} unit.`, 'success');
      onSuccess();
      onClose();
    } catch (err) {
      setError(messageFromError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const currentStock = Number(product.stock || 0);
  const projectedStock = currentStock + Math.max(Number(quantity || 0), 0);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal db-restock-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="restock-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 id="restock-title">Restock Produk</h3>
            <p className="db-modal-sub">
              {product.name} <span className="db-mono">({product.sku})</span>
            </p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="db-stock-preview">
          <div>
            <span>Stok Saat Ini</span>
            <strong className="is-warn">{fmt(currentStock)}</strong>
          </div>
          <Icon name="arrowright" size={16} />
          <div>
            <span>Estimasi Akhir</span>
            <strong className="is-ok">{fmt(projectedStock)}</strong>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="field">
            <span>Jumlah Tambah Stok *</span>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              autoFocus
            />
          </label>

          <div className="db-presets" role="group" aria-label="Preset jumlah">
            {[10, 25, 50, 100].map((preset) => (
              <button
                key={preset}
                type="button"
                className={Number(quantity) === preset ? 'is-selected' : ''}
                onClick={() => setQuantity(preset)}
              >
                +{preset}
              </button>
            ))}
          </div>

          <label className="field">
            <span>Catatan Mutasi</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Contoh: Restock supplier rutin"
            />
          </label>

          <div className="form-actions">
            <button type="button" onClick={onClose} disabled={submitting}>
              Batal
            </button>
            <button type="submit" className="primary" disabled={submitting}>
              {submitting ? 'Memproses...' : 'Simpan Stock In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- Skeleton ---------- */
function DashboardSkeleton() {
  return (
    <div className="db-skel" aria-busy="true" aria-label="Memuat dashboard">
      <div className="db-kpi-grid">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="db-sk db-sk-kpi" />
        ))}
      </div>
      <div className="db-main-grid">
        <div className="db-sk db-sk-main" />
        <div className="db-sk db-sk-side" />
      </div>
      <div className="db-work-grid">
        <div className="db-sk db-sk-table" />
        <div className="db-sk db-sk-table" />
      </div>
    </div>
  );
}

/* ---------- Main Dashboard ---------- */
export default function Dashboard({ user, onNavigate }) {
  const theme = useTheme();
  const isAdmin = user?.role === 'administrator';

  const [data, setData] = useState(null);
  const [drafts, setDrafts] = useState([]);
  const [recentHistory, setRecentHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [period, setPeriod] = useState('7days');
  const [chartMode, setChartMode] = useState('split'); // 'split' | 'net'
  const [hiddenSeries, setHiddenSeries] = useState({});

  const [lowFilter, setLowFilter] = useState('');
  const [lowSeverity, setLowSeverity] = useState('all'); // 'all' | 'critical' | 'warning'
  const [feedTab, setFeedTab] = useState('drafts'); // 'drafts' | 'history'
  const [completingId, setCompletingId] = useState(null);
  const [restockProduct, setRestockProduct] = useState(null);

  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const reqId = requestRef.current + 1;
    requestRef.current = reqId;
    setRefreshing(true);
    setError('');

    try {
      const [dashRes, draftRes, historyRes] = await Promise.allSettled([
        api.get('/dashboard', { params: { period } }),
        api.get('/transactions', { params: { status: 'draft', per_page: 5 } }),
        api.get('/stock-history', { params: { per_page: 6 } }),
      ]);

      if (reqId !== requestRef.current) return;

      if (dashRes.status === 'fulfilled') {
        setData(unwrap(dashRes.value));
      } else {
        throw dashRes.reason;
      }

      if (draftRes.status === 'fulfilled') {
        setDrafts(unwrap(draftRes.value) || []);
      }

      if (historyRes.status === 'fulfilled') {
        setRecentHistory(unwrap(historyRes.value) || []);
      }
    } catch (err) {
      if (reqId !== requestRef.current) return;
      setError(messageFromError(err));
    } finally {
      if (reqId === requestRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [period]);

  useEffect(() => {
    load();
  }, [load]);

  /* Auto-refresh setiap 60 detik saat tab aktif */
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        load();
      }
    }, 60000);
    return () => clearInterval(id);
  }, [load]);

  /* Pintasan keyboard 'R' untuk refresh */
  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey) {
        return;
      }
      if (e.key.toLowerCase() === 'r' && !refreshing) {
        load();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [load, refreshing]);

  const go = (target) => {
    if (target && onNavigate) onNavigate(target);
  };

  const handleCompleteDraft = async (trx) => {
    if (!window.confirm(`Selesaikan transaksi draft ${trx.transaction_code}?`)) {
      return;
    }

    setCompletingId(trx.id);
    try {
      const res = await api.post(`/transactions/${trx.id}/complete`);
      notify(res.data?.message || `Transaksi ${trx.transaction_code} selesai.`, 'success');
      await load();
    } catch (err) {
      notify(messageFromError(err), 'error');
    } finally {
      setCompletingId(null);
    }
  };

  /* ---------- Derived Data ---------- */
  const trend = Array.isArray(data?.stock_trend) ? data.stock_trend : [];
  const categories = asArray(data?.category_composition, 'categories');
  const statuses = asArray(data?.transaction_composition);
  const lowProducts = Array.isArray(data?.low_stock_products) ? data.low_stock_products : [];
  const threshold = Number(data?.low_stock_threshold) || 10;
  const criticalLimit = Math.max(Math.ceil(threshold / 3), 2);

  const lowCount = Number(data?.low_stock_count ?? 0);
  const outCount = Number(data?.out_of_stock_count ?? 0);
  const alertCount = lowCount + outCount;

  const inToday = Number(data?.stock_in_today ?? 0);
  const outToday = Number(data?.stock_out_today ?? 0);
  const netToday = inToday - outToday;
  const todayVolume = inToday + outToday;
  const inShare = todayVolume > 0 ? Math.round((inToday / todayVolume) * 100) : 50;

  const periodTotals = useMemo(() => {
    const totalIn = trend.reduce((acc, item) => acc + (Number(item.stock_in) || 0), 0);
    const totalOut = trend.reduce((acc, item) => acc + (Number(item.stock_out) || 0), 0);
    const totalAdj = trend.reduce((acc, item) => acc + (Number(item.adjustment) || 0), 0);
    return {
      stock_in: totalIn,
      stock_out: totalOut,
      adjustment: totalAdj,
      net: totalIn - totalOut,
    };
  }, [trend]);

  /* ---------- Chart Configuration ---------- */
  const isDark = theme === 'dark';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.1)' : 'rgba(15, 23, 42, 0.06)';
  const tickColor = isDark ? '#94a3b8' : '#64748b';

  const chartData = useMemo(() => {
    const labels = trend.map((t) => formatTick(t.date));

    if (chartMode === 'net') {
      const netValues = trend.map(
        (t) => (Number(t.stock_in) || 0) - (Number(t.stock_out) || 0)
      );
      return {
        labels,
        datasets: [
          {
            type: 'bar',
            label: 'Net Perubahan (In - Out)',
            data: netValues,
            backgroundColor: netValues.map((v) =>
              v >= 0 ? 'rgba(22, 163, 74, 0.8)' : 'rgba(220, 38, 38, 0.8)'
            ),
            borderRadius: 5,
            maxBarThickness: 28,
          },
        ],
      };
    }

    const datasets = [];
    if (!hiddenSeries.stock_in) {
      datasets.push({
        type: 'bar',
        label: 'Stock In',
        data: trend.map((t) => Number(t.stock_in) || 0),
        backgroundColor: 'rgba(22, 163, 74, 0.82)',
        borderRadius: 4,
        maxBarThickness: 20,
        order: 2,
      });
    }
    if (!hiddenSeries.stock_out) {
      datasets.push({
        type: 'bar',
        label: 'Stock Out',
        data: trend.map((t) => Number(t.stock_out) || 0),
        backgroundColor: 'rgba(220, 38, 38, 0.8)',
        borderRadius: 4,
        maxBarThickness: 20,
        order: 2,
      });
    }
    if (!hiddenSeries.adjustment) {
      datasets.push({
        type: 'line',
        label: 'Adjustment',
        data: trend.map((t) => Number(t.adjustment) || 0),
        borderColor: '#2563eb',
        backgroundColor: '#2563eb',
        borderWidth: 2,
        tension: 0.3,
        pointRadius: 2.5,
        pointHoverRadius: 5,
        order: 1,
      });
    }

    return { labels, datasets };
  }, [trend, chartMode, hiddenSeries]);

  const chartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      animation: { duration: 400 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: isDark ? '#0b1220' : '#0f172a',
          titleColor: '#f8fafc',
          bodyColor: '#e2e8f0',
          borderColor: isDark ? '#1e293b' : '#0f172a',
          borderWidth: 1,
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.parsed.y || 0);
              const prefix = chartMode === 'net' && val > 0 ? '+' : '';
              return ` ${ctx.dataset.label}: ${prefix}${fmt(val)} unit`;
            },
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: tickColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 10 },
        },
        y: {
          beginAtZero: chartMode === 'split',
          border: { display: false },
          grid: { color: gridColor },
          ticks: { color: tickColor, precision: 0 },
        },
      },
    }),
    [isDark, tickColor, gridColor, chartMode]
  );

  const toggleSeries = (key) => {
    const activeCount = SERIES.filter((s) => !hiddenSeries[s.key]).length;
    if (!hiddenSeries[key] && activeCount === 1) return;
    setHiddenSeries((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  /* ---------- Transaction Status & Category Breakdown ---------- */
  const statusRows = useMemo(() => {
    const map = { draft: 0, completed: 0, cancelled: 0 };
    statuses.forEach((item) => {
      if (item.status in map) {
        map[item.status] = Number(item.total) || 0;
      }
    });
    const total = map.draft + map.completed + map.cancelled;
    return {
      total,
      items: ['completed', 'draft', 'cancelled'].map((key) => ({
        key,
        ...STATUS_META[key],
        count: map[key],
        pct: total > 0 ? Math.round((map[key] / total) * 100) : 0,
      })),
    };
  }, [statuses]);

  const categoryRows = useMemo(() => {
    const sorted = [...categories]
      .map((c) => ({
        name: c.name || 'Tanpa Kategori',
        count: Number(c.total_products) || 0,
      }))
      .sort((a, b) => b.count - a.count);

    const total = sorted.reduce((sum, c) => sum + c.count, 0);
    return {
      total,
      items: sorted.slice(0, 6).map((c) => ({
        ...c,
        pct: total > 0 ? Math.round((c.count / total) * 100) : 0,
      })),
      remaining: Math.max(sorted.length - 6, 0),
    };
  }, [categories]);

  /* ---------- Low Stock Queue ---------- */
  const filteredLowProducts = useMemo(() => {
    const q = lowFilter.trim().toLowerCase();
    return [...lowProducts]
      .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))
      .filter((p) => {
        const stock = Number(p.stock || 0);
        if (lowSeverity === 'critical' && stock > criticalLimit) return false;
        if (lowSeverity === 'warning' && stock <= criticalLimit) return false;
        if (!q) return true;
        return `${p.name} ${p.sku}`.toLowerCase().includes(q);
      });
  }, [lowProducts, lowFilter, lowSeverity, criticalLimit]);

  return (
    <div className="db">
      {/* Top Command Header */}
      <header className="db-header">
        <div>
          <div className="db-title-row">
            <h1>Dashboard Operasional</h1>
            <span className="db-sync-tag">
              Update: {data?.last_updated || 'Baru saja'}
            </span>
          </div>
          <p className="db-subtitle">
            Monitoring stok real-time, pergerakan barang, dan antrean tindak lanjut.
          </p>
        </div>

        <div className="db-toolbar-actions">
          <button
            type="button"
            className="db-btn"
            onClick={load}
            disabled={refreshing}
            title="Muat ulang data (Pintasan: R)"
          >
            <span className={refreshing ? 'db-spin' : ''}>
              <Icon name="refresh" size={16} />
            </span>
            <span>{refreshing ? 'Menyinkronkan...' : 'Refresh'}</span>
            <kbd>R</kbd>
          </button>

          {isAdmin && (
            <button
              type="button"
              className="db-btn"
              onClick={() => go('stock')}
            >
              <Icon name="stock" size={16} />
              <span>Input Stok</span>
            </button>
          )}

          <button
            type="button"
            className="db-btn is-primary"
            onClick={() => go('transactions')}
          >
            <Icon name="plus" size={16} />
            <span>Buat Transaksi</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="alert error" role="alert">
          <span>{error}</span>
          <button type="button" className="db-link-btn" onClick={load}>
            Coba lagi
          </button>
        </div>
      )}

      {loading && !data && !error && <DashboardSkeleton />}

      {data && (
        <div className={`db-workspace${refreshing ? ' is-syncing' : ''}`}>
          {/* 4 Balanced Primary KPI Cards */}
          <section className="db-kpi-grid" aria-label="Ringkasan metrik utama">
            <article
              className={`db-kpi${isAdmin ? ' is-clickable' : ''}`}
              onClick={isAdmin ? () => go('products') : undefined}
            >
              <div className="db-kpi-head">
                <span>Total Produk</span>
                <Icon name="products" size={16} />
              </div>
              <strong className="db-kpi-num">{fmt(data.total_products)}</strong>
              <div className="db-kpi-foot">
                <span className={outCount > 0 ? 'db-badge is-danger' : 'db-muted-text'}>
                  {outCount > 0 ? `${fmt(outCount)} stok habis` : 'Tidak ada stok kosong'}
                </span>
              </div>
            </article>

            <article
              className="db-kpi is-clickable"
              onClick={() => go('history')}
            >
              <div className="db-kpi-head">
                <span>Total Unit Stok</span>
                <Icon name="warehouses" size={16} />
              </div>
              <strong className="db-kpi-num">{fmt(data.total_stock)}</strong>
              <div className="db-kpi-foot">
                <span className={`db-delta ${netToday >= 0 ? 'is-up' : 'is-down'}`}>
                  {netToday >= 0 ? `+${fmt(netToday)}` : fmt(netToday)} unit hari ini
                </span>
              </div>
            </article>

            <article
              className={`db-kpi is-clickable${alertCount > 0 ? ' is-alert' : ''}`}
              onClick={() =>
                document
                  .getElementById('db-restock-queue')
                  ?.scrollIntoView({ behavior: 'smooth' })
              }
            >
              <div className="db-kpi-head">
                <span>Perlu Restock</span>
                <Icon name="alert" size={16} />
              </div>
              <strong className="db-kpi-num">{fmt(alertCount)}</strong>
              <div className="db-kpi-foot">
                <span>
                  {fmt(lowCount)} menipis · {fmt(outCount)} habis (≤{fmt(threshold)})
                </span>
              </div>
            </article>

            <article
              className="db-kpi is-clickable"
              onClick={() => go('history')}
            >
              <div className="db-kpi-head">
                <span>Arus Stok Hari Ini</span>
                <Icon name="transactions" size={16} />
              </div>
              <div className="db-flow-nums">
                <span className="is-in">+{fmt(inToday)}</span>
                <small>/</small>
                <span className="is-out">-{fmt(outToday)}</span>
              </div>
              <div className="db-ratio-bar" title={`Masuk ${inShare}% vs Keluar ${100 - inShare}%`}>
                <i style={{ width: `${inShare}%` }} />
              </div>
            </article>
          </section>

          {/* Compact Admin Infrastructure Strip */}
          {isAdmin && (
            <section className="db-admin-strip" aria-label="Ringkasan master data">
              <button type="button" onClick={() => go('categories')}>
                <span>Kategori</span>
                <strong>{fmt(data.total_categories)}</strong>
              </button>
              <button type="button" onClick={() => go('suppliers')}>
                <span>Supplier</span>
                <strong>{fmt(data.total_suppliers)}</strong>
              </button>
              <button type="button" onClick={() => go('warehouses')}>
                <span>Warehouse</span>
                <strong>{fmt(data.total_warehouses)}</strong>
              </button>
              <button type="button" onClick={() => go('stock')}>
                <span>Adjustment Hari Ini</span>
                <strong>{fmt(data.stock_adjustment_today)}</strong>
              </button>
            </section>
          )}

          {/* Main Analytics Grid (8 cols + 4 cols) */}
          <div className="db-main-grid">
            {/* Left: Stock Movement Chart */}
            <section className="db-panel">
              <div className="db-panel-head">
                <div>
                  <h2>Pergerakan Stok</h2>
                  <p>
                    {chartMode === 'split'
                      ? 'Perbandingan volume barang masuk, keluar, dan penyesuaian'
                      : 'Selisih bersih harian (Stock In dikurangi Stock Out)'}
                  </p>
                </div>

                <div className="db-controls">
                  <div className="db-seg" role="tablist" aria-label="Mode grafik">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={chartMode === 'split'}
                      className={chartMode === 'split' ? 'is-active' : ''}
                      onClick={() => setChartMode('split')}
                    >
                      Per Tipe
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={chartMode === 'net'}
                      className={chartMode === 'net' ? 'is-active' : ''}
                      onClick={() => setChartMode('net')}
                    >
                      Net Flow
                    </button>
                  </div>

                  <div className="db-seg" role="tablist" aria-label="Periode waktu">
                    {PERIODS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        role="tab"
                        aria-selected={period === p.id}
                        className={period === p.id ? 'is-active' : ''}
                        onClick={() => setPeriod(p.id)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Period Metric Summary + Series Filter */}
              <div className="db-series-bar">
                {SERIES.map((s) => {
                  const isOff = chartMode === 'split' && hiddenSeries[s.key];
                  return (
                    <button
                      key={s.key}
                      type="button"
                      className={`db-series-item${isOff ? ' is-off' : ''}`}
                      onClick={() => chartMode === 'split' && toggleSeries(s.key)}
                      disabled={chartMode === 'net'}
                    >
                      <span className="db-dot" style={{ background: s.color }} />
                      <span>{s.label}</span>
                      <strong>{fmt(periodTotals[s.key])}</strong>
                    </button>
                  );
                })}

                <div className="db-net-pill">
                  <span>Net Periode:</span>
                  <strong className={periodTotals.net >= 0 ? 'is-in' : 'is-out'}>
                    {periodTotals.net >= 0 ? `+${fmt(periodTotals.net)}` : fmt(periodTotals.net)}
                  </strong>
                </div>
              </div>

              <div className="db-chart-box">
                {trend.length === 0 ? (
                  <div className="db-empty">
                    Belum ada data pergerakan stok untuk periode ini.
                  </div>
                ) : (
                  <Chart type="bar" data={chartData} options={chartOptions} />
                )}
              </div>
            </section>

            {/* Right: Transaction Pipeline & Category Distribution */}
            <div className="db-side-stack">
              <section className="db-panel">
                <div className="db-panel-head compact">
                  <div>
                    <h2>Status Transaksi</h2>
                    <p>Total {fmt(statusRows.total)} transaksi tercatat</p>
                  </div>
                  <button
                    type="button"
                    className="db-link-btn"
                    onClick={() => go('transactions')}
                  >
                    Semua →
                  </button>
                </div>

                {statusRows.total === 0 ? (
                  <div className="db-empty">Belum ada transaksi.</div>
                ) : (
                  <>
                    <div className="db-stacked-bar" aria-hidden="true">
                      {statusRows.items.map((st) =>
                        st.count > 0 ? (
                          <i
                            key={st.key}
                            style={{ width: `${st.pct}%`, background: st.color }}
                            title={`${st.label}: ${fmt(st.count)} (${st.pct}%)`}
                          />
                        ) : null
                      )}
                    </div>

                    <ul className="db-status-list">
                      {statusRows.items.map((st) => (
                        <li key={st.key}>
                          <span className="db-dot" style={{ background: st.color }} />
                          <span className="db-status-name">{st.label}</span>
                          <strong>{fmt(st.count)}</strong>
                          <small>{st.pct}%</small>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>

              <section className="db-panel">
                <div className="db-panel-head compact">
                  <div>
                    <h2>Distribusi Kategori</h2>
                    <p>Sebaran {fmt(categoryRows.total)} produk aktif</p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      className="db-link-btn"
                      onClick={() => go('categories')}
                    >
                      Kelola →
                    </button>
                  )}
                </div>

                {categoryRows.items.length === 0 ? (
                  <div className="db-empty">Belum ada data kategori.</div>
                ) : (
                  <ul className="db-cat-list">
                    {categoryRows.items.map((cat) => (
                      <li key={cat.name}>
                        <div className="db-cat-row">
                          <span className="db-cat-name">{cat.name}</span>
                          <span className="db-cat-meta">
                            <strong>{fmt(cat.count)}</strong> ({cat.pct}%)
                          </span>
                        </div>
                        <div className="db-cat-track">
                          <i style={{ width: `${Math.max(cat.pct, 4)}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {categoryRows.remaining > 0 && (
                  <p className="db-more-hint">
                    +{categoryRows.remaining} kategori lainnya
                  </p>
                )}
              </section>
            </div>
          </div>

          {/* Operational Workbench Grid (7 cols + 5 cols) */}
          <div className="db-work-grid">
            {/* Left: Low Stock Action Queue */}
            <section className="db-panel" id="db-restock-queue">
              <div className="db-panel-head">
                <div>
                  <div className="db-title-inline">
                    <h2>Prioritas Restock</h2>
                    {lowProducts.length > 0 && (
                      <span className="db-count-badge">{lowProducts.length}</span>
                    )}
                  </div>
                  <p>Produk dengan stok di bawah ambang batas ({fmt(threshold)} unit)</p>
                </div>

                {lowProducts.length > 0 && (
                  <div className="db-queue-tools">
                    <div className="db-seg small">
                      <button
                        type="button"
                        className={lowSeverity === 'all' ? 'is-active' : ''}
                        onClick={() => setLowSeverity('all')}
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        className={lowSeverity === 'critical' ? 'is-active' : ''}
                        onClick={() => setLowSeverity('critical')}
                      >
                        Kritis (≤{criticalLimit})
                      </button>
                      <button
                        type="button"
                        className={lowSeverity === 'warning' ? 'is-active' : ''}
                        onClick={() => setLowSeverity('warning')}
                      >
                        Menipis
                      </button>
                    </div>

                    <div className="db-search-box">
                      <Icon name="search" size={14} />
                      <input
                        type="text"
                        value={lowFilter}
                        onChange={(e) => setLowFilter(e.target.value)}
                        placeholder="Filter nama / SKU..."
                        aria-label="Filter produk stok rendah"
                      />
                    </div>
                  </div>
                )}
              </div>

              {lowProducts.length === 0 ? (
                <div className="db-empty is-healthy">
                  <Icon name="check" size={20} />
                  <div>
                    <strong>Seluruh stok berada di atas ambang batas</strong>
                    <p>Tidak ada produk yang memerlukan restock segera.</p>
                  </div>
                </div>
              ) : filteredLowProducts.length === 0 ? (
                <div className="db-empty">
                  Tidak ada produk yang sesuai dengan filter saat ini.
                </div>
              ) : (
                <div className="db-table-scroll">
                  <table className="db-table">
                    <thead>
                      <tr>
                        <th>Produk</th>
                        <th>Level Stok</th>
                        <th className="num">Sisa</th>
                        {isAdmin && <th className="num">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLowProducts.map((product) => {
                        const stock = Number(product.stock || 0);
                        const isCritical = stock <= criticalLimit;
                        const pct = Math.min((stock / threshold) * 100, 100);

                        return (
                          <tr key={product.id}>
                            <td>
                              <div className="db-prod-cell">
                                <strong>{product.name}</strong>
                                <span className="db-mono">{product.sku}</span>
                              </div>
                            </td>
                            <td>
                              <div className="db-level-cell">
                                <div className="db-level-track">
                                  <i
                                    className={isCritical ? 'is-critical' : 'is-warning'}
                                    style={{ width: `${Math.max(pct, 6)}%` }}
                                  />
                                </div>
                                <span className={`db-sev ${isCritical ? 'is-critical' : 'is-warning'}`}>
                                  {isCritical ? 'Kritis' : 'Menipis'}
                                </span>
                              </div>
                            </td>
                            <td className="num">
                              <strong className={isCritical ? 'is-out' : 'is-warn'}>
                                {fmt(stock)}
                              </strong>
                            </td>
                            {isAdmin && (
                              <td className="num">
                                <button
                                  type="button"
                                  className="db-restock-btn"
                                  onClick={() => setRestockProduct(product)}
                                >
                                  + Restock
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Right: Draft Transactions & Recent Stock Ledger */}
            <section className="db-panel">
              <div className="db-panel-head">
                <div className="db-seg" role="tablist" aria-label="Aktivitas operasional">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={feedTab === 'drafts'}
                    className={feedTab === 'drafts' ? 'is-active' : ''}
                    onClick={() => setFeedTab('drafts')}
                  >
                    Draft Transaksi ({drafts.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={feedTab === 'history'}
                    className={feedTab === 'history' ? 'is-active' : ''}
                    onClick={() => setFeedTab('history')}
                  >
                    Mutasi Terbaru
                  </button>
                </div>

                <button
                  type="button"
                  className="db-link-btn"
                  onClick={() => go(feedTab === 'drafts' ? 'transactions' : 'history')}
                >
                  Lihat semua →
                </button>
              </div>

              {feedTab === 'drafts' ? (
                drafts.length === 0 ? (
                  <div className="db-empty">
                    Tidak ada transaksi draft yang menunggu penyelesaian.
                  </div>
                ) : (
                  <ul className="db-feed-list">
                    {drafts.map((trx) => (
                      <li key={trx.id} className="db-feed-item">
                        <div className="db-feed-main">
                          <div className="db-feed-top">
                            <strong className="db-mono">{trx.transaction_code}</strong>
                            <span className={`db-type-tag is-${trx.type?.toLowerCase()}`}>
                              {trx.type}
                            </span>
                          </div>
                          <span className="db-feed-meta">
                            {formatRupiah(trx.total)} · {formatShortTime(trx.created_at)}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="db-complete-btn"
                          disabled={completingId === trx.id}
                          onClick={() => handleCompleteDraft(trx)}
                        >
                          {completingId === trx.id ? 'Proses...' : 'Selesaikan'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : recentHistory.length === 0 ? (
                <div className="db-empty">Belum ada riwayat mutasi stok.</div>
              ) : (
                <ul className="db-feed-list">
                  {recentHistory.map((item) => (
                    <li key={item.id} className="db-feed-item">
                      <div className="db-feed-main">
                        <div className="db-feed-top">
                          <strong>{item.product?.name || 'Produk'}</strong>
                          <span className={`db-type-tag is-${item.type?.toLowerCase()}`}>
                            {item.type} ({fmt(item.quantity)})
                          </span>
                        </div>
                        <span className="db-feed-meta">
                          Stok: {fmt(item.stock_before)} → <b>{fmt(item.stock_after)}</b> ·{' '}
                          {formatShortTime(item.created_at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {restockProduct && (
        <QuickRestockModal
          product={restockProduct}
          threshold={threshold}
          onClose={() => setRestockProduct(null)}
          onSuccess={load}
        />
      )}
    </div>
  );
}