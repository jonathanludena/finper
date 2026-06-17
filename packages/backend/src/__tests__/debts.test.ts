import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from './test-helper.js';

describe('POST /api/debts', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('creates a debt and returns 201 with id', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: {
        name: 'Credit Card A',
        balance: 3200,
        annualRate: 15.6,
        minimumPayment: 100,
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeDefined();
    expect(body.name).toBe('Credit Card A');
    expect(body.balance).toBe(3200);
  });

  it('stores annualRate as percentage (15.6, not 0.156)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Test Debt', balance: 1000, annualRate: 15.6, minimumPayment: 50 },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().annualRate).toBe(15.6);
  });

  it('auto-assigns displayOrder if not provided', async () => {
    const res1 = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt 1', balance: 1000, annualRate: 15, minimumPayment: 50 },
    });
    const res2 = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt 2', balance: 2000, annualRate: 10, minimumPayment: 80 },
    });
    expect(res1.json().displayOrder).toBe(0);
    expect(res2.json().displayOrder).toBe(1);
  });
});

describe('PUT /api/debts/:id', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('updates debt fields and returns 200', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt X', balance: 5000, annualRate: 20, minimumPayment: 150 },
    });
    const id = created.json().id;

    const res = await app.inject({
      method: 'PUT',
      url: `/api/debts/${id}`,
      payload: { balance: 4500, annualRate: 18 },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.balance).toBe(4500);
    expect(body.annualRate).toBe(18);
    expect(body.name).toBe('Debt X'); // unchanged
  });

  it('returns 404 for non-existent id', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/debts/99999',
      payload: { balance: 100 },
    });
    expect(res.statusCode).toBe(404);
  });
});

describe('DELETE /api/debts/:id', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await buildTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it('deletes an existing debt and returns 204', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Debt to Delete', balance: 1000, annualRate: 10, minimumPayment: 30 },
    });
    const id = created.json().id;

    const res = await app.inject({ method: 'DELETE', url: `/api/debts/${id}` });
    expect(res.statusCode).toBe(204);
  });

  it('returns 404 for non-existent id', async () => {
    const res = await app.inject({ method: 'DELETE', url: '/api/debts/99999' });
    expect(res.statusCode).toBe(404);
  });

  it('returns 404 when re-deleting the same id after it was already deleted', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/debts',
      payload: { name: 'Gone Debt', balance: 500, annualRate: 10, minimumPayment: 25 },
    });
    const id = created.json().id;

    const first = await app.inject({ method: 'DELETE', url: `/api/debts/${id}` });
    expect(first.statusCode).toBe(204);

    const second = await app.inject({ method: 'DELETE', url: `/api/debts/${id}` });
    expect(second.statusCode).toBe(404);
  });
});
