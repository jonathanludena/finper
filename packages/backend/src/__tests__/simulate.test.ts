import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from './test-helper.js';

/** Helper to seed budget config with a generous shock fund */
async function seedBudget(app: FastifyInstance, shockFund = 2000): Promise<void> {
  await app.inject({
    method: 'PUT',
    url: '/api/budget',
    payload: {
      income: shockFund + 2000, // income = shockFund + fixed expenses
      expenseSri: 400,
      expenseInsurance: 200,
      expenseHousing: 800,
      expenseLiving: 400,
      expenseEmergency: 200,
    },
  });
}

/** Helper to add a debt */
async function addDebt(
  app: FastifyInstance,
  overrides: Partial<{ name: string; balance: number; annualRate: number; minimumPayment: number }> = {},
): Promise<void> {
  await app.inject({
    method: 'POST',
    url: '/api/debts',
    payload: {
      name: 'Test Debt',
      balance: 3000,
      annualRate: 15.6,
      minimumPayment: 100,
      ...overrides,
    },
  });
}

describe('POST /api/simulate', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns 400 when no budget config exists', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'snowball' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('NO_BUDGET');
  });

  it('returns 422 with INSUFFICIENT_SHOCK_FUND when minimums exceed shock fund', async () => {
    // Budget: income=2500, expenses=2000, shockFund=500
    await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: { income: 2500, expenseSri: 400, expenseInsurance: 200, expenseHousing: 800, expenseLiving: 400, expenseEmergency: 200 },
    });
    // minimumPayment=600 > shockFund=500
    await addDebt(app, { minimumPayment: 600 });

    const res = await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'snowball' },
    });
    expect(res.statusCode).toBe(422);
    const body = res.json();
    expect(body.error).toBe('INSUFFICIENT_SHOCK_FUND');
    expect(body.converged).toBe(false);
    expect(body.required_minimum).toBeGreaterThan(0);
  });

  it('returns 422 when shock fund is zero', async () => {
    // income equals all expenses → shockFund = 0
    await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: { income: 2000, expenseSri: 400, expenseInsurance: 200, expenseHousing: 800, expenseLiving: 400, expenseEmergency: 200 },
    });
    await addDebt(app, { minimumPayment: 50 });

    const res = await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'avalanche' },
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe('INSUFFICIENT_SHOCK_FUND');
  });

  it('returns 200 with full result for valid simulation', async () => {
    await seedBudget(app, 2000);
    await addDebt(app, { balance: 3000, annualRate: 15.6, minimumPayment: 100 });

    const res = await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'snowball' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.id).toBeDefined();
    expect(body.converged).toBe(true);
    expect(body.monthsToFreedom).toBeGreaterThan(0);
    expect(body.totalInitialDebt).toBe(3000);
    expect(body.totalInterest).toBeGreaterThan(0);
    expect(Array.isArray(body.months)).toBe(true);
    expect(body.months.length).toBe(body.monthsToFreedom);
    expect(Array.isArray(body.chartData)).toBe(true);
    expect(body.chartData.length).toBe(body.monthsToFreedom + 1);
    expect(body.chartData[0]).toBe(3000); // starts at initial debt
  });

  it('returns 200 with converged:false and warning CAP_REACHED when debt cannot be paid in 120 months', async () => {
    // shockFund = 200 (income 2200 − expenses 2000), minimumPayment = 150 < 200 (passes minimum check)
    // but balance = 500000 at 30% annual → monthly interest ≈ $12500 >> shockFund → never converges
    await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: { income: 2200, expenseSri: 400, expenseInsurance: 200, expenseHousing: 800, expenseLiving: 400, expenseEmergency: 200 },
    });
    await addDebt(app, { balance: 500000, annualRate: 30, minimumPayment: 150 });

    const res = await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'snowball' },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.converged).toBe(false);
    expect(body.warning).toBe('CAP_REACHED');
    expect(body.monthsToFreedom).toBe(120);
    expect(Array.isArray(body.months)).toBe(true);
    expect(body.months.length).toBe(120);
  });

  it('persists simulation result and month rows', async () => {
    await seedBudget(app, 2000);
    await addDebt(app, { balance: 1000, annualRate: 10, minimumPayment: 50 });

    const simRes = await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'snowball' },
    });
    expect(simRes.statusCode).toBe(200);
    const { monthsToFreedom } = simRes.json();

    // GET latest should return same data
    const latestRes = await app.inject({ method: 'GET', url: '/api/simulate/latest' });
    expect(latestRes.statusCode).toBe(200);
    const latestBody = latestRes.json();
    expect(latestBody.monthsToFreedom).toBe(monthsToFreedom);
    expect(latestBody.months).toHaveLength(monthsToFreedom);
  });
});

describe('GET /api/simulate/latest', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns 404 when no simulations have been run', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/simulate/latest' });
    expect(res.statusCode).toBe(404);
  });

  it('returns last simulation with KPIs, months, and chartData', async () => {
    await seedBudget(app, 1500);
    await addDebt(app, { balance: 2000, annualRate: 20, minimumPayment: 80 });

    await app.inject({
      method: 'POST',
      url: '/api/simulate',
      payload: { strategy: 'avalanche' },
    });

    const res = await app.inject({ method: 'GET', url: '/api/simulate/latest' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.strategy).toBe('avalanche');
    expect(body.totalInitialDebt).toBe(2000);
    expect(Array.isArray(body.months)).toBe(true);
    expect(Array.isArray(body.chartData)).toBe(true);
    expect(body.chartData[0]).toBe(body.totalInitialDebt);
  });
});
