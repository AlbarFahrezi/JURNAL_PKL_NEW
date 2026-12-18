import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import Icon from '../Icons';
import { Alert, PageTitle } from '../components/common/Display';
import { Field, SelectField } from '../components/common/FormFields';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import { getPageCache, setPageCache } from '../utils/cache';
import { emptyPagination, formatRupiah } from '../utils/formatters';
import {
  confirmDialog,
  messageFromError,
  showToast,
  unwrap,
} from '../utils/helpers';

const buildSkuPrefix = (categoryName) => {
  const cleaned = String(categoryName || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const code = cleaned.slice(0, 3) || 'PRD';
  return `SKU-${code}-`;
};

const computeNextSku = (prefix, list) => {
  const pattern = new RegExp(`^${prefix}(\\d+)$`, 'i');
  let maxNum = 0;

  for (const item of list) {
    const match = String(item?.sku || '')
      .trim()
      .match(pattern);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
  }

  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
};

export default function ProductPage({ canManage, onRefreshNotifications }) {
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
  const [skuManual, setSkuManual] = useState(false);
  const [skuGenerating, setSkuGenerating] = useState(false);
  const skuReqRef = useRef(0);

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

  const generateSkuForCategory = useCallback(
    async (categoryId, force = false) => {
      if (!categoryId) {
        skuReqRef.current += 1;
        setSkuGenerating(false);
        if (!force && !skuManual) {
          setForm((prev) => ({ ...prev, sku: '' }));
        }
        return;
      }

      if (!force && skuManual) return;

      const selectedCategory = categories.find(
        (c) => String(c.id) === String(categoryId)
      );
      const prefix = buildSkuPrefix(selectedCategory?.name);
      const reqId = ++skuReqRef.current;

      setSkuGenerating(true);

      try {
        const r = await api.get('/products', {
          params: {
            search: prefix,
            per_page: 100,
          },
        });

        if (reqId !== skuReqRef.current) return;

        const fetched = unwrap(r) || [];
        const nextSku = computeNextSku(prefix, [...products, ...fetched]);

        if (force) {
          setSkuManual(false);
        }
        setForm((prev) => ({ ...prev, sku: nextSku }));
      } catch {
        if (reqId !== skuReqRef.current) return;

        const fallbackSku = computeNextSku(prefix, products);
        if (force) {
          setSkuManual(false);
        }
        setForm((prev) => ({ ...prev, sku: fallbackSku }));
      } finally {
        if (reqId === skuReqRef.current) {
          setSkuGenerating(false);
        }
      }
    },
    [categories, products, skuManual]
  );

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

  const closeModal = () => {
    skuReqRef.current += 1;
    setSkuGenerating(false);
    setSkuManual(false);
    setModal(null);
  };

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
        name: String(form.name || '').trim(),
        sku: String(form.sku || '')
          .trim()
          .toUpperCase(),
        price: Number(form.price),
        description: form.description || undefined,
      };

      if (modal === 'edit') {
        payload.lock_version = Number(form.lock_version);
        await api.put(`/products/${form.id}`, payload);
      } else {
        await api.post('/products', payload);
      }

      closeModal();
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
      const errMsg = messageFromError(e);
      setError(errMsg);
      showToast(errMsg, 'error');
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
      skuReqRef.current += 1;
      setSkuGenerating(false);
      setSkuManual(true);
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
                skuReqRef.current += 1;
                setSkuGenerating(false);
                setSkuManual(false);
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
          onClose={closeModal}
        >
          <form onSubmit={submit}>
            <Field
              label="Nama"
              value={form.name || ''}
              onChange={(v) => setForm((prev) => ({ ...prev, name: v }))}
              required
            />
            <Field
              label="SKU"
              value={form.sku || ''}
              onChange={(v) => {
                setSkuManual(Boolean(v.trim()));
                setForm((prev) => ({ ...prev, sku: v.toUpperCase() }));
              }}
              required
            />
            {modal === 'create' && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginTop: -4,
                  marginBottom: 12,
                }}
              >
                <span className="hint" style={{ margin: 0 }}>
                  {skuGenerating
                    ? 'Membuat SKU otomatis...'
                    : form.category_id
                      ? 'SKU otomatis mengikuti kategori (tetap bisa diedit).'
                      : 'Pilih Category dulu untuk generate SKU otomatis.'}
                </span>
                <button
                  type="button"
                  onClick={() => generateSkuForCategory(form.category_id, true)}
                  disabled={skuGenerating || !form.category_id}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  Generate SKU
                </button>
              </div>
            )}
            <Field
              label="Harga"
              type="number"
              value={form.price ?? ''}
              onChange={(v) => setForm((prev) => ({ ...prev, price: v }))}
              required
            />
            <SelectField
              label="Category"
              value={form.category_id || ''}
              onChange={(v) => {
                setForm((prev) => ({ ...prev, category_id: v }));
                if (modal === 'create') {
                  generateSkuForCategory(v);
                }
              }}
              options={categories}
              required
            />
            <SelectField
              label="Supplier"
              value={form.supplier_id || ''}
              onChange={(v) => setForm((prev) => ({ ...prev, supplier_id: v }))}
              options={suppliers}
              required
            />
            <SelectField
              label="Warehouse"
              value={form.warehouse_id || ''}
              onChange={(v) =>
                setForm((prev) => ({ ...prev, warehouse_id: v }))
              }
              options={warehouses}
              required
            />
            <Field
              label="Deskripsi"
              value={form.description || ''}
              onChange={(v) => setForm((prev) => ({ ...prev, description: v }))}
              textarea
            />

            {modal === 'edit' && (
              <p className="hint">
                Lock version saat ini: {form.lock_version}
              </p>
            )}

            <div className="form-actions">
              <button type="button" onClick={closeModal}>
                Batal
              </button>
              <button className="primary" disabled={loading || skuGenerating}>
                {loading ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}