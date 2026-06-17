import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { runSimulation } from '@finper/shared';
import type { SimulationError, SimulationResult } from '@finper/shared';
import { budgetConfig, debt, simulationMonth, simulationResult } from '../db/schema.js';

interface SimulateBody {
  strategy: 'snowball' | 'avalanche';
}

export async function simulateRoutes(fastify: FastifyInstance): Promise<void> {
  /**
   * POST /api/simulate
   * Loads budget + debts, runs simulation, persists results.
   */
  fastify.post<{ Body: SimulateBody }>(
    '/simulate',
    {
      schema: {
        body: {
          type: 'object',
          required: ['strategy'],
          properties: {
            strategy: { type: 'string', enum: ['snowball', 'avalanche'] },
          },
        },
      },
    },
    async (request, reply) => {
      const db = fastify.db;
      const { strategy } = request.body;

      // Load budget config
      const configs = await db
        .select()
        .from(budgetConfig)
        .where(eq(budgetConfig.id, 1))
        .limit(1);

      if (configs.length === 0) {
        return reply.status(400).send({
          error: 'NO_BUDGET',
          message: 'Budget config not found. Set up your budget first.',
        });
      }

      const config = configs[0];

      // Load active debts
      const debts = await db.select().from(debt);

      // Run simulation (pure function, no I/O)
      const output = runSimulation({
        budgetConfig: {
          income: config.income,
          expenseSri: config.expenseSri,
          expenseInsurance: config.expenseInsurance,
          expenseHousing: config.expenseHousing,
          expenseLiving: config.expenseLiving,
          expenseEmergency: config.expenseEmergency,
        },
        debts: debts.map((d) => ({
          id: d.id,
          name: d.name,
          balance: d.balance,
          annualRate: d.annualRate,
          minimumPayment: d.minimumPayment,
          displayOrder: d.displayOrder,
        })),
        strategy,
      });

      // Handle domain errors
      if ('reason' in output) {
        const err = output as SimulationError;
        if (err.reason === 'insufficient_shock_fund') {
          return reply.status(422).send({
            converged: false,
            error: 'INSUFFICIENT_SHOCK_FUND',
            required_minimum: err.requiredMinimum,
            available: err.available,
            message: err.message,
          });
        }
        if (err.reason === 'no_debts') {
          return reply.status(422).send({
            converged: false,
            error: 'NO_DEBTS',
            message: err.message,
          });
        }
        if (err.reason === 'cap_reached') {
          // Persist partial result so the user can see progress up to month 120
          const partial = err.partialMonths ?? [];
          const totalInitialDebt = partial[0]
            ? partial[0].remainingBalance + partial[0].totalPaid
            : 0;
          const totalInterest = 0;
          const insertedPartial = await fastify.db
            .insert(simulationResult)
            .values({
              strategy,
              monthsToFreedom: partial.length,
              totalInitialDebt,
              totalInterest,
              converged: false,
              createdAt: new Date().toISOString(),
            })
            .returning();
          const savedPartial = insertedPartial[0];
          if (partial.length > 0) {
            await fastify.db.insert(simulationMonth).values(
              partial.map((m) => ({
                simulationResultId: savedPartial.id,
                monthNumber: m.monthNumber,
                actionLabel: m.actionLabel,
                totalPaid: m.totalPaid,
                remainingBalance: m.remainingBalance,
              })),
            );
          }
          return reply.status(422).send({
            id: savedPartial.id,
            strategy,
            converged: false,
            monthsToFreedom: partial.length,
            totalInitialDebt,
            totalInterest,
            months: partial,
            chartData: [totalInitialDebt, ...partial.map((m) => m.remainingBalance)],
            warning: 'CAP_REACHED',
            message: err.message,
          });
        }
      }

      const result = output as SimulationResult;

      // Persist atomically: delete prior result for this strategy, insert new
      const existingResults = await db
        .select({ id: simulationResult.id })
        .from(simulationResult)
        .where(eq(simulationResult.strategy, strategy));

      for (const old of existingResults) {
        await db.delete(simulationResult).where(eq(simulationResult.id, old.id));
      }

      const insertedResults = await db
        .insert(simulationResult)
        .values({
          strategy,
          monthsToFreedom: result.monthsToFreedom,
          totalInitialDebt: result.totalInitialDebt,
          totalInterest: result.totalInterest,
          converged: result.converged,
          createdAt: new Date().toISOString(),
        })
        .returning();

      const savedResult = insertedResults[0];

      // Insert month rows
      if (result.months.length > 0) {
        await db.insert(simulationMonth).values(
          result.months.map((m) => ({
            simulationResultId: savedResult.id,
            monthNumber: m.monthNumber,
            actionLabel: m.actionLabel,
            totalPaid: m.totalPaid,
            remainingBalance: m.remainingBalance,
          })),
        );
      }

      return reply.send({
        id: savedResult.id,
        strategy: savedResult.strategy,
        converged: result.converged,
        monthsToFreedom: result.monthsToFreedom,
        totalInitialDebt: result.totalInitialDebt,
        totalInterest: result.totalInterest,
        months: result.months,
        chartData: result.chartData,
      });
    },
  );

  /**
   * GET /api/simulate/latest
   * Returns the most recent simulation result with its month rows.
   */
  fastify.get('/simulate/latest', async (_request, reply) => {
    const db = fastify.db;

    const results = await db
      .select()
      .from(simulationResult)
      .orderBy(desc(simulationResult.id))
      .limit(1);

    if (results.length === 0) {
      return reply.status(404).send({
        error: 'NOT_FOUND',
        message: 'No simulation has been run yet.',
      });
    }

    const latest = results[0];

    const months = await db
      .select()
      .from(simulationMonth)
      .where(eq(simulationMonth.simulationResultId, latest.id))
      .orderBy(simulationMonth.monthNumber);

    // Rebuild chartData from month rows (remainingBalance per month, starting with totalInitialDebt)
    const chartData = [
      latest.totalInitialDebt,
      ...months.map((m) => m.remainingBalance),
    ];

    return reply.send({
      id: latest.id,
      strategy: latest.strategy,
      converged: latest.converged,
      monthsToFreedom: latest.monthsToFreedom,
      totalInitialDebt: latest.totalInitialDebt,
      totalInterest: latest.totalInterest,
      months: months.map((m) => ({
        monthNumber: m.monthNumber,
        actionLabel: m.actionLabel,
        totalPaid: m.totalPaid,
        remainingBalance: m.remainingBalance,
      })),
      chartData,
    });
  });
}
