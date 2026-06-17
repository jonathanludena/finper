import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend,
} from 'chart.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  Legend,
);

let chartInstance: Chart | null = null;

export function renderDebtChart(canvas: HTMLCanvasElement, chartData: number[]): void {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }

  const labels = chartData.map((_, i) => (i === 0 ? 'Inicio' : `Mes ${i}`));

  chartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Saldo Restante ($)',
          data: chartData,
          borderColor: 'rgb(79, 70, 229)',
          backgroundColor: 'rgba(79, 70, 229, 0.08)',
          borderWidth: 2,
          pointRadius: chartData.length > 60 ? 0 : 3,
          pointHoverRadius: 4,
          fill: true,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: 'index',
        intersect: false,
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => ` $${Number(ctx.parsed.y).toLocaleString('es-EC', { minimumFractionDigits: 2 })}`,
          },
        },
      },
      scales: {
        x: {
          ticks: {
            maxTicksLimit: 12,
            color: '#9ca3af',
            font: { size: 11 },
          },
          grid: { color: '#f3f4f6' },
        },
        y: {
          ticks: {
            color: '#9ca3af',
            font: { size: 11 },
            callback: (v) => `$${Number(v).toLocaleString('es-EC', { maximumFractionDigits: 0 })}`,
          },
          grid: { color: '#f3f4f6' },
        },
      },
    },
  });
}

export function destroyChart(): void {
  if (chartInstance) {
    chartInstance.destroy();
    chartInstance = null;
  }
}
