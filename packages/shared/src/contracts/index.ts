// --- Domain types ---

export interface Debt {
  id?: number;
  name: string;
  balance: number;
  annualRate: number;
  minimumPayment: number;
  displayOrder: number;
}

export interface BudgetConfig {
  income: number;
  expenseSri: number;
  expenseInsurance: number;
  expenseHousing: number;
  expenseLiving: number;
  expenseEmergency: number;
  /** "YYYY-MM" — first month of the debt repayment plan */
  planStartDate?: string;
}

export type SimulationStrategy = 'snowball' | 'avalanche';

export interface SimulationMonth {
  monthNumber: number;
  actionLabel: string;
  totalPaid: number;
  remainingBalance: number;
}

export interface SimulationResult {
  converged: boolean;
  monthsToFreedom: number;
  totalInitialDebt: number;
  totalInterest: number;
  months: SimulationMonth[];
  chartData: number[];
}

export interface SimulationError {
  converged: false;
  reason: 'insufficient_shock_fund' | 'no_debts' | 'cap_reached';
  message: string;
  /** Months accumulated before cap or error (only when reason = 'cap_reached') */
  partialMonths?: SimulationMonth[];
  /** Sum of minimum payments required (only when reason = 'insufficient_shock_fund') */
  requiredMinimum?: number;
  /** Available shock fund (only when reason = 'insufficient_shock_fund') */
  available?: number;
}

export type SimulationOutput = SimulationResult | SimulationError;

export interface SimulationInput {
  budgetConfig: BudgetConfig;
  debts: Debt[];
  strategy: SimulationStrategy;
}

// --- API contract types ---

export type Strategy = SimulationStrategy;

/** Flat shape returned by GET /api/budget and PUT /api/budget */
export interface BudgetResponse extends BudgetConfig {
  id: number;
  updatedAt: string;
  shockFund: number;
  debts: Debt[];
}

export type UpdateBudgetBody = Partial<BudgetConfig>;

export type CreateDebtBody = Omit<Debt, 'id' | 'displayOrder'> & {
  displayOrder?: number;
};

export type UpdateDebtBody = Partial<Omit<Debt, 'id'>>;

export interface SimulateBody {
  strategy: Strategy;
}

export interface ApiError {
  error: string;
  code: 'INSUFFICIENT_SHOCK_FUND' | 'NO_DEBTS' | 'NOT_FOUND';
}
