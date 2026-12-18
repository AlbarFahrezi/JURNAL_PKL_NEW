import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import Icon from '../Icons';
import { Alert, PageTitle } from '../components/common/Display';
import {
  Field,
  NumericInput,
  SelectField,
  SelectSimple,
} from '../components/common/FormFields';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import { getPageCache, setPageCache } from '../utils/cache';
import {
  emptyPagination,
  formatDate,
  formatRupiah,
} from '../utils/formatters';
import {
  confirmDialog,
  isOwnedByUser,
  messageFromError,
  showToast,
  unwrap,
} from '../utils/helpers';

export default function TransactionsPage({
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
    details: [{ product_id: '', quantity: '1' }],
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
          quantity: String(initialRestock.quantity || 1),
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
      details: [...f.details, { product_id: '', quantity: '1' }],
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
    setError('');

    const invalidQty = form.details.find((d) => {
      const raw = String(d.quantity ?? '').trim();
      const qty = Number(raw);
      return !raw || !Number.isInteger(qty) || qty < 1;
    });

    if (invalidQty) {
      const errorMessage = 'Qty wajib berupa angka bulat positif minimal 1.';
      setError(errorMessage);
      showToast(errorMessage, 'error');
      return;
    }

    setLoading(true);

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
                details: [{ product_id: '', quantity: '1' }],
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
                                      quantity: String(d.quantity ?? 1),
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

                <NumericInput
                  label="Qty"
                  value={d.quantity}
                  onChange={(v) => setDetailRow(i, 'quantity', v)}
                  min={1}
                  placeholder="1"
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