import { api } from '../lib/apiClient.js';
import type { DebtData } from '../lib/apiClient.js';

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

  const cell = (field: keyof Omit<DebtData, 'id' | 'displayOrder'>, type = 'text') => {
    const td = document.createElement('td');
    td.className = 'px-4 py-2';
    const input = document.createElement('input');
    input.type = type;
    input.value = type === 'number' ? String((debt as Record<string, unknown>)[field]) : String((debt as Record<string, unknown>)[field]);
    input.className =
      'w-full bg-transparent border-b border-transparent hover:border-indigo-300 focus:border-indigo-500 focus:outline-none text-sm py-1 text-gray-700';
    input.dataset.field = field;
    if (type === 'number') {
      input.step = '0.01';
      input.min = '0';
    }
    td.appendChild(input);
    return { td, input };
  };

  const nameCell = cell('name');
  const balanceCell = cell('balance', 'number');
  const rateCell = cell('annualRate', 'number');
  const minCell = cell('minimumPayment', 'number');

  // Delete button
  const actionTd = document.createElement('td');
  actionTd.className = 'px-4 py-2 text-center';
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className =
    'text-red-500 hover:text-red-700 text-sm font-medium transition-colors';
  deleteBtn.textContent = 'Eliminar';
  actionTd.appendChild(deleteBtn);

  tr.appendChild(nameCell.td);
  tr.appendChild(balanceCell.td);
  tr.appendChild(rateCell.td);
  tr.appendChild(minCell.td);
  tr.appendChild(actionTd);

  // Auto-save on blur for each editable input
  const inputs = [nameCell.input, balanceCell.input, rateCell.input, minCell.input];
  for (const input of inputs) {
    input.addEventListener('blur', async () => {
      const updateBody: Partial<Omit<DebtData, 'id'>> = {
        name: nameCell.input.value.trim() || 'Sin nombre',
        balance: parseFloat(balanceCell.input.value) || 0,
        annualRate: parseFloat(rateCell.input.value) || 0,
        minimumPayment: parseFloat(minCell.input.value) || 0,
      };
      try {
        await api.updateDebt(debt.id, updateBody);
      } catch {
        // Silently ignore — user can retry by editing again
      }
    });
  }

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
