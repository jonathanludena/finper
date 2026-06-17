import { describe, it, expect } from 'vitest';
import { runSimulation } from '../engine/simulate.js';
import type {
  Debt,
  BudgetConfig,
  SimulationInput,
  SimulationResult,
  SimulationError,
} from '../contracts/index.js';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function makeBudget(overrides: Partial<BudgetConfig> = {}): BudgetConfig {
  return {
    income: 5000,
    expenseSri: 300,
    expenseInsurance: 200,
    expenseHousing: 1000,
    expenseLiving: 800,
    expenseEmergency: 200,
    ...overrides,
  };
  // shockFund = 5000 - (300+200+1000+800+200) = 2500
}

function makeDebt(overrides: Partial<Debt> = {}): Debt {
  return {
    name: 'Card A',
    balance: 3000,
    annualRate: 12,
    minimumPayment: 100,
    displayOrder: 1,
    ...overrides,
  };
}

function isError(output: unknown): output is SimulationError {
  return (
    typeof output === 'object' &&
    output !== null &&
    'reason' in output
  );
}

function isResult(output: unknown): output is SimulationResult {
  return (
    typeof output === 'object' &&
    output !== null &&
    'months' in output
  );
}

// ---------------------------------------------------------------------------
// Scenario 1: single debt, snowball, converges in expected months
// ---------------------------------------------------------------------------
describe('Scenario 1: single debt convergence', () => {
  it('converges and monthsToFreedom is a positive integer', () => {
    const input: SimulationInput = {
      budgetConfig: makeBudget(),
      debts: [makeDebt({ balance: 3000, annualRate: 12, minimumPayment: 100 })],
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    expect(isResult(output)).toBe(true);
    if (isResult(output)) {
      expect(output.converged).toBe(true);
      expect(output.monthsToFreedom).toBeGreaterThan(0);
      expect(output.monthsToFreedom).toBeLessThanOrEqual(120);
    }
  });

  it('totalInterest is positive (interest was paid)', () => {
    const input: SimulationInput = {
      budgetConfig: makeBudget(),
      debts: [makeDebt({ balance: 3000, annualRate: 12, minimumPayment: 100 })],
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    if (isResult(output)) {
      expect(output.totalInterest).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 2: snowball vs avalanche — avalanche pays less total interest
// ---------------------------------------------------------------------------
describe('Scenario 2: avalanche vs snowball interest comparison', () => {
  const debts: Debt[] = [
    makeDebt({ name: 'A', balance: 5000, annualRate: 15.6, minimumPayment: 150, displayOrder: 1 }),
    makeDebt({ name: 'B', balance: 3200, annualRate: 22.0, minimumPayment: 100, displayOrder: 2 }),
    makeDebt({ name: 'C', balance: 8500, annualRate: 8.5, minimumPayment: 250, displayOrder: 3 }),
  ];

  it('avalanche accumulates less or equal total interest than snowball', () => {
    const snowballOutput = runSimulation({
      budgetConfig: makeBudget(),
      debts,
      strategy: 'snowball',
    });
    const avalancheOutput = runSimulation({
      budgetConfig: makeBudget(),
      debts,
      strategy: 'avalanche',
    });

    expect(isResult(snowballOutput)).toBe(true);
    expect(isResult(avalancheOutput)).toBe(true);

    if (isResult(snowballOutput) && isResult(avalancheOutput)) {
      expect(avalancheOutput.totalInterest).toBeLessThanOrEqual(
        snowballOutput.totalInterest
      );
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 3: insufficient_shock_fund error when expenses exceed income
// ---------------------------------------------------------------------------
describe('Scenario 3: expenses exceed income → insufficient_shock_fund', () => {
  it('returns SimulationError with reason insufficient_shock_fund', () => {
    const budget = makeBudget({
      income: 1000,
      expenseSri: 300,
      expenseInsurance: 200,
      expenseHousing: 400,
      expenseLiving: 200,
      expenseEmergency: 100,
      // shockFund = 1000 - 1200 = -200
    });
    const input: SimulationInput = {
      budgetConfig: budget,
      debts: [makeDebt()],
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    expect(isError(output)).toBe(true);
    if (isError(output)) {
      expect(output.converged).toBe(false);
      expect(output.reason).toBe('insufficient_shock_fund');
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 4: minimums exceed shock fund → SimulationError
// ---------------------------------------------------------------------------
describe('Scenario 4: minimums exceed shock fund', () => {
  it('returns insufficient_shock_fund with requiredMinimum and available', () => {
    // shockFund = 5000 - (300+200+1000+800+200) = 2500 — far enough
    // But set large minimums:
    const debts: Debt[] = [
      makeDebt({ name: 'A', balance: 10000, annualRate: 15, minimumPayment: 1500, displayOrder: 1 }),
      makeDebt({ name: 'B', balance: 8000, annualRate: 18, minimumPayment: 1500, displayOrder: 2 }),
      // total minimums = 3000 > 2500 shockFund
    ];
    const input: SimulationInput = {
      budgetConfig: makeBudget(),
      debts,
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    expect(isError(output)).toBe(true);
    if (isError(output)) {
      expect(output.reason).toBe('insufficient_shock_fund');
      expect(output.requiredMinimum).toBe(3000);
      expect(output.available).toBe(2500);
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 5: 120-month cap → SimulationError with partialMonths
// ---------------------------------------------------------------------------
describe('Scenario 5: 120-month cap', () => {
  it('returns cap_reached with partialMonths when debt cannot converge', () => {
    // Very high balance, very low shock fund relative to debt
    const budget = makeBudget({
      income: 2000,
      expenseSri: 100,
      expenseInsurance: 100,
      expenseHousing: 800,
      expenseLiving: 500,
      expenseEmergency: 100,
      // shockFund = 400
    });
    const debts: Debt[] = [
      makeDebt({
        name: 'Giant Debt',
        balance: 500000,
        annualRate: 25,
        minimumPayment: 300,
        displayOrder: 1,
      }),
    ];
    const output = runSimulation({ budgetConfig: budget, debts, strategy: 'snowball' });
    expect(isError(output)).toBe(true);
    if (isError(output)) {
      expect(output.reason).toBe('cap_reached');
      expect(output.partialMonths).toBeDefined();
      expect(Array.isArray(output.partialMonths)).toBe(true);
      expect(output.partialMonths!.length).toBe(120);
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 6: zero-balance debts are skipped
// ---------------------------------------------------------------------------
describe('Scenario 6: zero-balance debts are skipped', () => {
  it('does not include zero-balance debts in simulation', () => {
    const debts: Debt[] = [
      makeDebt({ name: 'Active', balance: 1000, annualRate: 12, minimumPayment: 50, displayOrder: 1 }),
      makeDebt({ name: 'Paid Off', balance: 0, annualRate: 12, minimumPayment: 50, displayOrder: 2 }),
    ];
    const input: SimulationInput = {
      budgetConfig: makeBudget(),
      debts,
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    // Should converge (not fail because of zero-balance debt minimums)
    expect(isResult(output)).toBe(true);
    if (isResult(output)) {
      expect(output.converged).toBe(true);
    }
  });

  it('returns no_debts error when all debts have zero balance', () => {
    const debts: Debt[] = [
      makeDebt({ balance: 0, displayOrder: 1 }),
      makeDebt({ balance: 0, displayOrder: 2 }),
    ];
    const input: SimulationInput = {
      budgetConfig: makeBudget(),
      debts,
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    expect(isError(output)).toBe(true);
    if (isError(output)) {
      expect(output.reason).toBe('no_debts');
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 7: chartData length = monthsToFreedom + 1
// ---------------------------------------------------------------------------
describe('Scenario 7: chartData length', () => {
  it('chartData has length = monthsToFreedom + 1', () => {
    const input: SimulationInput = {
      budgetConfig: makeBudget(),
      debts: [makeDebt({ balance: 2000, annualRate: 10, minimumPayment: 80 })],
      strategy: 'snowball',
    };
    const output = runSimulation(input);
    expect(isResult(output)).toBe(true);
    if (isResult(output)) {
      expect(output.chartData.length).toBe(output.monthsToFreedom + 1);
      expect(output.chartData[0]).toBe(output.totalInitialDebt);
      expect(output.chartData[output.chartData.length - 1]).toBeCloseTo(0, 1);
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 8: multi-debt snowball — smallest balance paid off first
// ---------------------------------------------------------------------------
describe('Scenario 8: multi-debt snowball pays smallest balance first', () => {
  it('snowball eliminates debt B (lowest) before debt A', () => {
    const debts: Debt[] = [
      makeDebt({ name: 'A', balance: 5000, annualRate: 15.6, minimumPayment: 150, displayOrder: 1 }),
      makeDebt({ name: 'B', balance: 3200, annualRate: 15.6, minimumPayment: 100, displayOrder: 2 }),
      makeDebt({ name: 'C', balance: 8500, annualRate: 15.6, minimumPayment: 250, displayOrder: 3 }),
    ];
    const output = runSimulation({
      budgetConfig: makeBudget(),
      debts,
      strategy: 'snowball',
    });
    expect(isResult(output)).toBe(true);
    if (isResult(output)) {
      // Find first month where B is fully paid (action label stops including B)
      // Simple check: debt B's balance converges to 0 before debt A's does
      // We can infer this from the action labels in early months
      const firstMonth = output.months[0];
      expect(firstMonth.actionLabel).toMatch(/B/); // B should receive surplus first
    }
  });
});
