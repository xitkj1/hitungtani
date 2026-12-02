import crypto from 'node:crypto';
import { DbNotConfiguredError, getMemoryDb, getPostgresClient } from './_db.ts';

export interface FixedCostDto {
  id: string;
  item_name: string;
  amount: number;
}

export interface VariableCostDto {
  id: string;
  category: string;
  item_name: string;
  quantity: number;
  unit: string;
  unit_price: number;
}

export interface FarmCycleDto {
  id: string;
  user_id: string;
  commodity_name: string;
  land_area: number;
  land_unit: 'ha' | 'rantai' | 'patok' | 'm2';
  planting_days: number;
  target_yield_kg: number;
  target_price_per_kg: number;
  fixed_costs: FixedCostDto[];
  variable_costs: VariableCostDto[];
  created_at: string;
  updated_at: string;
}

export interface ActualExpenseDto {
  id: string;
  cycle_id: string;
  user_id: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  created_at: string;
}

function sanitizeId(raw: unknown, prefix: string): string {
  const str = typeof raw === 'string' ? raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) : '';
  return str || `${prefix}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
}

function sanitizeLandUnit(raw: unknown): 'ha' | 'rantai' | 'patok' | 'm2' {
  if (raw === 'ha' || raw === 'rantai' || raw === 'patok' || raw === 'm2') return raw;
  return 'ha';
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val) return val;
  return new Date().toISOString();
}

export async function listUserCycles(userId: string): Promise<{
  status: number;
  cycles?: FarmCycleDto[];
  error?: string;
}> {
  try {
    const sql = await getPostgresClient();
    if (sql) {
      const cycleRows = await sql`
        SELECT id, user_id, commodity_name, land_area, land_unit, planting_days,
               target_yield_kg, target_price_per_kg, created_at, updated_at
        FROM th_farm_cycles
        WHERE user_id = ${userId}
        ORDER BY created_at DESC
      `;

      const itemRows = await sql`
        SELECT id, cycle_id, cost_type, category, item_name, quantity, unit, unit_price
        FROM th_cost_items
        WHERE user_id = ${userId}
        ORDER BY created_at ASC
      `;

      const fixedMap = new Map<string, FixedCostDto[]>();
      const varMap = new Map<string, VariableCostDto[]>();

      for (const r of itemRows as Record<string, unknown>[]) {
        const cycleId = String(r.cycle_id);
        if (r.cost_type === 'fixed') {
          const list = fixedMap.get(cycleId) ?? [];
          list.push({
            id: String(r.id),
            item_name: String(r.item_name ?? ''),
            amount: Number(r.unit_price ?? 0) * Number(r.quantity ?? 1),
          });
          fixedMap.set(cycleId, list);
        } else {
          const list = varMap.get(cycleId) ?? [];
          list.push({
            id: String(r.id),
            category: String(r.category ?? 'Benih/Bibit'),
            item_name: String(r.item_name ?? ''),
            quantity: Number(r.quantity ?? 0),
            unit: String(r.unit ?? 'kg'),
            unit_price: Number(r.unit_price ?? 0),
          });
          varMap.set(cycleId, list);
        }
      }

      const cycles: FarmCycleDto[] = (cycleRows as Record<string, unknown>[]).map((c) => {
        const id = String(c.id);
        return {
          id,
          user_id: String(c.user_id),
          commodity_name: String(c.commodity_name ?? ''),
          land_area: Number(c.land_area ?? 0),
          land_unit: sanitizeLandUnit(c.land_unit),
          planting_days: Number(c.planting_days ?? 90),
          target_yield_kg: Number(c.target_yield_kg ?? 0),
          target_price_per_kg: Number(c.target_price_per_kg ?? 0),
          fixed_costs: fixedMap.get(id) ?? [],
          variable_costs: varMap.get(id) ?? [],
          created_at: toIsoString(c.created_at),
          updated_at: toIsoString(c.updated_at),
        };
      });

      return { status: 200, cycles };
    }

    const mem = getMemoryDb();
    const cycles = Array.from(mem.cycles.values())
      .filter((c) => c.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    return { status: 200, cycles };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('listUserCycles error:', err);
    return { status: 500, error: 'Gagal memuat daftar RAB lahan dari database.' };
  }
}

export async function saveUserCycle(
  userId: string,
  body: Record<string, unknown>
): Promise<{ status: number; saved?: FarmCycleDto; error?: string }> {
  const cycleId = sanitizeId(body.id, 'cycle');
  const commodityName =
    typeof body.commodity_name === 'string' && body.commodity_name.trim()
      ? body.commodity_name.trim().slice(0, 160)
      : 'Lahan Tanpa Nama';
  const landArea = Math.max(0, Math.min(1000000, Number(body.land_area ?? 0) || 0));
  const landUnit = sanitizeLandUnit(body.land_unit);
  const plantingDays = Math.max(1, Math.min(3650, Math.round(Number(body.planting_days ?? 90) || 90)));
  const targetYieldKg = Math.max(0, Math.min(100000000, Number(body.target_yield_kg ?? 0) || 0));
  const targetPricePerKg = Math.max(0, Math.min(100000000, Number(body.target_price_per_kg ?? 0) || 0));

  const rawFixed = Array.isArray(body.fixed_costs) ? body.fixed_costs : [];
  const rawVariable = Array.isArray(body.variable_costs) ? body.variable_costs : [];

  const normalizedFixed: FixedCostDto[] = rawFixed
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' &&
        item !== null &&
        ((typeof item.item_name === 'string' && item.item_name.trim().length > 0) ||
          Number(item.amount ?? 0) > 0)
    )
    .slice(0, 100)
    .map((fc, idx) => ({
      id: sanitizeId(fc.id, `fc-${idx}`),
      item_name:
        typeof fc.item_name === 'string' && fc.item_name.trim()
          ? fc.item_name.trim().slice(0, 160)
          : 'Biaya Tetap',
      amount: Math.max(0, Math.min(10000000000, Number(fc.amount ?? 0) || 0)),
    }));

  const normalizedVariable: VariableCostDto[] = rawVariable
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' &&
        item !== null &&
        ((typeof item.item_name === 'string' && item.item_name.trim().length > 0) ||
          Number(item.quantity ?? 0) > 0 ||
          Number(item.unit_price ?? 0) > 0)
    )
    .slice(0, 150)
    .map((vc, idx) => {
      const category =
        typeof vc.category === 'string' && vc.category.trim()
          ? vc.category.trim().slice(0, 64)
          : 'Benih/Bibit';
      return {
        id: sanitizeId(vc.id, `vc-${idx}`),
        category,
        item_name:
          typeof vc.item_name === 'string' && vc.item_name.trim()
            ? vc.item_name.trim().slice(0, 160)
            : category,
        quantity: Math.max(0, Math.min(10000000, Number(vc.quantity ?? 0) || 0)),
        unit:
          typeof vc.unit === 'string' && vc.unit.trim()
            ? vc.unit.trim().slice(0, 32)
            : 'unit',
        unit_price: Math.max(0, Math.min(10000000000, Number(vc.unit_price ?? 0) || 0)),
      };
    });

  const nowIso = new Date().toISOString();

  try {
    const sql = await getPostgresClient();
    if (sql) {
      const existing = await sql`
        SELECT user_id, created_at FROM th_farm_cycles WHERE id = ${cycleId} LIMIT 1
      `;
      if (existing.length > 0 && String((existing[0] as Record<string, unknown>).user_id) !== userId) {
        return { status: 403, error: 'Anda tidak memiliki akses ke data lahan ini.' };
      }

      if (existing.length > 0) {
        await sql`
          UPDATE th_farm_cycles
          SET commodity_name = ${commodityName},
              land_area = ${landArea},
              land_unit = ${landUnit},
              planting_days = ${plantingDays},
              target_yield_kg = ${targetYieldKg},
              target_price_per_kg = ${targetPricePerKg},
              updated_at = NOW()
          WHERE id = ${cycleId} AND user_id = ${userId}
        `;
      } else {
        await sql`
          INSERT INTO th_farm_cycles (
            id, user_id, commodity_name, land_area, land_unit,
            planting_days, target_yield_kg, target_price_per_kg
          )
          VALUES (
            ${cycleId}, ${userId}, ${commodityName}, ${landArea}, ${landUnit},
            ${plantingDays}, ${targetYieldKg}, ${targetPricePerKg}
          )
        `;
      }

      await sql`DELETE FROM th_cost_items WHERE cycle_id = ${cycleId} AND user_id = ${userId}`;

      for (const fc of normalizedFixed) {
        const dbItemId = `${cycleId}__${fc.id}`;
        await sql`
          INSERT INTO th_cost_items (
            id, cycle_id, user_id, cost_type, category, item_name, quantity, unit, unit_price
          )
          VALUES (
            ${dbItemId}, ${cycleId}, ${userId}, 'fixed', 'Biaya Tetap', ${fc.item_name}, 1, 'musim', ${fc.amount}
          )
        `;
      }

      for (const vc of normalizedVariable) {
        const dbItemId = `${cycleId}__${vc.id}`;
        await sql`
          INSERT INTO th_cost_items (
            id, cycle_id, user_id, cost_type, category, item_name, quantity, unit, unit_price
          )
          VALUES (
            ${dbItemId}, ${cycleId}, ${userId}, 'variable', ${vc.category}, ${vc.item_name}, ${vc.quantity}, ${vc.unit}, ${vc.unit_price}
          )
        `;
      }

      const saved: FarmCycleDto = {
        id: cycleId,
        user_id: userId,
        commodity_name: commodityName,
        land_area: landArea,
        land_unit: landUnit,
        planting_days: plantingDays,
        target_yield_kg: targetYieldKg,
        target_price_per_kg: targetPricePerKg,
        fixed_costs: normalizedFixed,
        variable_costs: normalizedVariable,
        created_at:
          existing.length > 0
            ? toIsoString((existing[0] as Record<string, unknown>).created_at)
            : nowIso,
        updated_at: nowIso,
      };
      return { status: 200, saved };
    }

    const mem = getMemoryDb();
    const existing = mem.cycles.get(cycleId);
    if (existing && existing.user_id !== userId) {
      return { status: 403, error: 'Anda tidak memiliki akses ke data lahan ini.' };
    }
    const saved: FarmCycleDto = {
      id: cycleId,
      user_id: userId,
      commodity_name: commodityName,
      land_area: landArea,
      land_unit: landUnit,
      planting_days: plantingDays,
      target_yield_kg: targetYieldKg,
      target_price_per_kg: targetPricePerKg,
      fixed_costs: normalizedFixed,
      variable_costs: normalizedVariable,
      created_at: existing?.created_at ?? nowIso,
      updated_at: nowIso,
    };
    mem.cycles.set(cycleId, saved);
    return { status: 200, saved };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('saveUserCycle error:', err);
    return { status: 500, error: 'Gagal menyimpan data RAB ke database.' };
  }
}

export async function deleteUserCycle(
  userId: string,
  cycleId: string
): Promise<{ status: number; error?: string }> {
  const safeId = sanitizeId(cycleId, 'cycle');
  try {
    const sql = await getPostgresClient();
    if (sql) {
      await sql`DELETE FROM th_farm_cycles WHERE id = ${safeId} AND user_id = ${userId}`;
      return { status: 200 };
    }
    const mem = getMemoryDb();
    const existing = mem.cycles.get(safeId);
    if (existing && existing.user_id === userId) {
      mem.cycles.delete(safeId);
    }
    return { status: 200 };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('deleteUserCycle error:', err);
    return { status: 500, error: 'Gagal menghapus data lahan.' };
  }
}

export async function listUserExpenses(
  userId: string,
  cycleId: string
): Promise<{ status: number; expenses?: ActualExpenseDto[]; error?: string }> {
  const safeCycleId = sanitizeId(cycleId, 'cycle');
  try {
    const sql = await getPostgresClient();
    if (sql) {
      const rows = await sql`
        SELECT id, cycle_id, user_id, expense_date, category, description, amount, created_at
        FROM th_actual_expenses
        WHERE user_id = ${userId} AND cycle_id = ${safeCycleId}
        ORDER BY expense_date DESC, created_at DESC
      `;
      const expenses: ActualExpenseDto[] = (rows as Record<string, unknown>[]).map((r) => ({
        id: String(r.id),
        cycle_id: String(r.cycle_id),
        user_id: String(r.user_id),
        expense_date: String(r.expense_date),
        category: String(r.category),
        description: String(r.description),
        amount: Number(r.amount ?? 0),
        created_at: toIsoString(r.created_at),
      }));
      return { status: 200, expenses };
    }

    const mem = getMemoryDb();
    const expenses = Array.from(mem.expenses.values())
      .filter((e) => e.user_id === userId && e.cycle_id === safeCycleId)
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
    return { status: 200, expenses };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('listUserExpenses error:', err);
    return { status: 500, error: 'Gagal memuat catatan pengeluaran.' };
  }
}

export async function addUserExpense(
  userId: string,
  body: Record<string, unknown>
): Promise<{ status: number; expense?: ActualExpenseDto; error?: string }> {
  const safeCycleId = sanitizeId(body.cycle_id, 'cycle');
  const expenseDateRaw = typeof body.expense_date === 'string' ? body.expense_date.trim() : '';
  const expenseDate = /^\d{4}-\d{2}-\d{2}$/.test(expenseDateRaw)
    ? expenseDateRaw
    : new Date().toISOString().slice(0, 10);
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 64)
      : 'Operasional/Angkut';
  const description =
    typeof body.description === 'string' && body.description.trim()
      ? body.description.trim().slice(0, 240)
      : '';
  const amount = Math.max(1, Math.min(10000000000, Number(body.amount ?? 0) || 0));

  if (!description || !(Number(body.amount ?? 0) > 0)) {
    return { status: 400, error: 'Keterangan dan nominal pengeluaran wajib diisi.' };
  }

  const expId = `exp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
  const nowIso = new Date().toISOString();

  const cycleHint = (body.active_cycle ?? {}) as Record<string, unknown>;
  const hintCommodity =
    typeof cycleHint.commodity_name === 'string' && cycleHint.commodity_name.trim()
      ? cycleHint.commodity_name.trim().slice(0, 160)
      : 'Lahan Budidaya Aktif';
  const hintArea = Math.max(0, Number(cycleHint.land_area ?? 1) || 1);
  const hintUnit = sanitizeLandUnit(cycleHint.land_unit);
  const hintDays = Math.max(1, Math.min(3650, Math.round(Number(cycleHint.planting_days ?? 90) || 90)));
  const hintYield = Math.max(0, Number(cycleHint.target_yield_kg ?? 0) || 0);
  const hintPrice = Math.max(0, Number(cycleHint.target_price_per_kg ?? 0) || 0);

  try {
    const sql = await getPostgresClient();
    if (sql) {
      const existingCycle = await sql`
        SELECT user_id FROM th_farm_cycles WHERE id = ${safeCycleId} LIMIT 1
      `;
      if (
        existingCycle.length > 0 &&
        String((existingCycle[0] as Record<string, unknown>).user_id) !== userId
      ) {
        return { status: 403, error: 'Anda tidak memiliki akses ke siklus lahan ini.' };
      }
      if (existingCycle.length === 0) {
        await sql`
          INSERT INTO th_farm_cycles (
            id, user_id, commodity_name, land_area, land_unit,
            planting_days, target_yield_kg, target_price_per_kg
          )
          VALUES (
            ${safeCycleId}, ${userId}, ${hintCommodity}, ${hintArea}, ${hintUnit},
            ${hintDays}, ${hintYield}, ${hintPrice}
          )
        `;
      }

      await sql`
        INSERT INTO th_actual_expenses (
          id, cycle_id, user_id, expense_date, category, description, amount
        )
        VALUES (
          ${expId}, ${safeCycleId}, ${userId}, ${expenseDate}, ${category}, ${description}, ${amount}
        )
      `;
    } else {
      const mem = getMemoryDb();
      const existingCycle = mem.cycles.get(safeCycleId);
      if (existingCycle && existingCycle.user_id !== userId) {
        return { status: 403, error: 'Anda tidak memiliki akses ke siklus lahan ini.' };
      }
      if (!existingCycle) {
        mem.cycles.set(safeCycleId, {
          id: safeCycleId,
          user_id: userId,
          commodity_name: hintCommodity,
          land_area: hintArea,
          land_unit: hintUnit,
          planting_days: hintDays,
          target_yield_kg: hintYield,
          target_price_per_kg: hintPrice,
          fixed_costs: [],
          variable_costs: [],
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
      mem.expenses.set(expId, {
        id: expId,
        cycle_id: safeCycleId,
        user_id: userId,
        expense_date: expenseDate,
        category,
        description,
        amount,
        created_at: nowIso,
      });
    }

    return {
      status: 200,
      expense: {
        id: expId,
        cycle_id: safeCycleId,
        user_id: userId,
        expense_date: expenseDate,
        category,
        description,
        amount,
        created_at: nowIso,
      },
    };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('addUserExpense error:', err);
    return { status: 500, error: 'Gagal menyimpan pengeluaran lapangan.' };
  }
}

export async function deleteUserExpense(
  userId: string,
  expenseId: string
): Promise<{ status: number; error?: string }> {
  const safeId = sanitizeId(expenseId, 'exp');
  try {
    const sql = await getPostgresClient();
    if (sql) {
      await sql`DELETE FROM th_actual_expenses WHERE id = ${safeId} AND user_id = ${userId}`;
      return { status: 200 };
    }
    const mem = getMemoryDb();
    const existing = mem.expenses.get(safeId);
    if (existing && existing.user_id === userId) {
      mem.expenses.delete(safeId);
    }
    return { status: 200 };
  } catch (err) {
    if (err instanceof DbNotConfiguredError) {
      return { status: 503, error: err.message };
    }
    console.error('deleteUserExpense error:', err);
    return { status: 500, error: 'Gagal menghapus pengeluaran.' };
  }
}
