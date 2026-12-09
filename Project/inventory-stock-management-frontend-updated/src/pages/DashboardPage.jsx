import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import Icon from '../Icons';
import { Alert, PageTitle, Stat } from '../components/common/Display';
import { getPageCache, setPageCache } from '../utils/cache';
import { messageFromError, unwrap } from '../utils/helpers';

const DashboardCharts = lazy(() => import('../DashboardCharts'));

export default function DashboardPage({
  user,
  onQuickRestock,
  onSyncDashboardStats,
}) {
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