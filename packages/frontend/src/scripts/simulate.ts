import { api } from '../lib/apiClient.js';
import type { SimulationData, ApiErrorData } from '../lib/apiClient.js';
import { renderDebtChart } from './chart.js';
import { formatAmount } from './format.js';

function fmt(n: number): string {
  return `$${formatAmount(n)}`;
}

const ROW_COLORS = [
  'text-indigo-600',
  'text-emerald-600',
  'text-violet-600',
  'text-amber-600',
  'text-rose-600',
  'text-sky-600',
];

/** Parse "Pay $X to Name, Pay $Y to Other" into styled HTML. */
function renderActionLabel(label: string): string {
  const entries: Array<{ name: string; amount: number }> = [];
  const re = /Pay \$([0-9.]+) to (.+?)(?=,\s*Pay |$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(label)) !== null) {
    entries.push({ amount: parseFloat(m[1]), name: m[2].trim() });
  }

  if (entries.length === 0) return label;

  if (entries.length === 1) {
    const color = ROW_COLORS[0];
    return `<span class="text-gray-600">${entries[0].name}</span>&nbsp;<span class="font-semibold ${color} tabular-nums">${fmt(entries[0].amount)}</span>`;
  }

  const items = entries
    .map(({ name, amount }, i) => {
      const color = ROW_COLORS[i % ROW_COLORS.length];
      return `<li class="flex items-center justify-between gap-3">
        <span class="text-gray-600 text-xs">${name}</span>
        <span class="font-semibold ${color} tabular-nums text-xs whitespace-nowrap">${fmt(amount)}</span>
      </li>`;
    })
    .join('');

  return `<ul class="space-y-0.5 min-w-[160px]">${items}</ul>`;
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
      <td class="px-4 py-2 text-gray-600 text-center">${month.monthNumber}</td>
      <td class="px-4 py-2">${renderActionLabel(month.actionLabel)}</td>
      <td class="px-4 py-2 text-right text-indigo-700 font-medium tabular-nums">${fmt(month.totalPaid)}</td>
      <td class="px-4 py-2 text-right text-gray-600 tabular-nums">${fmt(month.remainingBalance)}</td>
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
