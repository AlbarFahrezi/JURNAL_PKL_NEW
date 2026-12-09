import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { Alert, PageTitle } from '../components/common/Display';
import { Field, SelectField } from '../components/common/FormFields';
import { getPageCache, setPageCache } from '../utils/cache';
import { messageFromError, showToast, unwrap } from '../utils/helpers';

export default function StockPage({
  onRefreshNotifications,
  lowStockThreshold = 5,
}) {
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