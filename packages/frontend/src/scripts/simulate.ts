import { api } from '../lib/apiClient.js';
import type { SimulationData, ApiErrorData } from '../lib/apiClient.js';
import { renderDebtChart } from './chart.js';

function fmt(n: number): string {
  return `$${n.toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function showResults(data: SimulationData): void {
  const panel = document.getElementById('results-panel');
  if (panel) panel.classList.remove('hidden');

  // Metrics
  const monthsEl = document.getElementById('metric-months');
  const debtEl = document.getElementById('metric-total-debt');
  const interestEl = document.getElementById('metric-interest');
  if (monthsEl) monthsEl.textContent = String(data.monthsToFreedom);
  if (debtEl) debtEl.textContent = fmt(data.totalInitialDebt);
  if (interestEl) interestEl.textContent = fmt(data.totalInterest);

  // Chart
  const canvas = document.getElementById('debt-chart') as HTMLCanvasElement | null;
  if (canvas && data.chartData.length > 0) {
    renderDebtChart(canvas, data.chartData);
  }

  // Schedule table
  const tbody = document.getElementById('schedule-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  for (const month of data.months) {
    const tr = document.createElement('tr');
    tr.className = 'border-b border-gray-50 hover:bg-gray-50 text-sm';
    tr.innerHTML = `
      <td class="px-4 py-2 text-gray-600">${month.monthNumber}</td>
      <td class="px-4 py-2 text-gray-700">${month.actionLabel}</td>
      <td class="px-4 py-2 text-right text-indigo-700 font-medium">${fmt(month.totalPaid)}</td>
      <td class="px-4 py-2 text-right text-gray-600">${fmt(month.remainingBalance)}</td>
    `;
    tbody.appendChild(tr);
  }
}

export function initSimulator(): void {
  const btn = document.getElementById('simulate-btn');
  const errorEl = document.getElementById('simulate-error');

  if (!btn || !errorEl) return;

  btn.addEventListener('click', async () => {
    const strategySelect = document.getElementById('strategy-select') as HTMLSelectElement | null;
    const strategy = (strategySelect?.value ?? 'snowball') as 'snowball' | 'avalanche';

    btn.setAttribute('disabled', 'true');
    btn.textContent = 'Calculando…';
    errorEl.classList.add('hidden');
    errorEl.textContent = '';

    try {
      const data = await api.simulate(strategy);
      showResults(data);
    } catch (err) {
      const e = err as ApiErrorData;

      // cap_reached: show partial results with a warning banner
      if (e.warning === 'CAP_REACHED' && e.months && e.chartData) {
        showResults({
          id: e.id ?? 0,
          strategy: e.strategy ?? strategy,
          converged: false,
          monthsToFreedom: e.monthsToFreedom ?? 120,
          totalInitialDebt: e.totalInitialDebt ?? 0,
          totalInterest: e.totalInterest ?? 0,
          months: e.months,
          chartData: e.chartData,
        });
        errorEl.textContent =
          'Tu deuda no converge en 120 meses con el plan actual. Se muestran los primeros 120 meses de progreso.';
        errorEl.classList.remove('hidden');
        return;
      }

      let msg = 'Ocurrió un error al calcular. Intente de nuevo.';
      if (e.error === 'INSUFFICIENT_SHOCK_FUND') {
        const req = e.required_minimum != null ? fmt(e.required_minimum) : '—';
        const avail = e.available != null ? fmt(e.available) : '—';
        msg = `Fondo de choque insuficiente. Mínimo requerido: ${req} | Disponible: ${avail}.`;
      } else if (e.error === 'NO_DEBTS') {
        msg = 'No hay deudas registradas. Agrega al menos una tarjeta.';
      } else if (e.message) {
        msg = e.message;
      }
      errorEl.textContent = msg;
      errorEl.classList.remove('hidden');
    } finally {
      btn.removeAttribute('disabled');
      btn.textContent = 'Calcular Plan de Amortización';
    }
  });
}

export async function loadLatestSimulation(): Promise<void> {
  const data = await api.getLatestSimulation();
  if (data) showResults(data);
}
