import { api } from '../lib/apiClient.js';
import type { BudgetData } from '../lib/apiClient.js';
import { parseAmount, formatAmount, initAmountInput } from './format.js';

const FIELDS = [
  'income',
  'expenseSri',
  'expenseInsurance',
  'expenseHousing',
  'expenseLiving',
  'expenseEmergency',
] as const;

type BudgetField = (typeof FIELDS)[number];

function getInput(name: BudgetField): HTMLInputElement | null {
  return document.getElementById(`budget-${name}`) as HTMLInputElement | null;
}

function getShockDisplay(): HTMLElement | null {
  return document.getElementById('shock-fund-value');
}

function computeShock(): number {
  const vals = FIELDS.map((f) => parseAmount(getInput(f)?.value ?? ''));
  return vals[0] - vals.slice(1).reduce((a, b) => a + b, 0);
}

function updateShockDisplay(): void {
  const el = getShockDisplay();
  if (!el) return;
  const shock = computeShock();
  el.textContent = `$${formatAmount(Math.abs(shock))}`;
  el.className = shock >= 0
    ? 'text-2xl font-bold text-indigo-700'
    : 'text-2xl font-bold text-red-600';
}

export function populateBudgetForm(data: BudgetData): void {
  for (const field of FIELDS) {
    const input = getInput(field);
    if (input) initAmountInput(input, data[field] ?? 0);
  }
  updateShockDisplay();
}

export function initBudgetForm(): void {
  for (const field of FIELDS) {
    const input = getInput(field);
    if (input) {
      // Update shock fund while typing (raw value) and after blur (formatted)
      input.addEventListener('input', updateShockDisplay);
      input.addEventListener('formatted-value-changed', updateShockDisplay);
      initAmountInput(input, 0);
    }
  }

  const saveBtn = document.getElementById('budget-save-btn');
  const statusEl = document.getElementById('budget-status');
  if (!saveBtn || !statusEl) return;

  saveBtn.addEventListener('click', async () => {
    const body: Record<string, number> = {};
    for (const field of FIELDS) {
      body[field] = parseAmount(getInput(field)?.value ?? '');
    }

    saveBtn.setAttribute('disabled', 'true');
    statusEl.textContent = 'Guardando…';
    statusEl.className = 'text-sm text-gray-500';

    try {
      await api.updateBudget(body);
      statusEl.textContent = 'Presupuesto guardado';
      statusEl.className = 'text-sm text-green-600';
      updateShockDisplay();
    } catch {
      statusEl.textContent = 'Error al guardar. Intente de nuevo.';
      statusEl.className = 'text-sm text-red-600';
    } finally {
      saveBtn.removeAttribute('disabled');
      setTimeout(() => { statusEl.textContent = ''; }, 3000);
    }
  });
}
