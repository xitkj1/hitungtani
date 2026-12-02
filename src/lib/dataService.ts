import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import type {
  ActualExpense,
  AppUser,
  FarmCycle,
  FixedCostItem,
  PaymentTransaction,
  UserSubscription,
  VariableCostItem,
} from '../types/agri';

const LOCAL_CYCLES_KEY = 'tanihitung_local_cycles_v1';
const LOCAL_EXPENSES_KEY = 'tanihitung_local_expenses_v1';
const LOCAL_SESSION_KEY = 'tanihitung_local_session_v1';

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return cleaned || `${prefix}-${Date.now()}`;
}

function timestampToIso(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function isFirebaseSessionUser(userId: string): boolean {
  return Boolean(auth.currentUser && auth.currentUser.uid === userId);
}

export function getStoredLocalSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppUser;
    if (parsed && parsed.id && !parsed.isGuest) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function loginLocalDemoUser(): AppUser {
  const demoUser: AppUser = {
    id: 'local-demo-petani',
    email: 'budi.santoso@tanihitung.id',
    full_name: 'Budi Santoso',
    isGuest: false,
  };
  try {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(demoUser));
  } catch {
    // ignore
  }
  return demoUser;
}

export function signOutLocalUser(): void {
  try {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch {
    // ignore
  }
}

export async function getAccessToken(userId: string): Promise<string> {
  if (auth.currentUser && auth.currentUser.uid === userId) {
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      // fallback if token refresh fails offline
    }
  }
  return `sandbox:${userId}`;
}

export async function fetchUserSubscription(userId: string): Promise<UserSubscription> {
  try {
    const res = await fetch(`/api/sandbox-account?user_id=${encodeURIComponent(userId)}`);
    if (res.ok) {
      const data = (await res.json()) as { subscription?: UserSubscription };
      if (data.subscription) {
        return {
          plan_tier: data.subscription.plan_tier ?? 'free',
          valid_until: data.subscription.valid_until ?? null,
        };
      }
    }
  } catch {
    // ignore network errors on offline fallback
  }
  return { plan_tier: 'free', valid_until: null };
}

export async function fetchPaymentTransactions(userId: string): Promise<PaymentTransaction[]> {
  try {
    const res = await fetch(`/api/sandbox-account?user_id=${encodeURIComponent(userId)}`);
    if (res.ok) {
      const data = (await res.json()) as { transactions?: PaymentTransaction[] };
      return data.transactions ?? [];
    }
  } catch {
    // ignore
  }
  return [];
}

