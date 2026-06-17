import type { Client } from '@libsql/client';

/**
 * Runs inline CREATE TABLE IF NOT EXISTS for all 4 tables.
 * This avoids needing drizzle-kit during tests (file::memory: DBs).
 * In production, drizzle-kit push / migrate handles schema versioning.
 */
export async function runMigrations(sqlite: Client): Promise<void> {
  await sqlite.executeMultiple(`
    CREATE TABLE IF NOT EXISTS budget_config (
      id               INTEGER PRIMARY KEY,
      income           REAL    NOT NULL DEFAULT 0,
      expense_sri      REAL    NOT NULL DEFAULT 0,
      expense_insurance REAL   NOT NULL DEFAULT 0,
      expense_housing  REAL    NOT NULL DEFAULT 0,
      expense_living   REAL    NOT NULL DEFAULT 0,
      expense_emergency REAL   NOT NULL DEFAULT 0,
      plan_start_date  TEXT,
      updated_at       TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS debt (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      name             TEXT    NOT NULL,
      balance          REAL    NOT NULL,
      annual_rate      REAL    NOT NULL,
      minimum_payment  REAL    NOT NULL,
      display_order    INTEGER NOT NULL DEFAULT 0,
      created_at       TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulation_result (
      id                  INTEGER PRIMARY KEY AUTOINCREMENT,
      strategy            TEXT    NOT NULL CHECK(strategy IN ('snowball','avalanche')),
      months_to_freedom   INTEGER NOT NULL,
      total_initial_debt  REAL    NOT NULL,
      total_interest      REAL    NOT NULL,
      converged           INTEGER NOT NULL,
      created_at          TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS simulation_month (
      id                    INTEGER PRIMARY KEY AUTOINCREMENT,
      simulation_result_id  INTEGER NOT NULL REFERENCES simulation_result(id) ON DELETE CASCADE,
      month_number          INTEGER NOT NULL,
      action_label          TEXT    NOT NULL,
      total_paid            REAL    NOT NULL,
      remaining_balance     REAL    NOT NULL
    );
  `);

  // Add plan_start_date to any existing DB created before this migration.
  // ALTER TABLE ADD COLUMN on SQLite throws if the column already exists — safe to ignore.
  try {
    await sqlite.execute('ALTER TABLE budget_config ADD COLUMN plan_start_date TEXT');
  } catch {
    // column already exists
  }
}
