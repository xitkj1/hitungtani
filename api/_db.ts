import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

export type SqlClient = NeonQueryFunction<false, false>;

export class DbNotConfiguredError extends Error {
  constructor() {
    super(
      'Database Neon Postgres belum terhubung. Buka Vercel Dashboard -> Storage -> Create Database -> Neon, hubungkan ke project ini, lalu Redeploy.'
    );
    this.name = 'DbNotConfiguredError';
  }
}

export interface MemoryUserRecord {
  id: string;
  username: string;
  full_name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

export interface MemoryCycleRecord {
  id: string;
  user_id: string;
  commodity_name: string;
  land_area: number;
  land_unit: 'ha' | 'rantai' | 'patok' | 'm2';
  planting_days: number;
  target_yield_kg: number;
  target_price_per_kg: number;
  fixed_costs: { id: string; item_name: string; amount: number }[];
  variable_costs: {
    id: string;
    category: string;
    item_name: string;
    quantity: number;
    unit: string;
    unit_price: number;
  }[];
  created_at: string;
  updated_at: string;
}

export interface MemoryExpenseRecord {
  id: string;
  cycle_id: string;
  user_id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  created_at: string;
}

export interface MemoryDbState {
  usersByUsername: Map<string, MemoryUserRecord>;
  usersById: Map<string, MemoryUserRecord>;
  cycles: Map<string, MemoryCycleRecord>;
  expenses: Map<string, MemoryExpenseRecord>;
}

declare global {
  var __tanihitungMemDb: MemoryDbState | undefined;
}

export function getMemoryDb(): MemoryDbState {
  if (!globalThis.__tanihitungMemDb) {
    globalThis.__tanihitungMemDb = {
      usersByUsername: new Map(),
      usersById: new Map(),
      cycles: new Map(),
      expenses: new Map(),
    };
  }
  return globalThis.__tanihitungMemDb;
}

export function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
}

let cachedUrl = '';
let cachedSql: SqlClient | null = null;
let schemaReadyPromise: Promise<void> | null = null;

async function initializeSchema(sql: SqlClient): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS th_users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS th_farm_cycles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES th_users(id) ON DELETE CASCADE,
      commodity_name TEXT NOT NULL,
      land_area DOUBLE PRECISION NOT NULL DEFAULT 0,
      land_unit TEXT NOT NULL DEFAULT 'ha',
      planting_days INTEGER NOT NULL DEFAULT 90,
      target_yield_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
      target_price_per_kg DOUBLE PRECISION NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_th_farm_cycles_user_id ON th_farm_cycles(user_id)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS th_cost_items (
      id TEXT PRIMARY KEY,
      cycle_id TEXT NOT NULL REFERENCES th_farm_cycles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      cost_type TEXT NOT NULL,
      category TEXT NOT NULL,
      item_name TEXT NOT NULL,
      quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'unit',
      unit_price DOUBLE PRECISION NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_th_cost_items_cycle_id ON th_cost_items(cycle_id)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS th_actual_expenses (
      id TEXT PRIMARY KEY,
      cycle_id TEXT NOT NULL REFERENCES th_farm_cycles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount DOUBLE PRECISION NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_th_actual_expenses_cycle_user ON th_actual_expenses(cycle_id, user_id)
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS th_subscriptions (
      user_id TEXT PRIMARY KEY,
      plan_tier TEXT NOT NULL DEFAULT 'free',
      valid_until TIMESTAMPTZ,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS th_payment_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      order_id TEXT UNIQUE NOT NULL,
      plan_purchased TEXT NOT NULL,
      amount INTEGER NOT NULL,
      status TEXT NOT NULL,
      gateway_ref TEXT,
      paid_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_th_payment_tx_user_id ON th_payment_transactions(user_id)
  `;
}

export async function getPostgresClient(): Promise<SqlClient | null> {
  const url = getDatabaseUrl();
  if (!url) {
    if (process.env.VERCEL === '1') {
      throw new DbNotConfiguredError();
    }
    return null;
  }

  if (!cachedSql || cachedUrl !== url) {
    cachedUrl = url;
    cachedSql = neon(url);
    schemaReadyPromise = null;
  }

  if (!schemaReadyPromise) {
    schemaReadyPromise = initializeSchema(cachedSql).catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }

  await schemaReadyPromise;
  return cachedSql;
}
