import { api } from '../lib/apiClient.js';
import type { SimulationData, ApiErrorData, SimulationMonth } from '../lib/apiClient.js';
import { renderDebtChart } from './chart.js';
import { formatAmount } from './format.js';

// ── Module state ─────────────────────────────────────────────────────────────

let planStartDate = '';
let currentSimData: SimulationData | null = null;

export function setPlanStartDate(date: string): void {
  planStartDate = date;
  // Re-render dates if a simulation is already loaded
  if (currentSimData) rerenderDates();
}

// ── Formatting helpers ────────────────────────────────────────────────────────

function fmt(n: number): string {
  return `$${formatAmount(n)}`;
}

/** Convert month number (1-based) to a real calendar label using planStartDate. */
function monthLabel(monthNum: number): string {
  if (!planStartDate) return String(monthNum);
  const [y, m] = planStartDate.split('-').map(Number);
  const date = new Date(y, m - 1 + (monthNum - 1));
  return date.toLocaleDateString('es-EC', { month: 'short', year: 'numeric' });
}

// ── Action label renderer ─────────────────────────────────────────────────────

const ROW_COLORS = [
  'text-indigo-600',
  'text-emerald-600',
  'text-violet-600',
  'text-amber-600',
  'text-rose-600',
  'text-sky-600',
];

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

// ── Mark-as-paid (localStorage) ───────────────────────────────────────────────

function paidKey(simId: number): string {
  return `finper-paid-${simId}`;
}

function loadPaid(simId: number): Set<number> {
  try {
    const raw = localStorage.getItem(paidKey(simId));
    return raw ? new Set(JSON.parse(raw) as number[]) : new Set();
  } catch {
    return new Set();
  }
}

function savePaid(simId: number, paid: Set<number>): void {
  localStorage.setItem(paidKey(simId), JSON.stringify([...paid]));
}

// ── Progress panel ────────────────────────────────────────────────────────────

function updateProgress(months: SimulationMonth[], totalInitialDebt: number, paid: Set<number>): void {
  // Last paid month drives the "current balance"
  let saldoActual = totalInitialDebt;
  const sortedPaid = [...paid].sort((a, b) => a - b);
  if (sortedPaid.length > 0) {
    const last = sortedPaid[sortedPaid.length - 1];
    const row = months.find((mo) => mo.monthNumber === last);
    if (row) saldoActual = row.remainingBalance;
  }

  const reduced = Math.max(0, totalInitialDebt - saldoActual);
  const pct = totalInitialDebt > 0 ? Math.min(100, (reduced / totalInitialDebt) * 100) : 0;

  const el = (id: string) => document.getElementById(id);
  const initial = el('prog-initial');
  const reducedEl = el('prog-reduced');
  const remaining = el('prog-remaining');
  const pctEl = el('prog-pct');
  const bar = el('prog-bar') as HTMLElement | null;

  if (initial) initial.textContent = fmt(totalInitialDebt);
  if (reducedEl) reducedEl.textContent = fmt(reduced);
  if (remaining) remaining.textContent = fmt(saldoActual);
  if (pctEl) pctEl.textContent = `${pct.toFixed(0)}%`;
  if (bar) bar.style.width = `${pct}%`;
}

// ── Schedule table row ────────────────────────────────────────────────────────

