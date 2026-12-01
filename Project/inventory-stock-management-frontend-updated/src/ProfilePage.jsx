import Icon from './Icons';

function formatDate(value) {
  if (!value) return '-';
  try {
    return new Date(value).toLocaleString('id-ID');
  } catch {
    return String(value);
  }
}

export default function ProfilePage({ user, onNavigate, onLogout }) {
  const isAdmin = user?.role === 'administrator';
  const rawName =
    typeof user?.name === 'string' && user.name.trim()
      ? user.name.trim()
      : 'U';
  const initials = rawName
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();

  const permissions = isAdmin
    ? [
        {
          allowed: true,
          module: 'Master Data',
          title: 'Products, Categories, Suppliers & Warehouses',
          desc: 'Akses penuh untuk membuat, memperbarui, dan menghapus data master inventory.',
        },
        {
          allowed: true,
          module: 'Inventory Control',
          title: 'Stock In, Stock Out & Stock Adjustment',
          desc: 'Wewenang melakukan penyesuaian stok fisik (stock opname) secara langsung.',
        },
        {
          allowed: true,
          module: 'Transactions',
          title: 'Draft, Complete & Cancel Approval',
          desc: 'Membuat dan menyetujui penyelesaian transaksi barang masuk maupun keluar.',
        },
        {
          allowed: true,
          module: 'Reporting',
          title: 'Analitik, Cetak & Export Dokumen',
          desc: 'Mengakses statistik perbandingan periode serta mengunduh laporan PDF / Excel.',
        },
      ]
    : [
        {
          allowed: true,
          module: 'Monitoring',
          title: 'Ringkasan Dashboard & Stok',
          desc: 'Memantau ketersediaan stok, tren pergerakan barang, dan peringatan stok rendah.',
        },
        {
          allowed: true,
          module: 'Transactions',
          title: 'Pemrosesan Transaksi Operasional',
          desc: 'Membuat draft transaksi dan memproses pergerakan barang harian.',
        },
        {
          allowed: true,
          module: 'Reporting',
          title: 'Riwayat Stok & Laporan Harian/Periode',
          desc: 'Menelusuri log audit stok dan mencetak laporan transaksi.',
        },
        {
          allowed: false,
          module: 'Administrator Only',
          title: 'Perubahan Master Data & Stock Adjustment',
          desc: 'Dibatasi khusus untuk peran Administrator guna menjaga integritas data.',
        },
      ];

  return (
    <>
      <div className="page-title">
        <div>
          <h2>Pengaturan Akun & Profil</h2>
          <p>Identitas pengguna terdaftar, status autentikasi, dan matriks hak akses peran.</p>
        </div>

        <div className="actions">
          {onNavigate && (
            <button type="button" onClick={() => onNavigate('dashboard')}>
              <Icon name="dashboard" size={15} />
              <span>Dashboard</span>
            </button>
          )}
          {onLogout && (
            <button type="button" className="danger-outline" onClick={onLogout}>
              <Icon name="logout" size={15} />
              <span>Keluar Akun</span>
            </button>
          )}
        </div>
      </div>

      <div className="profile-layout">
        <section className="card profile-hero">
          <div className="profile-hero-avatar">
            {initials}
            <span className="profile-online-badge" title="Sesi Aktif" />
          </div>

          <div className="profile-hero-info">
            <div className="profile-hero-top">
              <h3>{user?.name || 'Pengguna'}</h3>
              <span className={`badge ${isAdmin ? 'completed' : 'in'}`}>
                {isAdmin ? 'Administrator' : user?.role || 'Staff'}
              </span>
              <span className="badge in">Sesi Aktif</span>
            </div>
            <p className="profile-hero-email">{user?.email || '-'}</p>
            <p className="profile-hero-meta">
              User ID: <strong>#{user?.id ?? '-'}</strong>
              {user?.created_at && (
                <>
                  {' '}
                  • Terdaftar sejak{' '}
                  <strong>{formatDate(user.created_at)}</strong>
                </>
              )}
            </p>
          </div>
        </section>

        <div className="profile-grid">
          <section className="card">
            <div className="card-header-line">
              <div>
                <h3 className="profile-section-title">Informasi Identitas</h3>
                <p className="profile-section-sub">
                  Detail kredensial yang terhubung dengan sesi saat ini.
                </p>
              </div>
            </div>

            <div className="profile-info-list">
              <div className="profile-info-row">
                <span>Nama Lengkap</span>
                <strong>{user?.name || '-'}</strong>
              </div>

              <div className="profile-info-row">
                <span>Email Korporat / Akun</span>
                <strong>{user?.email || '-'}</strong>
              </div>

              <div className="profile-info-row">
                <span>Peran (Role)</span>
                <strong style={{ textTransform: 'capitalize' }}>
                  {user?.role || '-'}
                </strong>
              </div>

              <div className="profile-info-row">
                <span>Metode Autentikasi</span>
                <strong className="text-success">
                  Bearer Token Terverifikasi
                </strong>
              </div>
            </div>

            {onNavigate && (
              <div className="profile-quick-links">
                <button type="button" onClick={() => onNavigate('transactions')}>
                  <Icon name="transactions" size={14} />
                  <span>Transaksi</span>
                </button>
                <button type="button" onClick={() => onNavigate('history')}>
                  <Icon name="history" size={14} />
                  <span>Riwayat Stok</span>
                </button>
                <button type="button" onClick={() => onNavigate('reports')}>
                  <Icon name="reports" size={14} />
                  <span>Laporan</span>
                </button>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-header-line">
              <div>
                <h3 className="profile-section-title">Matriks Hak Akses (RBAC)</h3>
                <p className="profile-section-sub">
                  Kebijakan akses modul untuk peran{' '}
                  <strong>{isAdmin ? 'Administrator' : 'Staff'}</strong>.
                </p>
              </div>
            </div>

            <div className="permission-list">
              {permissions.map((perm, idx) => (
                <div
                  key={idx}
                  className={`permission-item ${perm.allowed ? 'allowed' : 'restricted'}`}
                >
                  <div className="permission-icon">
                    <Icon name={perm.allowed ? 'check' : 'close'} size={13} />
                  </div>
                  <div className="permission-body">
                    <span className="permission-module">{perm.module}</span>
                    <strong>{perm.title}</strong>
                    <p>{perm.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}