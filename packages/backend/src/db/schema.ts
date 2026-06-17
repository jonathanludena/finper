import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Single-row budget config. id is always 1.
 * Designed for additive user_id migration: no columns to rename or drop.
 */
export const budgetConfig = sqliteTable('budget_config', {
  id: integer('id').primaryKey(),
  income: real('income').notNull().default(0),
  expenseSri: real('expense_sri').notNull().default(0),
  expenseInsurance: real('expense_insurance').notNull().default(0),
  expenseHousing: real('expense_housing').notNull().default(0),
  expenseLiving: real('expense_living').notNull().default(0),
  expenseEmergency: real('expense_emergency').notNull().default(0),
  planStartDate: text('plan_start_date'),
  updatedAt: text('updated_at').notNull(),
});

/**
 * Debt records. annualRate stored as percentage (e.g. 15.6, not 0.156).
 */
export const debt = sqliteTable('debt', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  balance: real('balance').notNull(),
  annualRate: real('annual_rate').notNull(),
  minimumPayment: real('minimum_payment').notNull(),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

/**
 * Top-level simulation run record.
 */
export const simulationResult = sqliteTable('simulation_result', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  strategy: text('strategy', { enum: ['snowball', 'avalanche'] }).notNull(),
  monthsToFreedom: integer('months_to_freedom').notNull(),
  totalInitialDebt: real('total_initial_debt').notNull(),
  totalInterest: real('total_interest').notNull(),
  converged: integer('converged', { mode: 'boolean' }).notNull(),
  createdAt: text('created_at').notNull(),
});

/**
 * Per-month schedule row for a simulation run.
 * Cascades deletion from simulationResult.
 */
export const simulationMonth = sqliteTable('simulation_month', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  simulationResultId: integer('simulation_result_id')
    .notNull()
    .references(() => simulationResult.id, { onDelete: 'cascade' }),
  monthNumber: integer('month_number').notNull(),
  actionLabel: text('action_label').notNull(),
  totalPaid: real('total_paid').notNull(),
  remainingBalance: real('remaining_balance').notNull(),
});
