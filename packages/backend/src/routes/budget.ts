import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { budgetConfig, debt } from '../db/schema.js';

interface BudgetBody {
  income?: number;
  expenseSri?: number;
  expenseInsurance?: number;
  expenseHousing?: number;
  expenseLiving?: number;
  expenseEmergency?: number;
  planStartDate?: string;
}

function computeShockFund(row: {
  income: number;
  expenseSri: number;
  expenseInsurance: number;
  expenseHousing: number;
  expenseLiving: number;
  expenseEmergency: number;
}): number {
  return (
    row.income -
    (row.expenseSri +
      row.expenseInsurance +
      row.expenseHousing +
      row.expenseLiving +
      row.expenseEmergency)
  );
}

const DEFAULT_BUDGET = {
  id: 1,
  income: 0,
  expenseSri: 0,
  expenseInsurance: 0,
  expenseHousing: 0,
  expenseLiving: 0,
  expenseEmergency: 0,
  updatedAt: new Date(0).toISOString(),
};

export async function budgetRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * GET /api/budget
   * Returns the single budget config row (id=1) plus shock fund and debts.
   * Returns defaults (all zeros) if no config exists yet.
   */
  fastify.get('/budget', async (_request, reply) => {
    const db = fastify.db;

    const rows = await db
      .select()
      .from(budgetConfig)
      .where(eq(budgetConfig.id, 1))
      .limit(1);

    const config = rows[0] ?? DEFAULT_BUDGET;

    const debts = await db
      .select()
      .from(debt)
      .orderBy(debt.displayOrder);

    return reply.send({
      id: config.id,
      income: config.income,
      expenseSri: config.expenseSri,
      expenseInsurance: config.expenseInsurance,
      expenseHousing: config.expenseHousing,
      expenseLiving: config.expenseLiving,
      expenseEmergency: config.expenseEmergency,
      updatedAt: config.updatedAt,
      planStartDate: config.planStartDate ?? undefined,
      shockFund: computeShockFund(config),
      debts: debts.map((d) => ({
        id: d.id,
        name: d.name,
        balance: d.balance,
        annualRate: d.annualRate,
        minimumPayment: d.minimumPayment,
        displayOrder: d.displayOrder,
      })),
    });
  });

  /**
   * PUT /api/budget
   * Upserts budget config with id=1.
   * Returns same shape as GET.
   */
  fastify.put<{ Body: BudgetBody }>(
    '/budget',
    {
      schema: {
        body: {
          type: 'object',
          properties: {
            income: { type: 'number', minimum: 0 },
            expenseSri: { type: 'number', minimum: 0 },
            expenseInsurance: { type: 'number', minimum: 0 },
            expenseHousing: { type: 'number', minimum: 0 },
            expenseLiving: { type: 'number', minimum: 0 },
            expenseEmergency: { type: 'number', minimum: 0 },
            planStartDate: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' },
          },
        },
      },
    },
    async (request, reply) => {
      const db = fastify.db;
      const body = request.body;

      // Validate: reject negative values (minimum: 0 in schema handles this,
      // but add explicit check for non-numeric input that passes type check)
      const numericFields = [
        'income',
        'expenseSri',
        'expenseInsurance',
        'expenseHousing',
        'expenseLiving',
        'expenseEmergency',
      ] as const;

      for (const field of numericFields) {
        const val = body[field];
        if (val !== undefined && (typeof val !== 'number' || val < 0 || !isFinite(val))) {
          return reply.status(400).send({
            error: 'Validation error',
            field,
            message: `${field} must be a finite number >= 0`,
          });
        }
      }

      // Load existing config (for partial updates)
      const existing = await db
        .select()
        .from(budgetConfig)
        .where(eq(budgetConfig.id, 1))
        .limit(1);

      const current = existing[0] ?? DEFAULT_BUDGET;

      const newConfig = {
        id: 1 as const,
        income: body.income ?? current.income,
        expenseSri: body.expenseSri ?? current.expenseSri,
        expenseInsurance: body.expenseInsurance ?? current.expenseInsurance,
        expenseHousing: body.expenseHousing ?? current.expenseHousing,
        expenseLiving: body.expenseLiving ?? current.expenseLiving,
        expenseEmergency: body.expenseEmergency ?? current.expenseEmergency,
        planStartDate: body.planStartDate !== undefined ? body.planStartDate : (current.planStartDate ?? null),
        updatedAt: new Date().toISOString(),
      };

      await db.insert(budgetConfig).values(newConfig).onConflictDoUpdate({
        target: budgetConfig.id,
        set: {
          income: newConfig.income,
          expenseSri: newConfig.expenseSri,
          expenseInsurance: newConfig.expenseInsurance,
          expenseHousing: newConfig.expenseHousing,
          expenseLiving: newConfig.expenseLiving,
          expenseEmergency: newConfig.expenseEmergency,
          planStartDate: newConfig.planStartDate,
          updatedAt: newConfig.updatedAt,
        },
      });

      const debts = await db
        .select()
        .from(debt)
        .orderBy(debt.displayOrder);

      return reply.send({
        id: newConfig.id,
        income: newConfig.income,
        expenseSri: newConfig.expenseSri,
        expenseInsurance: newConfig.expenseInsurance,
        expenseHousing: newConfig.expenseHousing,
        expenseLiving: newConfig.expenseLiving,
        expenseEmergency: newConfig.expenseEmergency,
        planStartDate: newConfig.planStartDate ?? undefined,
        updatedAt: newConfig.updatedAt,
        shockFund: computeShockFund(newConfig),
        debts: debts.map((d) => ({
          id: d.id,
          name: d.name,
          balance: d.balance,
          annualRate: d.annualRate,
          minimumPayment: d.minimumPayment,
          displayOrder: d.displayOrder,
        })),
      });
    },
  );
}
