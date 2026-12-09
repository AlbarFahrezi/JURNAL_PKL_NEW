import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import { Alert, PageTitle } from '../components/common/Display';
import Pagination from '../components/common/Pagination';
import { getPageCache, setPageCache } from '../utils/cache';
import { emptyPagination, formatDate } from '../utils/formatters';
import { messageFromError, showToast, unwrap } from '../utils/helpers';

export default function StockHistoryPage() {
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