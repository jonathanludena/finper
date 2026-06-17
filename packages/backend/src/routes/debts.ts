import { eq, max } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { debt } from '../db/schema.js';

interface CreateDebtBody {
  name: string;
  balance: number;
  annualRate: number;
  minimumPayment: number;
  displayOrder?: number;
}

interface UpdateDebtBody {
  name?: string;
  balance?: number;
  annualRate?: number;
  minimumPayment?: number;
  displayOrder?: number;
}

interface IdParams {
  id: string;
}

export async function debtRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /api/debts
   * Creates a new debt. displayOrder auto-assigned if not provided.
   */
  fastify.post<{ Body: CreateDebtBody }>(
    '/debts',
    {
      schema: {
        body: {
          type: 'object',
          required: ['name', 'balance', 'annualRate', 'minimumPayment'],
          properties: {
            name: { type: 'string', minLength: 1 },
            balance: { type: 'number', minimum: 0 },
            annualRate: { type: 'number', minimum: 0 },
            minimumPayment: { type: 'number', minimum: 0 },
            displayOrder: { type: 'number' },
          },
        },
      },
    },
    async (request, reply) => {
      const db = fastify.db;
      const { name, balance, annualRate, minimumPayment, displayOrder } = request.body;

      // Auto-assign displayOrder = max(existing) + 1 if not provided
      let order = displayOrder;
      if (order === undefined) {
        const result = await db.select({ maxOrder: max(debt.displayOrder) }).from(debt);
        const maxOrder = result[0]?.maxOrder ?? -1;
        order = (maxOrder ?? -1) + 1;
      }

      const inserted = await db
        .insert(debt)
        .values({
          name,
          balance,
          annualRate,
          minimumPayment,
          displayOrder: order,
          createdAt: new Date().toISOString(),
        })
        .returning();

      const row = inserted[0];
      return reply.status(201).send({
        id: row.id,
        name: row.name,
        balance: row.balance,
        annualRate: row.annualRate,
        minimumPayment: row.minimumPayment,
        displayOrder: row.displayOrder,
      });
    },
  );

  /**
   * PUT /api/debts/:id
   * Partial update of a debt. Returns 404 if not found.
   */
  fastify.put<{ Params: IdParams; Body: UpdateDebtBody }>(
    '/debts/:id',
    {
      schema: {
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
        },
        body: {
          type: 'object',
          properties: {
            name: { type: 'string', minLength: 1 },
            balance: { type: 'number', minimum: 0 },
            annualRate: { type: 'number', minimum: 0 },
            minimumPayment: { type: 'number', minimum: 0 },
            displayOrder: { type: 'number' },
          },
        },
      },
    },
    async (request, reply) => {
      const db = fastify.db;
      const id = parseInt(request.params.id, 10);

      if (isNaN(id)) {
        return reply.status(400).send({ error: 'Invalid id', message: 'id must be an integer' });
      }

      const existing = await db.select().from(debt).where(eq(debt.id, id)).limit(1);
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'NOT_FOUND', message: `Debt ${id} not found` });
      }

      const current = existing[0];
      const body = request.body;

      const updates: Partial<typeof current> = {};
      if (body.name !== undefined) updates.name = body.name;
      if (body.balance !== undefined) updates.balance = body.balance;
      if (body.annualRate !== undefined) updates.annualRate = body.annualRate;
      if (body.minimumPayment !== undefined) updates.minimumPayment = body.minimumPayment;
      if (body.displayOrder !== undefined) updates.displayOrder = body.displayOrder;

      if (Object.keys(updates).length === 0) {
        return reply.send({
          id: current.id,
          name: current.name,
          balance: current.balance,
          annualRate: current.annualRate,
          minimumPayment: current.minimumPayment,
          displayOrder: current.displayOrder,
        });
      }

      const updated = await db.update(debt).set(updates).where(eq(debt.id, id)).returning();
      const row = updated[0];

      return reply.send({
        id: row.id,
        name: row.name,
        balance: row.balance,
        annualRate: row.annualRate,
        minimumPayment: row.minimumPayment,
        displayOrder: row.displayOrder,
      });
    },
  );

  /**
   * DELETE /api/debts/:id
   * Deletes a debt. Returns 404 if not found.
   */
  fastify.delete<{ Params: IdParams }>(
    '/debts/:id',
    {
      schema: {
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const db = fastify.db;
      const id = parseInt(request.params.id, 10);

      if (isNaN(id)) {
        return reply.status(400).send({ error: 'Invalid id', message: 'id must be an integer' });
      }

      const existing = await db.select().from(debt).where(eq(debt.id, id)).limit(1);
      if (existing.length === 0) {
        return reply.status(404).send({ error: 'NOT_FOUND', message: `Debt ${id} not found` });
      }

      await db.delete(debt).where(eq(debt.id, id));
      return reply.status(204).send();
    },
  );
}
