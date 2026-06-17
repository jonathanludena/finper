import type {
  Debt,
  SimulationInput,
  SimulationOutput,
  SimulationResult,
  SimulationError,
  SimulationMonth,
} from '../contracts/index.js';

/** Format a currency value for action labels */
function fmt(n: number): string {
  return `$${n.toFixed(2)}`;
}

/**
 * Build the action label for a single month.
 * Merges minimum + extra payment for the same debt into one entry.
 */
function buildActionLabel(
  payments: Array<{ debt: Debt; amount: number }>,
): string {
  // Aggregate by debt name
  const byName = new Map<string, number>();
  for (const { debt, amount } of payments) {
    byName.set(debt.name, (byName.get(debt.name) ?? 0) + amount);
  }
  return Array.from(byName.entries())
    .map(([name, amount]) => `Pay ${fmt(amount)} to ${name}`)
    .join(', ');
}

/**
 * Sort active debts by strategy.
 * Snowball: ascending balance (lowest first).
 * Avalanche: descending annualRate (highest first).
 */
function sortDebts(debts: Debt[], strategy: 'snowball' | 'avalanche'): Debt[] {
  return [...debts].sort((a, b) =>
    strategy === 'snowball'
      ? a.balance - b.balance
      : b.annualRate - a.annualRate,
  );
}

const MAX_MONTHS = 120;

/**
 * Pure simulation engine. No I/O. Deterministic.
 */
export function runSimulation(input: SimulationInput): SimulationOutput {
  const { budgetConfig, strategy } = input;

  // Compute shock fund
  const shockFund =
    budgetConfig.income -
    (budgetConfig.expenseSri +
      budgetConfig.expenseInsurance +
      budgetConfig.expenseHousing +
      budgetConfig.expenseLiving +
      budgetConfig.expenseEmergency);

  // Guard: shock fund must be positive
  if (shockFund <= 0) {
    const err: SimulationError = {
      converged: false,
      reason: 'insufficient_shock_fund',
      message: `Shock fund is ${shockFund.toFixed(2)}. Expenses exceed income.`,
      available: shockFund,
    };
    return err;
  }

  // Filter out zero/negative balance debts
  let activeDebts: Debt[] = input.debts
    .filter((d) => d.balance > 0)
    .map((d) => ({ ...d })); // clone so we don't mutate input

  // Guard: must have at least one active debt
  if (activeDebts.length === 0) {
    const err: SimulationError = {
      converged: false,
      reason: 'no_debts',
      message: 'No debts with a positive balance to simulate.',
    };
    return err;
  }

  // Guard: total minimums must not exceed shock fund
  const totalMinimums = activeDebts.reduce(
    (sum, d) => sum + d.minimumPayment,
    0,
  );
  if (totalMinimums > shockFund) {
    const err: SimulationError = {
      converged: false,
      reason: 'insufficient_shock_fund',
      message: `Combined minimum payments (${fmt(totalMinimums)}) exceed shock fund (${fmt(shockFund)}).`,
      requiredMinimum: totalMinimums,
      available: shockFund,
    };
    return err;
  }

  const totalInitialDebt = activeDebts.reduce((s, d) => s + d.balance, 0);
  const months: SimulationMonth[] = [];
  let totalInterest = 0;

  // chart data starts with initial total balance
  const chartData: number[] = [totalInitialDebt];

  for (let monthNum = 1; monthNum <= MAX_MONTHS; monthNum++) {
    // Re-sort every iteration (critical for both strategies)
    activeDebts = sortDebts(activeDebts, strategy);

    const paymentsThisMonth: Array<{ debt: Debt; amount: number }> = [];

    // Step 1: Accrue monthly interest on all active debts
    for (const debt of activeDebts) {
      const interestAccrued = debt.balance * (debt.annualRate / 100 / 12);
      debt.balance += interestAccrued;
      totalInterest += interestAccrued;
    }

    // Step 2: Pay minimums (already validated these fit in shockFund)
    let remaining = shockFund;
    for (const debt of activeDebts) {
      const minPay = Math.min(debt.minimumPayment, debt.balance);
      debt.balance -= minPay;
      remaining -= minPay;
      paymentsThisMonth.push({ debt, amount: minPay });
    }

    // Step 3: Apply surplus to top-priority debt (first in sorted order)
    for (const debt of activeDebts) {
      if (remaining <= 0) break;
      const extra = Math.min(remaining, debt.balance);
      if (extra > 0) {
        debt.balance -= extra;
        remaining -= extra;
        // Merge into the existing payment entry for this debt
        const existing = paymentsThisMonth.find((p) => p.debt === debt);
        if (existing) {
          existing.amount += extra;
        } else {
          paymentsThisMonth.push({ debt, amount: extra });
        }
      }
    }

    // Remove fully paid debts
    activeDebts = activeDebts.filter((d) => d.balance > 0.001);

    const totalRemaining = activeDebts.reduce((s, d) => s + d.balance, 0);
    const totalPaid = shockFund - remaining;

    months.push({
      monthNumber: monthNum,
      actionLabel: buildActionLabel(paymentsThisMonth),
      totalPaid,
      remainingBalance: totalRemaining,
    });

    chartData.push(totalRemaining);

    // Convergence: all debts paid
    if (activeDebts.length === 0) {
      const result: SimulationResult = {
        converged: true,
        monthsToFreedom: monthNum,
        totalInitialDebt,
        totalInterest,
        months,
        chartData,
      };
      return result;
    }
  }

  // 120-month cap reached
  const capError: SimulationError = {
    converged: false,
    reason: 'cap_reached',
    message: `Simulation did not converge within ${MAX_MONTHS} months.`,
    partialMonths: months,
  };
  return capError;
}
