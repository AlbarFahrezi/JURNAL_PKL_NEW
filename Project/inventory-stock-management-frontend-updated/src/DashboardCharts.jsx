import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Doughnut } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

const categoryColors = [
  '#1e40af',
  '#0f766e',
  '#d97706',
  '#b91c1c',
  '#6d28d9',
  '#0369a1',
  '#be185d',
  '#475569',
  '#4d7c0f',
  '#c2410c',
  '#0e7490',
];

const transactionLabels = {
  draft: 'Draft',
  completed: 'Selesai',
  cancelled: 'Dibatalkan',
};

export default function DashboardCharts({
  stockTrend = [],
  categories = [],
  transactions = [],
}) {
  const stockChartData = {
    labels: stockTrend.map((item) => item.date),
    datasets: [
      {
        label: 'Stock In',
        data: stockTrend.map((item) => Number(item.stock_in || 0)),
        borderColor: '#16a34a',
        backgroundColor: 'rgba(22, 163, 74, 0.1)',
        borderWidth: 2,
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Stock Out',
        data: stockTrend.map((item) => Number(item.stock_out || 0)),
        borderColor: '#dc2626',
        backgroundColor: 'rgba(220, 38, 38, 0.06)',
        borderWidth: 2,
        tension: 0.3,
        fill: true,
      },
      {
        label: 'Adjustment',
        data: stockTrend.map((item) => Number(item.adjustment || 0)),
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.06)',
        borderWidth: 2,
        tension: 0.3,
        fill: false,
      },
    ],
  };

  const stockChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      intersect: false,
      mode: 'index',
    },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          precision: 0,
        },
      },
    },
  };

  const categoryChartData = {
    labels: categories.map((item) => item.name),
    datasets: [
      {
        label: 'Jumlah Produk',
        data: categories.map((item) => Number(item.total_products || 0)),
        backgroundColor: categoryColors,
        borderWidth: 1,
        borderColor: 'transparent',
      },
    ],
  };

  const transactionChartData = {
    labels: transactions.map(
      (item) => transactionLabels[item.status] || item.status
    ),
    datasets: [
      {
        label: 'Jumlah Transaksi',
        data: transactions.map((item) => Number(item.total || 0)),
        backgroundColor: ['#d97706', '#16a34a', '#dc2626'],
        borderWidth: 1,
        borderColor: 'transparent',
      },
    ],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '66%',
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 8,
        },
      },
    },
  };

  return (
    <>
      <section className="dashboard-chart-card">
        <div className="dashboard-chart-header">
          <div>
            <h3>Pergerakan Stok</h3>
            <p>Tren transaksi Stock In, Stock Out, dan Adjustment</p>
          </div>
        </div>

        <div className="dashboard-line-chart">
          <Line data={stockChartData} options={stockChartOptions} />
        </div>
      </section>

      <div className="dashboard-chart-grid">
        <section className="dashboard-chart-card">
          <div className="dashboard-chart-header">
            <div>
              <h3>Komposisi Kategori</h3>
              <p>Distribusi jumlah produk pada setiap kategori</p>
            </div>
          </div>

          <div className="dashboard-doughnut-chart">
            <Doughnut data={categoryChartData} options={doughnutOptions} />
          </div>
        </section>

        <section className="dashboard-chart-card">
          <div className="dashboard-chart-header">
            <div>
              <h3>Status Transaksi</h3>
              <p>Proporsi status seluruh transaksi</p>
            </div>
          </div>

          <div className="dashboard-doughnut-chart">
            <Doughnut data={transactionChartData} options={doughnutOptions} />
          </div>
        </section>
      </div>
    </>
  );
}