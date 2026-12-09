export default function Pagination({ pagination, onPage }) {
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