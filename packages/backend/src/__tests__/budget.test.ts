import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from './test-helper.js';

describe('GET /api/budget', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns defaults (all zeros, shockFund=0) when no config exists', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/budget' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.income).toBe(0);
    expect(body.expenseSri).toBe(0);
    expect(body.expenseInsurance).toBe(0);
    expect(body.expenseHousing).toBe(0);
    expect(body.expenseLiving).toBe(0);
    expect(body.expenseEmergency).toBe(0);
    expect(body.shockFund).toBe(0);
    expect(body.debts).toEqual([]);
  });

  it('includes debts ordered by displayOrder', async () => {
    // Create debts out of order
    await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt C', balance: 1000, annualRate: 15.6, minimumPayment: 50, displayOrder: 2 },
    });
    await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt A', balance: 2000, annualRate: 10, minimumPayment: 30, displayOrder: 0 },
    });
    await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt B', balance: 500, annualRate: 20, minimumPayment: 20, displayOrder: 1 },
    });

    const res = await app.inject({ method: 'GET', url: '/api/budget' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.debts).toHaveLength(3);
    expect(body.debts[0].name).toBe('Debt A');
    expect(body.debts[1].name).toBe('Debt B');
    expect(body.debts[2].name).toBe('Debt C');
  });
});

describe('PUT /api/budget', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('upserts config and returns correct shockFund', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: {
        income: 5000,
        expenseSri: 400,
        expenseInsurance: 200,
        expenseHousing: 1000,
        expenseLiving: 800,
        expenseEmergency: 300,
      },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.income).toBe(5000);
    expect(body.expenseSri).toBe(400);
    expect(body.shockFund).toBeCloseTo(5000 - (400 + 200 + 1000 + 800 + 300));
  });

  it('updates existing config (same id=1)', async () => {
    // First PUT
    await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: { income: 5000, expenseSri: 400, expenseInsurance: 200, expenseHousing: 1000, expenseLiving: 800, expenseEmergency: 300 },
    });

    // Second PUT — update income only
    const res = await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: { income: 6000 },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.id).toBe(1);
    expect(body.income).toBe(6000);
    // Other fields should be retained from previous state
    expect(body.expenseSri).toBe(400);
  });

  it('returns 400 for negative field values', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/budget',
      payload: { income: -100 },
    });
    expect(res.statusCode).toBe(400);
  });
});
