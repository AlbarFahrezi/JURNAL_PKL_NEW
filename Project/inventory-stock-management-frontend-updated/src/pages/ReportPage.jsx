import { useEffect, useState } from 'react';
import api from '../services/api';
import Icon from '../Icons';
import { Alert, PageTitle, Stat } from '../components/common/Display';
import {
  formatDate,
  formatRupiah,
  getLocalDateString,
} from '../utils/formatters';
import { messageFromError, showToast, unwrap } from '../utils/helpers';

export default function ReportPage() {
  const today = getLocalDateString();
  const currentYear = new Date().getFullYear();

  const [mode, setMode] = useState('period');
  const [date, setDate] = useState(today);
  const [dateFrom, setDateFrom] = useState(`${currentYear}-01-01`);
  const [dateTo, setDateTo] = useState(today);
  const [view, setView] = useState('summary');
  const [type, setType] = useState('');

  const [report, setReport] = useState(null);
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadDaily = async () => {
    if (!date) {
      setError('Tanggal laporan wajib dipilih.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const r = await api.get('/reports/daily', {
        params: { date },
      });

      setReport(unwrap(r));
      setStatistics(null);
    } catch (e) {
      setError(messageFromError(e));
      setReport(null);
      setStatistics(null);
    } finally {
      setLoading(false);
    }
  };

  const loadPeriod = async () => {
    if (!dateFrom || !dateTo) {
      setError('Tanggal awal dan tanggal akhir wajib diisi.');
      return;
    }

    if (dateFrom > dateTo) {
      setError('Tanggal awal tidak boleh lebih besar dari tanggal akhir.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [reportResponse, statisticsResponse] = await Promise.all([
        api.get('/reports/period', {
          params: {
            date_from: dateFrom,
            date_to: dateTo,
            view,
            type: type || undefined,
          },
        }),
        api.get('/reports/statistics', {
          params: {
            date_from: dateFrom,
            date_to: dateTo,
            type: type || undefined,
          },
        }),
      ]);

      setReport(unwrap(reportResponse));
      setStatistics(unwrap(statisticsResponse));
    } catch (e) {
      setError(messageFromError(e));
      setReport(null);
      setStatistics(null);
    } finally {
      setLoading(false);
    }
  };

  const load = async () => {
    if (mode === 'daily') {
      await loadDaily();
    } else {
      await loadPeriod();
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, date, dateFrom, dateTo, view, type]);

  const exportReport = async (format) => {
    if (mode !== 'period' || !report) {
      const msg = 'Export hanya tersedia untuk laporan periode.';
      setError(msg);
      showToast(msg, 'error');
      return;
    }

    setError('');

    try {
      const response = await api.get(`/reports/export/${format}`, {
        params: {
          date_from: dateFrom,
          date_to: dateTo,
          view,
          type: type || undefined,
        },
        responseType: 'blob',
      });

      const blob = new Blob([response.data], {
        type:
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `laporan-${dateFrom}-sampai-${dateTo}.${format === 'pdf' ? 'pdf' : 'xlsx'}`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);

      showToast(
        format === 'pdf'
          ? 'Laporan PDF berhasil diunduh!'
          : 'Laporan Excel berhasil diunduh!',
        'success'
      );
    } catch (e) {
      const msg = 'Gagal mengunduh laporan. Silakan coba lagi.';
      setError(msg);
      showToast(msg, 'error');
      console.error('Export error:', e);
    }
  };

  const summary = report?.summary || null;

  const transactions = Array.isArray(report?.transactions)
    ? report.transactions
    : Array.isArray(report?.transactions?.data)
      ? report.transactions.data
      : [];

  const printReport = () => {
    if (!report) return;

    const printWindow = window.open('', '_blank', 'width=1100,height=800');

    if (!printWindow) {
      setError(
        'Popup diblokir browser. Izinkan popup untuk mencetak laporan.'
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

    const periodText =
      mode === 'daily'
        ? `Tanggal: ${escapeHtml(report.date)}`
        : `Periode: ${escapeHtml(report.date_from)} s/d ${escapeHtml(report.date_to)}`;

    const filterTypeText =
      report.filter?.type === 'all' || !report.filter?.type
        ? 'Semua Tipe (IN & OUT)'
        : escapeHtml(report.filter.type);

    const viewText = view === 'summary' ? 'Summary (Ringkasan)' : 'Detail';

    const pctChange =
      statistics?.percentage_change === null ||
      statistics?.percentage_change === undefined
        ? 'N/A'
        : `${Number(statistics.percentage_change) > 0 ? '+' : ''}${Number(
            statistics.percentage_change
          ).toLocaleString('id-ID', {
            maximumFractionDigits: 2,
          })}%`;

    const summarySection = summary
      ? `
        <div class="section">
          <div class="section-title">Ringkasan Operasional</div>
          <div class="kpi-grid-4">
            <div class="kpi-card">
              <span class="kpi-label">Total Transaksi</span>
              <strong class="kpi-value">${Number(summary.total_transactions ?? 0).toLocaleString('id-ID')}</strong>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Total Barang Masuk (IN)</span>
              <strong class="kpi-value text-in">${Number(summary.total_in ?? 0).toLocaleString('id-ID')}</strong>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Total Barang Keluar (OUT)</span>
              <strong class="kpi-value text-out">${Number(summary.total_out ?? 0).toLocaleString('id-ID')}</strong>
            </div>
            <div class="kpi-card highlight">
              <span class="kpi-label">Total Nilai Transaksi</span>
              <strong class="kpi-value">${escapeHtml(formatRupiah(summary.total_value))}</strong>
            </div>
          </div>
          ${
            mode === 'period'
              ? `
            <div class="kpi-grid-3">
              <div class="kpi-card">
                <span class="kpi-label">Rata-rata Nilai</span>
                <strong class="kpi-value">${escapeHtml(formatRupiah(summary.average_value))}</strong>
              </div>
              <div class="kpi-card">
                <span class="kpi-label">Transaksi Tertinggi</span>
                <strong class="kpi-value">${escapeHtml(formatRupiah(summary.highest_value))}</strong>
              </div>
              <div class="kpi-card">
                <span class="kpi-label">Transaksi Terendah</span>
                <strong class="kpi-value">${escapeHtml(formatRupiah(summary.lowest_value))}</strong>
              </div>
            </div>
          `
              : ''
          }
        </div>
      `
      : '';

    const statisticsSection = statistics
      ? `
        <div class="section">
          <div class="section-title">Perbandingan Statistik Periode</div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Metrik</th>
                <th class="num">Periode Sekarang</th>
                <th class="num">Periode Sebelumnya</th>
                <th class="num">Perubahan Nilai</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Jumlah Transaksi</strong></td>
                <td class="num">${Number(statistics.current_period?.total_transactions ?? 0).toLocaleString('id-ID')} transaksi</td>
                <td class="num">${Number(statistics.previous_period?.total_transactions ?? 0).toLocaleString('id-ID')} transaksi</td>
                <td class="num" rowspan="2" style="vertical-align: middle;">
                  <span class="change-pill">${escapeHtml(pctChange)}</span>
                </td>
              </tr>
              <tr>
                <td><strong>Total Nilai Transaksi</strong></td>
                <td class="num"><strong>${escapeHtml(formatRupiah(statistics.current_period?.total_value))}</strong></td>
                <td class="num">${escapeHtml(formatRupiah(statistics.previous_period?.total_value))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      `
      : '';

    const transactionRows = transactions
      .map(
        (trx, idx) => `
        <tr>
          <td class="center">${idx + 1}</td>
          <td class="mono">${escapeHtml(trx.transaction_code)}</td>
          <td>${escapeHtml(trx.user?.name || '-')}</td>
          <td class="center"><span class="pill">${escapeHtml(trx.type)}</span></td>
          <td class="center">${escapeHtml(trx.status)}</td>
          <td class="num">${escapeHtml(formatRupiah(trx.total))}</td>
          <td>${escapeHtml(formatDate(trx.created_at))}</td>
        </tr>
      `
      )
      .join('');

    const transactionsSection = `
      <div class="section">
        <div class="section-title">Detail Transaksi</div>
        ${
          transactions.length === 0
            ? `<div class="empty-note">${
                mode === 'period' && view === 'summary'
                  ? 'Laporan dicetak dalam mode <strong>Summary</strong>. Pilih tampilan <strong>Detail</strong> pada filter laporan untuk menampilkan daftar rincian transaksi.'
                  : 'Tidak ada data transaksi pada periode yang dipilih.'
              }</div>`
            : `
              <table class="data-table">
                <thead>
                  <tr>
                    <th class="center" style="width: 36px;">No</th>
                    <th>Kode Transaksi</th>
                    <th>Petugas</th>
                    <th class="center">Tipe</th>
                    <th class="center">Status</th>
                    <th class="num">Total</th>
                    <th>Tanggal</th>
                  </tr>
                </thead>
                <tbody>
                  ${transactionRows}
                </tbody>
              </table>
            `
        }
      </div>
    `;

    const productDetailRows =
      mode === 'period' && view === 'detail' && transactions.length > 0
        ? transactions
            .flatMap((trx) =>
              (trx.details || []).map(
                (d) => `
                <tr>
                  <td class="mono">${escapeHtml(trx.transaction_code)}</td>
                  <td>${escapeHtml(d.product?.name || `Product #${d.product_id}`)}</td>
                  <td class="mono">${escapeHtml(d.product?.sku || '-')}</td>
                  <td class="num">${Number(d.quantity ?? 0).toLocaleString('id-ID')}</td>
                  <td class="num">${escapeHtml(formatRupiah(d.price))}</td>
                  <td class="num">${escapeHtml(formatRupiah(d.subtotal))}</td>
                </tr>
              `
              )
            )
            .join('')
        : '';

    const productDetailSection = productDetailRows
      ? `
        <div class="section">
          <div class="section-title">Rincian Item Produk</div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Kode Transaksi</th>
                <th>Nama Produk</th>
                <th>SKU</th>
                <th class="num">Qty</th>
                <th class="num">Harga Satuan</th>
                <th class="num">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${productDetailRows}
            </tbody>
          </table>
        </div>
      `
      : '';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="id">
        <head>
          <meta charset="UTF-8" />
          <title>Laporan Inventory Stock Management</title>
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
            .doc-header {
              display: flex;
              justify-content: space-between;
              align-items: flex-start;
              gap: 16px;
              padding-bottom: 14px;
              margin-bottom: 18px;
              border-bottom: 2px solid #0f172a;
            }
            .doc-brand {
              font-size: 10px;
              font-weight: 700;
              letter-spacing: 0.08em;
              text-transform: uppercase;
              color: #475569;
              margin-bottom: 4px;
            }
            .doc-title {
              font-size: 20px;
              font-weight: 700;
              margin: 0 0 6px;
              color: #0f172a;
            }
            .doc-meta-list {
              font-size: 11.5px;
              color: #334155;
            }
            .doc-meta-list span {
              display: inline-block;
              margin-right: 14px;
            }
            .doc-badge-box {
              text-align: right;
              border: 1px solid #cbd5e1;
              background: #f8fafc;
              border-radius: 6px;
              padding: 8px 12px;
              min-width: 170px;
            }
            .doc-badge-title {
              font-size: 10px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.06em;
              color: #0f172a;
              margin-bottom: 2px;
            }
            .doc-badge-sub {
              font-size: 10.5px;
              color: #475569;
            }
            .section {
              margin-bottom: 18px;
              break-inside: avoid;
            }
            .section-title {
              font-size: 12.5px;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              color: #1e293b;
              margin-bottom: 8px;
              padding-bottom: 4px;
              border-bottom: 1px solid #e2e8f0;
            }
            .kpi-grid-4 {
              display: grid;
              grid-template-columns: repeat(4, minmax(0, 1fr));
              gap: 8px;
              margin-bottom: 8px;
            }
            .kpi-grid-3 {
              display: grid;
              grid-template-columns: repeat(3, minmax(0, 1fr));
              gap: 8px;
            }
            .kpi-card {
              border: 1px solid #cbd5e1;
              border-radius: 6px;
              padding: 9px 11px;
              background: #ffffff;
            }
            .kpi-card.highlight {
              background: #f8fafc;
              border-color: #94a3b8;
            }
            .kpi-label {
              display: block;
              font-size: 10.5px;
              color: #475569;
              margin-bottom: 4px;
            }
            .kpi-value {
              display: block;
              font-size: 13.5px;
              font-weight: 700;
              color: #0f172a;
              white-space: nowrap;
              font-variant-numeric: tabular-nums;
            }
            .text-in {
              color: #15803d;
            }
            .text-out {
              color: #b91c1c;
            }
            .data-table {
              width: 100%;
              border-collapse: collapse;
            }
            .data-table th,
            .data-table td {
              border: 1px solid #cbd5e1;
              padding: 7px 9px;
              text-align: left;
              font-size: 11px;
              vertical-align: top;
            }
            .data-table th {
              background: #f1f5f9;
              font-weight: 700;
              color: #1e293b;
            }
            .data-table tr {
              break-inside: avoid;
            }
            .num {
              text-align: right !important;
              white-space: nowrap;
              font-variant-numeric: tabular-nums;
            }
            .center {
              text-align: center !important;
            }
            .mono {
              font-family: Consolas, 'Courier New', monospace;
              font-size: 10.5px;
            }
            .pill,
            .change-pill {
              display: inline-block;
              padding: 2px 8px;
              border-radius: 999px;
              border: 1px solid #94a3b8;
              background: #f8fafc;
              font-size: 10px;
              font-weight: 700;
            }
            .empty-note {
              border: 1px dashed #cbd5e1;
              background: #f8fafc;
              border-radius: 6px;
              padding: 10px 12px;
              color: #475569;
              font-size: 11px;
            }
            .doc-footer {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-top: 24px;
              padding-top: 10px;
              border-top: 1px solid #cbd5e1;
              font-size: 10.5px;
              color: #64748b;
            }
          </style>
        </head>
        <body>
          <div class="doc-header">
            <div>
              <div class="doc-brand">Inventory Stock Management</div>
              <h1 class="doc-title">Laporan Operasional Inventory</h1>
              <div class="doc-meta-list">
                <span>${periodText}</span>
                ${
                  mode === 'period'
                    ? `<span>• Tipe: <strong>${filterTypeText}</strong></span>
                       <span>• Tampilan: <strong>${viewText}</strong></span>`
                    : ''
                }
              </div>
            </div>
            <div class="doc-badge-box">
              <div class="doc-badge-title">Dokumen Laporan</div>
              <div class="doc-badge-sub">Dicetak: ${escapeHtml(printedAt)}</div>
            </div>
          </div>

          ${summarySection}
          ${statisticsSection}
          ${transactionsSection}
          ${productDetailSection}

          <div class="doc-footer">
            <span>Inventory Stock Management • Sistem Manajemen Stok</span>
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

  return (
    <>
      <PageTitle
        title="Reports"
        subtitle="Pratinjau laporan operasional, cetak dokumen, dan export PDF / Excel."
        action={
          <div className="actions">
            <button onClick={load} disabled={loading}>
              <Icon name="refresh" size={14} />
              <span>{loading ? 'Memuat...' : 'Refresh'}</span>
            </button>

            <button
              className="primary"
              onClick={printReport}
              disabled={!report}
            >
              <Icon name="printer" size={14} />
              <span>Print</span>
            </button>

            <button
              onClick={() => exportReport('pdf')}
              disabled={!report || mode !== 'period'}
            >
              <Icon name="filePdf" size={14} />
              <span>Export PDF</span>
            </button>

            <button
              onClick={() => exportReport('excel')}
              disabled={!report || mode !== 'period'}
            >
              <Icon name="fileExcel" size={14} />
              <span>Export Excel</span>
            </button>
          </div>
        }
      />

      {error && <Alert>{error}</Alert>}

      <section className="card report-filter">
        <h3>Filter Laporan</h3>

        <div className="filter-grid">
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setError('');
            }}
          >
            <option value="period">Laporan Periode</option>
            <option value="daily">Laporan Harian</option>
          </select>

          {mode === 'daily' ? (
            <label>
              <span>Tanggal</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          ) : (
            <>
              <label>
                <span>Dari</span>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </label>

              <label>
                <span>Sampai</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </label>

              <select value={view} onChange={(e) => setView(e.target.value)}>
                <option value="summary">Summary</option>
                <option value="detail">Detail</option>
              </select>

              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Semua tipe</option>
                <option value="IN">IN</option>
                <option value="OUT">OUT</option>
              </select>
            </>
          )}

          <button className="primary" onClick={load} disabled={loading}>
            {loading ? 'Sedang memuat...' : 'Tampilkan Laporan'}
          </button>
        </div>
      </section>

      {loading ? (
        <section className="card">
          <p className="muted-text">Sedang memuat preview laporan...</p>
        </section>
      ) : report ? (
        <section className="report-preview" id="report-print-area">
          <div className="card">
            <div className="report-header">
              <div>
                <h2>Laporan Inventory</h2>

                <p>
                  {mode === 'daily'
                    ? `Tanggal: ${report.date}`
                    : `Periode: ${report.date_from} s/d ${report.date_to}`}
                </p>

                {mode === 'period' && (
                  <>
                    <p>
                      Tipe:{' '}
                      {report.filter?.type === 'all'
                        ? 'Semua'
                        : report.filter?.type || 'Semua'}
                    </p>

                    <p>
                      Tampilan: {view === 'summary' ? 'Summary' : 'Detail'}
                    </p>
                  </>
                )}
              </div>

              <div className="report-status">Preview</div>
            </div>

            {summary && (
              <>
                <h3>Ringkasan</h3>

                <div className="stats-grid">
                  <Stat
                    title="Total Transaksi"
                    value={summary.total_transactions}
                  />
                  <Stat title="Total IN" value={summary.total_in} />
                  <Stat title="Total OUT" value={summary.total_out} />
                  <Stat
                    title="Total Nilai"
                    value={formatRupiah(summary.total_value)}
                  />

                  {mode === 'period' && (
                    <>
                      <Stat
                        title="Rata-rata"
                        value={formatRupiah(summary.average_value)}
                      />
                      <Stat
                        title="Nilai Tertinggi"
                        value={formatRupiah(summary.highest_value)}
                      />
                      <Stat
                        title="Nilai Terendah"
                        value={formatRupiah(summary.lowest_value)}
                      />
                    </>
                  )}
                </div>
              </>
            )}

            {statistics && (
              <div className="card report-statistics">
                <h3>Statistik Periode</h3>

                <div className="stats-grid">
                  <Stat
                    title="Transaksi Periode Sekarang"
                    value={statistics.current_period?.total_transactions}
                  />
                  <Stat
                    title="Nilai Periode Sekarang"
                    value={formatRupiah(statistics.current_period?.total_value)}
                  />
                  <Stat
                    title="Transaksi Periode Sebelumnya"
                    value={statistics.previous_period?.total_transactions}
                  />
                  <Stat
                    title="Nilai Periode Sebelumnya"
                    value={formatRupiah(
                      statistics.previous_period?.total_value
                    )}
                  />
                  <Stat
                    title="Perubahan Nilai"
                    value={
                      statistics.percentage_change === null ||
                      statistics.percentage_change === undefined
                        ? 'N/A'
                        : `${Number(
                            statistics.percentage_change
                          ).toLocaleString('id-ID', {
                            maximumFractionDigits: 2,
                          })}%`
                    }
                  />
                </div>
              </div>
            )}

            <h3>Detail Transaksi</h3>

            {transactions.length === 0 ? (
              <p className="muted-text">Tidak ada transaksi pada laporan ini.</p>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Kode</th>
                      <th>User</th>
                      <th>Tipe</th>
                      <th>Status</th>
                      <th>Total</th>
                      <th>Tanggal</th>
                    </tr>
                  </thead>

                  <tbody>
                    {transactions.map((transaction, idx) => (
                      <tr key={transaction.id}>
                        <td className="mono col-no">{idx + 1}</td>
                        <td className="mono col-primary">
                          {transaction.transaction_code}
                        </td>
                        <td data-label="User">
                          {transaction.user?.name || '-'}
                        </td>
                        <td data-label="Tipe">
                          <span
                            className={`badge ${transaction.type?.toLowerCase()}`}
                          >
                            {transaction.type}
                          </span>
                        </td>
                        <td data-label="Status">
                          <span className={`badge ${transaction.status}`}>
                            {transaction.status}
                          </span>
                        </td>
                        <td className="num" data-label="Total">
                          {formatRupiah(transaction.total)}
                        </td>
                        <td data-label="Tanggal">
                          {formatDate(transaction.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {mode === 'period' &&
              view === 'detail' &&
              transactions.length > 0 && (
                <>
                  <h3>Detail Product</h3>

                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Transaksi</th>
                          <th>Product</th>
                          <th>SKU</th>
                          <th>Qty</th>
                          <th>Harga</th>
                          <th>Subtotal</th>
                        </tr>
                      </thead>

                      <tbody>
                        {transactions.flatMap((transaction) =>
                          (transaction.details || []).map((detail) => (
                            <tr key={`${transaction.id}-${detail.id}`}>
                              <td className="mono col-primary">
                                {transaction.transaction_code}
                              </td>
                              <td data-label="Product">
                                {detail.product?.name ||
                                  `Product #${detail.product_id}`}
                              </td>
                              <td className="mono" data-label="SKU">
                                {detail.product?.sku || '-'}
                              </td>
                              <td className="num" data-label="Qty">
                                {detail.quantity}
                              </td>
                              <td className="num" data-label="Harga">
                                {formatRupiah(detail.price)}
                              </td>
                              <td className="num" data-label="Subtotal">
                                {formatRupiah(detail.subtotal)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

            <div className="report-footer">
              <span>Inventory Stock Management</span>
              <span>Preview laporan</span>
            </div>
          </div>
        </section>
      ) : (
        <section className="card">
          <p className="muted-text">
            Silakan pilih parameter laporan lalu klik{' '}
            <strong>Tampilkan Laporan</strong>.
          </p>
        </section>
      )}
    </>
  );
}