function readLocalCycles(): FarmCycle[] {
  try {
    const raw = localStorage.getItem(LOCAL_CYCLES_KEY);
    return raw ? (JSON.parse(raw) as FarmCycle[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCycles(cycles: FarmCycle[]): void {
  try {
    localStorage.setItem(LOCAL_CYCLES_KEY, JSON.stringify(cycles));
  } catch {
    // ignore
  }
}

export async function fetchSavedCycles(userId: string): Promise<FarmCycle[]> {
  if (isFirebaseSessionUser(userId)) {
    const cyclesPath = `users/${userId}/farm_cycles`;
    try {
      const cyclesQuery = query(
        collection(db, 'users', userId, 'farm_cycles'),
        where('user_id', '==', userId)
      );
      const cycleSnaps = await getDocs(cyclesQuery);

      const cycles: FarmCycle[] = await Promise.all(
        cycleSnaps.docs.map(async (cycleDoc) => {
          const c = cycleDoc.data();
          const itemsPath = `users/${userId}/farm_cycles/${cycleDoc.id}/cost_items`;
          let itemsDocs;
          try {
            const itemsQuery = query(
              collection(db, 'users', userId, 'farm_cycles', cycleDoc.id, 'cost_items'),
              where('user_id', '==', userId)
            );
            const itemsSnap = await getDocs(itemsQuery);
            itemsDocs = itemsSnap.docs;
          } catch (err) {
            handleFirestoreError(err, OperationType.LIST, itemsPath);
          }

          const fixed_costs: FixedCostItem[] = [];
          const variable_costs: VariableCostItem[] = [];

          for (const itemDoc of itemsDocs) {
            const it = itemDoc.data();
            if (it.cost_type === 'fixed') {
              fixed_costs.push({
                id: String(it.id || itemDoc.id),
                item_name: String(it.item_name || ''),
                amount: Number(it.unit_price ?? 0) * Number(it.quantity ?? 1),
              });
            } else {
              variable_costs.push({
                id: String(it.id || itemDoc.id),
                category: (it.category as VariableCostItem['category']) || 'Benih/Bibit',
                item_name: String(it.item_name || ''),
                quantity: Number(it.quantity ?? 0),
                unit: String(it.unit || 'kg'),
                unit_price: Number(it.unit_price ?? 0),
              });
            }
          }

          return {
            id: cycleDoc.id,
            user_id: String(c.user_id || userId),
            commodity_name: String(c.commodity_name || ''),
            land_area: Number(c.land_area ?? 0),
            land_unit: (c.land_unit as FarmCycle['land_unit']) || 'ha',
            planting_days: Number(c.planting_days ?? 90),
            target_yield_kg: Number(c.target_yield_kg ?? 0),
            target_price_per_kg: Number(c.target_price_per_kg ?? 0),
            fixed_costs,
            variable_costs,
            created_at: timestampToIso(c.created_at),
            updated_at: timestampToIso(c.updated_at),
          };
        })
      );

      return cycles.sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, cyclesPath);
    }
  }

  return readLocalCycles();
}

export async function saveFarmCycleToDb(
  userId: string,
  cycle: FarmCycle
): Promise<{ saved: FarmCycle; error?: string }> {
  if (isFirebaseSessionUser(userId)) {
    const safeCycleId = sanitizeId(cycle.id, 'cycle');
    const cyclePath = `users/${userId}/farm_cycles/${safeCycleId}`;
    const cycleRef = doc(db, 'users', userId, 'farm_cycles', safeCycleId);

    const payloadBase = {
      commodity_name: (cycle.commodity_name.trim() || 'Lahan Tanpa Nama').slice(0, 160),
      land_area: Math.max(0, Number(cycle.land_area ?? 0)),
      land_unit: cycle.land_unit,
      planting_days: Math.max(1, Math.min(3650, Math.round(Number(cycle.planting_days ?? 1)))),
      target_yield_kg: Math.max(0, Number(cycle.target_yield_kg ?? 0)),
      target_price_per_kg: Math.max(0, Number(cycle.target_price_per_kg ?? 0)),
    };

    try {
      const existingSnap = await getDoc(cycleRef);
      if (existingSnap.exists()) {
        await updateDoc(cycleRef, {
          ...payloadBase,
          updated_at: serverTimestamp(),
        });
      } else {
        await setDoc(cycleRef, {
          id: safeCycleId,
          user_id: userId,
          ...payloadBase,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, cyclePath);
    }

    const itemsPath = `${cyclePath}/cost_items`;
    try {
      const existingItemsSnap = await getDocs(
        query(
          collection(db, 'users', userId, 'farm_cycles', safeCycleId, 'cost_items'),
          where('user_id', '==', userId)
        )
      );
      const batch = writeBatch(db);
      for (const oldDoc of existingItemsSnap.docs) {
        batch.delete(oldDoc.ref);
      }

      const normalizedFixed: FixedCostItem[] = [];
      cycle.fixed_costs
        .filter((fc) => fc.item_name.trim() || (fc.amount ?? 0) > 0)
        .forEach((fc, idx) => {
          const itemId = sanitizeId(fc.id || `fc-${Date.now()}-${idx}`, `fc-${idx}`);
          const itemName = (fc.item_name.trim() || 'Biaya Tetap').slice(0, 160);
          const amount = Math.max(0, Number(fc.amount ?? 0));
          normalizedFixed.push({ id: itemId, item_name: itemName, amount });
          batch.set(doc(db, 'users', userId, 'farm_cycles', safeCycleId, 'cost_items', itemId), {
            id: itemId,
            cycle_id: safeCycleId,
            user_id: userId,
            cost_type: 'fixed',
            category: 'Biaya Tetap',
            item_name: itemName,
            quantity: 1,
            unit: 'musim',
            unit_price: amount,
            created_at: serverTimestamp(),
          });
        });

      const normalizedVariable: VariableCostItem[] = [];
      cycle.variable_costs
        .filter((vc) => vc.item_name.trim() || (vc.quantity ?? 0) > 0 || (vc.unit_price ?? 0) > 0)
        .forEach((vc, idx) => {
          const itemId = sanitizeId(vc.id || `vc-${Date.now()}-${idx}`, `vc-${idx}`);
          const itemName = (vc.item_name.trim() || vc.category).slice(0, 160);
          const quantity = Math.max(0, Number(vc.quantity ?? 0));
          const unit = (vc.unit.trim() || 'unit').slice(0, 32);
          const unitPrice = Math.max(0, Number(vc.unit_price ?? 0));
          normalizedVariable.push({
            id: itemId,
            category: vc.category,
            item_name: itemName,
            quantity,
            unit,
            unit_price: unitPrice,
          });
          batch.set(doc(db, 'users', userId, 'farm_cycles', safeCycleId, 'cost_items', itemId), {
            id: itemId,
            cycle_id: safeCycleId,
            user_id: userId,
            cost_type: 'variable',
            category: String(vc.category).slice(0, 64),
            item_name: itemName,
            quantity,
            unit,
            unit_price: unitPrice,
            created_at: serverTimestamp(),
          });
        });

      await batch.commit();

      return {
        saved: {
          ...cycle,
          id: safeCycleId,
          user_id: userId,
          commodity_name: payloadBase.commodity_name,
          fixed_costs: normalizedFixed.length > 0 ? normalizedFixed : cycle.fixed_costs,
          variable_costs: normalizedVariable.length > 0 ? normalizedVariable : cycle.variable_costs,
          updated_at: new Date().toISOString(),
        },
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, itemsPath);
    }
  }

  const existing = readLocalCycles();
  const idx = existing.findIndex((c) => c.id === cycle.id);
  const now = new Date().toISOString();
  const saved: FarmCycle = {
    ...cycle,
    user_id: userId,
    updated_at: now,
    created_at: cycle.created_at || now,
  };
  if (idx >= 0) {
    existing[idx] = saved;
  } else {
    existing.unshift(saved);
  }
  writeLocalCycles(existing);
  return { saved };
}

export async function deleteFarmCycleFromDb(userId: string, cycleId: string): Promise<void> {
  if (isFirebaseSessionUser(userId)) {
    const safeCycleId = sanitizeId(cycleId, 'cycle');
    const cyclePath = `users/${userId}/farm_cycles/${safeCycleId}`;
    try {
      const [itemsSnap, expSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users', userId, 'farm_cycles', safeCycleId, 'cost_items'),
            where('user_id', '==', userId)
          )
        ),
        getDocs(
          query(
            collection(db, 'users', userId, 'farm_cycles', safeCycleId, 'actual_expenses'),
            where('user_id', '==', userId)
          )
        ),
      ]);
      const batch = writeBatch(db);
      itemsSnap.docs.forEach((d) => batch.delete(d.ref));
      expSnap.docs.forEach((d) => batch.delete(d.ref));
      batch.delete(doc(db, 'users', userId, 'farm_cycles', safeCycleId));
      await batch.commit();
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, cyclePath);
    }
  }
  const existing = readLocalCycles().filter((c) => c.id !== cycleId);
  writeLocalCycles(existing);
}

function readLocalExpenses(): ActualExpense[] {
  try {
    const raw = localStorage.getItem(LOCAL_EXPENSES_KEY);
    return raw ? (JSON.parse(raw) as ActualExpense[]) : [];
  } catch {
    return [];
  }
}

function writeLocalExpenses(expenses: ActualExpense[]): void {
  try {
    localStorage.setItem(LOCAL_EXPENSES_KEY, JSON.stringify(expenses));
  } catch {
    // ignore
  }
}

export async function fetchActualExpenses(userId: string, cycleId: string): Promise<ActualExpense[]> {
  if (isFirebaseSessionUser(userId)) {
    const safeCycleId = sanitizeId(cycleId, 'cycle');
    const expPath = `users/${userId}/farm_cycles/${safeCycleId}/actual_expenses`;
    try {
      const q = query(
        collection(db, 'users', userId, 'farm_cycles', safeCycleId, 'actual_expenses'),
        where('user_id', '==', userId)
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            cycle_id: String(data.cycle_id || safeCycleId),
            user_id: String(data.user_id || userId),
            expense_date: String(data.expense_date),
            category: String(data.category),
            description: String(data.description),
            amount: Number(data.amount),
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, expPath);
    }
  }

  return readLocalExpenses()
    .filter((e) => e.cycle_id === cycleId)
    .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
}

export async function addActualExpenseToDb(
  userId: string,
  expense: Omit<ActualExpense, 'id' | 'created_at' | 'user_id'>,
  activeCycle?: FarmCycle
): Promise<ActualExpense> {
  if (isFirebaseSessionUser(userId)) {
    const safeCycleId = sanitizeId(expense.cycle_id, 'cycle');
    const cycleRef = doc(db, 'users', userId, 'farm_cycles', safeCycleId);

    try {
      const cycleSnap = await getDoc(cycleRef);
      if (!cycleSnap.exists()) {
        await setDoc(cycleRef, {
          id: safeCycleId,
          user_id: userId,
          commodity_name: (activeCycle?.commodity_name.trim() || 'Lahan Budidaya Aktif').slice(0, 160),
          land_area: Math.max(0, Number(activeCycle?.land_area ?? 1)),
          land_unit: activeCycle?.land_unit ?? 'ha',
          planting_days: Math.max(1, Math.min(3650, Math.round(Number(activeCycle?.planting_days ?? 90)))),
          target_yield_kg: Math.max(0, Number(activeCycle?.target_yield_kg ?? 0)),
          target_price_per_kg: Math.max(0, Number(activeCycle?.target_price_per_kg ?? 0)),
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${userId}/farm_cycles/${safeCycleId}`);
    }

    const expId = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const expPath = `users/${userId}/farm_cycles/${safeCycleId}/actual_expenses/${expId}`;
    try {
      await setDoc(doc(db, 'users', userId, 'farm_cycles', safeCycleId, 'actual_expenses', expId), {
        id: expId,
        cycle_id: safeCycleId,
        user_id: userId,
        expense_date: expense.expense_date.slice(0, 10),
        category: expense.category.slice(0, 64),
        description: expense.description.trim().slice(0, 240),
        amount: Math.max(1, Number(expense.amount)),
        created_at: serverTimestamp(),
      });
      return {
        ...expense,
        id: expId,
        cycle_id: safeCycleId,
        user_id: userId,
        created_at: new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, expPath);
    }
  }

  const created: ActualExpense = {
    ...expense,
    id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    user_id: userId,
    created_at: new Date().toISOString(),
  };
  const all = readLocalExpenses();
  all.unshift(created);
  writeLocalExpenses(all);
  return created;
}

export async function deleteActualExpenseFromDb(
  userId: string,
  cycleId: string,
  expenseId: string
): Promise<void> {
  if (isFirebaseSessionUser(userId)) {
    const safeCycleId = sanitizeId(cycleId, 'cycle');
    const safeExpId = sanitizeId(expenseId, 'exp');
    const expPath = `users/${userId}/farm_cycles/${safeCycleId}/actual_expenses/${safeExpId}`;
    try {
      await deleteDoc(doc(db, 'users', userId, 'farm_cycles', safeCycleId, 'actual_expenses', safeExpId));
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, expPath);
    }
  }
  const remaining = readLocalExpenses().filter((e) => e.id !== expenseId);
  writeLocalExpenses(remaining);
}