function buildRow(
  month: SimulationMonth,
  simId: number,
  paid: Set<number>,
  months: SimulationMonth[],
  totalInitialDebt: number,
): HTMLTableRowElement {
  const isPaid = paid.has(month.monthNumber);
  const tr = document.createElement('tr');
  tr.dataset.month = String(month.monthNumber);
  tr.className = [
    'border-b border-gray-50 text-sm transition-colors',
    isPaid ? 'bg-emerald-50 opacity-70' : 'hover:bg-gray-50',
  ].join(' ');

  // Checkbox cell
  const checkTd = document.createElement('td');
  checkTd.className = 'px-3 py-2 text-center';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = isPaid;
  checkbox.className = 'w-4 h-4 rounded accent-emerald-500 cursor-pointer';
  checkbox.title = isPaid ? 'Marcar como no pagado' : 'Marcar como pagado';
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) {
      paid.add(month.monthNumber);
    } else {
      paid.delete(month.monthNumber);
    }
    savePaid(simId, paid);
    updateProgress(months, totalInitialDebt, paid);

    // Update row styling
    tr.className = [
      'border-b border-gray-50 text-sm transition-colors',
      checkbox.checked ? 'bg-emerald-50 opacity-70' : 'hover:bg-gray-50',
    ].join(' ');
  });
  checkTd.appendChild(checkbox);

  // Month cell (number + real date)
  const label = monthLabel(month.monthNumber);
  const showDate = planStartDate && label !== String(month.monthNumber);
  const monthHtml = showDate
    ? `<div class="font-medium text-gray-700">${label}</div><div class="text-xs text-gray-400">Mes ${month.monthNumber}</div>`
    : `<span class="text-gray-600">${month.monthNumber}</span>`;

  tr.innerHTML = ''; // clear before appending
  tr.appendChild(checkTd);

  const monthTd = document.createElement('td');
  monthTd.className = 'px-4 py-2 text-center';
  monthTd.innerHTML = monthHtml;

  const actionTd = document.createElement('td');
  actionTd.className = 'px-4 py-2';
  actionTd.innerHTML = renderActionLabel(month.actionLabel);

  const paidTd = document.createElement('td');
  paidTd.className = 'px-4 py-2 text-right text-indigo-700 font-medium tabular-nums';
  paidTd.textContent = fmt(month.totalPaid);

  const remainTd = document.createElement('td');
  remainTd.className = 'px-4 py-2 text-right text-gray-600 tabular-nums';
  remainTd.textContent = fmt(month.remainingBalance);

  tr.appendChild(monthTd);
  tr.appendChild(actionTd);
  tr.appendChild(paidTd);
  tr.appendChild(remainTd);

  return tr;
}

// ── Re-render dates only (called when planStartDate changes post-load) ────────

function rerenderDates(): void {
  const tbody = document.getElementById('schedule-tbody');
  if (!tbody || !currentSimData) return;
  tbody.querySelectorAll<HTMLTableRowElement>('tr[data-month]').forEach((tr) => {
    const monthNum = Number(tr.dataset.month);
    const monthTd = tr.children[1] as HTMLTableCellElement;
    const label = monthLabel(monthNum);
    const showDate = planStartDate && label !== String(monthNum);
    monthTd.innerHTML = showDate
      ? `<div class="font-medium text-gray-700">${label}</div><div class="text-xs text-gray-400">Mes ${monthNum}</div>`
      : `<span class="text-gray-600">${monthNum}</span>`;
  });
}

// ── Main show/render ──────────────────────────────────────────────────────────

function showResults(data: SimulationData): void {
  currentSimData = data;
  const panel = document.getElementById('results-panel');
  if (panel) panel.classList.remove('hidden');

  // KPI cards
  const monthsEl = document.getElementById('metric-months');
  const debtEl = document.getElementById('metric-total-debt');
  const interestEl = document.getElementById('metric-interest');
  if (monthsEl) monthsEl.textContent = String(data.monthsToFreedom);
  if (debtEl) debtEl.textContent = fmt(data.totalInitialDebt);
  if (interestEl) interestEl.textContent = fmt(data.totalInterest);

  // Chart
  const canvas = document.getElementById('debt-chart') as HTMLCanvasElement | null;
  if (canvas && data.chartData.length > 0) renderDebtChart(canvas, data.chartData);

  // Progress panel initial state (no months paid yet)
  const paid = loadPaid(data.id);
  updateProgress(data.months, data.totalInitialDebt, paid);

  // Schedule table
  const tbody = document.getElementById('schedule-tbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  for (const month of data.months) {
    tbody.appendChild(buildRow(month, data.id, paid, data.months, data.totalInitialDebt));
  }
}

// ── Public API ────────────────────────────────────────────────────────────────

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
