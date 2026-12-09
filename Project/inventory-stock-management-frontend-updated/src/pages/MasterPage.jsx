import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';
import Icon from '../Icons';
import { Alert, PageTitle } from '../components/common/Display';
import { Field } from '../components/common/FormFields';
import Modal from '../components/common/Modal';
import Pagination from '../components/common/Pagination';
import { getPageCache, setPageCache } from '../utils/cache';
import { emptyPagination } from '../utils/formatters';
import {
  confirmDialog,
  messageFromError,
  showToast,
  unwrap,
} from '../utils/helpers';

export default function MasterPage({ type, canManage }) {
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