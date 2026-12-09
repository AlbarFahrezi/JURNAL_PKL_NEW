import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from './services/api';
import LoginPage from './LoginPage';
import AppShell from './AppShell';
import ProfilePage from './ProfilePage';
import Icon from './Icons';
import DashboardPage from './pages/DashboardPage';
import MasterPage from './pages/MasterPage';
import ProductPage from './pages/ProductPage';
import ReportPage from './pages/ReportPage';
import StockHistoryPage from './pages/StockHistoryPage';
import StockPage from './pages/StockPage';
import TransactionsPage from './pages/TransactionsPage';
import UsersPage from './pages/users/UsersPage';
import './App.css';

const CACHE_PREFIX = 'inv_page_cache_';

function clearPageCache() {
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

function readStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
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
    return <LoginPage onSuccess={setToken} />;
  }

  if (booting) {
    return <div className="loading-screen">Memuat session...</div>;
  }

  if (authError) {
    return <LoginPage onSuccess={setToken} />;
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
      <DashboardPage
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