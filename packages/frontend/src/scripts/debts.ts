import { api } from '../lib/apiClient.js';
import type { DebtData } from '../lib/apiClient.js';
import { parseAmount, formatAmount, formatPercent, addFormatBehavior } from './format.js';

function confirmDelete(debtName: string): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = document.getElementById('delete-modal');
    const msg = document.getElementById('delete-modal-msg');
    const confirmBtn = document.getElementById('delete-modal-confirm');
    const cancelBtn = document.getElementById('delete-modal-cancel');
    if (!modal || !confirmBtn || !cancelBtn) { resolve(false); return; }

    if (msg) msg.textContent = `¿Eliminar "${debtName}"? Esta acción no se puede deshacer.`;
    modal.classList.remove('hidden');

    const cleanup = () => modal.classList.add('hidden');
    const onConfirm = () => { cleanup(); resolve(true); };
    const onCancel = () => { cleanup(); resolve(false); };
    const onBackdrop = (e: MouseEvent) => { if (e.target === modal) onCancel(); };

    confirmBtn.addEventListener('click', onConfirm, { once: true });
    cancelBtn.addEventListener('click', onCancel, { once: true });
    modal.addEventListener('click', onBackdrop, { once: true });
  });
}

function buildDebtRow(debt: DebtData): HTMLTableRowElement {
  const tr = document.createElement('tr');
  tr.dataset.id = String(debt.id);
  tr.className = 'border-b border-gray-100 hover:bg-gray-50 transition-colors';

  const inputClass =
    'w-full bg-transparent border-b border-transparent hover:border-indigo-300 focus:border-indigo-500 focus:outline-none text-sm py-1 text-gray-700';

  const makeTextInput = (value: string): HTMLInputElement => {
    const input = document.createElement('input');
    input.type = 'text';
    input.value = value;
    input.className = inputClass;
    return input;
  };

  const makeAmountInput = (value: number, type: 'amount' | 'percent' = 'amount'): HTMLInputElement => {
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    const format = type === 'percent' ? formatPercent : formatAmount;
    input.value = value > 0 ? format(value) : '';
    input.className = inputClass + ' text-right';
    addFormatBehavior(input, type);
    return input;
  };

  const makeTd = (input: HTMLInputElement): HTMLTableCellElement => {
    const td = document.createElement('td');
    td.className = 'px-4 py-2';
    td.appendChild(input);
    return td;
  };

  const nameInput = makeTextInput(debt.name);
  const balanceInput = makeAmountInput(debt.balance, 'amount');
  const rateInput = makeAmountInput(debt.annualRate, 'percent');
  const minInput = makeAmountInput(debt.minimumPayment, 'amount');

  // Delete button
  const actionTd = document.createElement('td');
  actionTd.className = 'px-4 py-2 text-center';
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'text-red-500 hover:text-red-700 text-sm font-medium transition-colors';
  deleteBtn.textContent = 'Eliminar';
  actionTd.appendChild(deleteBtn);

  tr.appendChild(makeTd(nameInput));
  tr.appendChild(makeTd(balanceInput));
  tr.appendChild(makeTd(rateInput));
  tr.appendChild(makeTd(minInput));
  tr.appendChild(actionTd);

  // Auto-save on blur — wait for format behavior to run first (formatted-value-changed fires after blur)
  const saveOnChange = async () => {
    const updateBody: Partial<Omit<DebtData, 'id'>> = {
      name: nameInput.value.trim() || 'Sin nombre',
      balance: parseAmount(balanceInput.value),
      annualRate: parseAmount(rateInput.value),
      minimumPayment: parseAmount(minInput.value),
    };
    try {
      await api.updateDebt(debt.id, updateBody);
    } catch {
      // Silently ignore — user can retry by editing again
    }
  };

  nameInput.addEventListener('blur', saveOnChange);
  // For numeric inputs, save after formatting is applied (event fires after blur)
  balanceInput.addEventListener('formatted-value-changed', saveOnChange);
  rateInput.addEventListener('formatted-value-changed', saveOnChange);
  minInput.addEventListener('formatted-value-changed', saveOnChange);

  // Delete
  deleteBtn.addEventListener('click', async () => {
    const confirmed = await confirmDelete(debt.name);
    if (!confirmed) return;
    try {
      await api.deleteDebt(debt.id);
      tr.remove();
    } catch {
      alert('Error al eliminar. Intente de nuevo.');
    }
  });

  return tr;
}

function getTableBody(): HTMLTableSectionElement | null {
  return document.getElementById('debts-tbody') as HTMLTableSectionElement | null;
}

export function populateDebtTable(debts: DebtData[]): void {
  const tbody = getTableBody();
  if (!tbody) return;
  tbody.innerHTML = '';
  for (const debt of debts) {
    tbody.appendChild(buildDebtRow(debt));
  }
}

export function initDebtTable(): void {
  const addBtn = document.getElementById('debt-add-btn');
  if (!addBtn) return;

  addBtn.addEventListener('click', async () => {
    addBtn.setAttribute('disabled', 'true');
    try {
      const debt = await api.createDebt({
        name: 'Nueva tarjeta',
        balance: 0,
        annualRate: 0,
        minimumPayment: 0,
        displayOrder: 0,
      });
      const tbody = getTableBody();
      if (tbody) tbody.appendChild(buildDebtRow(debt));
    } catch {
      alert('Error al agregar deuda. Intente de nuevo.');
    } finally {
      addBtn.removeAttribute('disabled');
    }
  });
}
