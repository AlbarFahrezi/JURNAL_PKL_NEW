import { useEffect, useMemo, useRef, useState } from 'react';

export default function NotificationCenter({ items, onSelect }) {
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