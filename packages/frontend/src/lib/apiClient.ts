const BASE = `${import.meta.env.PUBLIC_API_URL ?? 'http://localhost:3000'}/api`;

// ---- Response shapes (mirroring backend camelCase output) ----

export interface BudgetData {
  id: number;
  income: number;
  expenseSri: number;
  expenseInsurance: number;
  expenseHousing: number;
  expenseLiving: number;
  expenseEmergency: number;
  planStartDate?: string;
  updatedAt: string;
  shockFund: number;
  debts: DebtData[];
}

export interface DebtData {
  id: number;
  name: string;
  balance: number;
  annualRate: number;
  minimumPayment: number;
  displayOrder: number;
}

export interface SimulationMonth {
  monthNumber: number;
  actionLabel: string;
  totalPaid: number;
  remainingBalance: number;
}

export interface SimulationData {
  id: number;
  strategy: string;
  converged: boolean;
  monthsToFreedom: number;
  totalInitialDebt: number;
  totalInterest: number;
  months: SimulationMonth[];
  chartData: number[];
}

export interface ApiErrorData {
  converged?: boolean;
  error?: string;
  warning?: string;
  message?: string;
  required_minimum?: number;
  available?: number;
  // Present when warning === 'CAP_REACHED' — partial simulation data
  id?: number;
  strategy?: string;
  monthsToFreedom?: number;
  totalInitialDebt?: number;
  totalInterest?: number;
  months?: SimulationMonth[];
  chartData?: number[];
}

// ---- Typed fetch helpers ----

async function json<T>(res: Response): Promise<T> {
  return res.json() as Promise<T>;
}

async function jsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json();
  if (!res.ok) throw data as ApiErrorData;
  return data as T;
}

export const api = {
  getBudget: (): Promise<BudgetData> =>
    fetch(`${BASE}/budget`).then((r) => json<BudgetData>(r)),

  updateBudget: (body: Partial<Omit<BudgetData, 'id' | 'updatedAt' | 'shockFund' | 'debts'>> & { planStartDate?: string }): Promise<BudgetData> =>
    fetch(`${BASE}/budget`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => json<BudgetData>(r)),

  createDebt: (body: Omit<DebtData, 'id'>): Promise<DebtData> =>
    fetch(`${BASE}/debts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => json<DebtData>(r)),

  updateDebt: (id: number, body: Partial<Omit<DebtData, 'id'>>): Promise<DebtData> =>
    fetch(`${BASE}/debts/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).then((r) => json<DebtData>(r)),

  deleteDebt: (id: number): Promise<void> =>
    fetch(`${BASE}/debts/${id}`, { method: 'DELETE' }).then(() => undefined),

  simulate: (strategy: 'snowball' | 'avalanche'): Promise<SimulationData> =>
    fetch(`${BASE}/simulate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ strategy }),
    }).then((r) => jsonOrThrow<SimulationData>(r)),

  getLatestSimulation: (): Promise<SimulationData | null> =>
    fetch(`${BASE}/simulate/latest`).then((r) => (r.ok ? json<SimulationData>(r) : null)),
};
