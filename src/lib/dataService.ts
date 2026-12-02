import type {
  ActualExpense,
  AppUser,
  FarmCycle,
  PaymentTransaction,
  UserSubscription,
} from '../types/agri';

const LOCAL_CYCLES_KEY = 'tanihitung_local_cycles_v1';
const LOCAL_EXPENSES_KEY = 'tanihitung_local_expenses_v1';
const LOCAL_SESSION_KEY = 'tanihitung_local_session_v1';
const DEMO_USER_ID = 'local-demo-petani';

// Stored strictly in JS memory (never localStorage) and paired with HttpOnly session cookie
let memoryAuthToken: string | null = null;

function isDemoUser(userId: string): boolean {
  return userId === DEMO_USER_ID;
}

function buildApiHeaders(includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'TaniHitung',
  };
  if (includeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  return headers;
}

interface AuthApiUser {
  id: string;
  username: string;
  email: string;
  full_name: string;
}

function toAppUser(apiUser: AuthApiUser): AppUser {
  return {
    id: apiUser.id,
    email: apiUser.email,
    full_name: apiUser.full_name || apiUser.username,
    isGuest: false,
  };
}

export function getStoredLocalSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AppUser;
    if (parsed && parsed.id === DEMO_USER_ID && !parsed.isGuest) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function loginLocalDemoUser(): AppUser {
  memoryAuthToken = null;
  const demoUser: AppUser = {
    id: DEMO_USER_ID,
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

export async function fetchCurrentSessionUser(): Promise<AppUser | null> {
  try {
    const res = await fetch('/api/auth', {
      method: 'GET',
      credentials: 'include',
      headers: buildApiHeaders(),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: AuthApiUser | null };
    return data.user ? toAppUser(data.user) : null;
  } catch {
    return null;
  }
}

export async function registerAccount(
  username: string,
  password: string,
  fullName?: string
): Promise<AppUser> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'TaniHitung',
    },
    body: JSON.stringify({
      action: 'register',
      username,
      password,
      full_name: fullName,
    }),
  });

  const data = (await res.json()) as {
    user?: AuthApiUser;
    token?: string;
    error?: string;
  };

  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Gagal mendaftarkan akun baru.');
  }

  memoryAuthToken = data.token ?? null;
  signOutLocalUser();
  return toAppUser(data.user);
}

export async function loginAccount(username: string, password: string): Promise<AppUser> {
  const res = await fetch('/api/auth', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'TaniHitung',
    },
    body: JSON.stringify({
      action: 'login',
      username,
      password,
    }),
  });

  const data = (await res.json()) as {
    user?: AuthApiUser;
    token?: string;
    error?: string;
  };

  if (!res.ok || !data.user) {
    throw new Error(data.error || 'Username atau password salah.');
  }

  memoryAuthToken = data.token ?? null;
  signOutLocalUser();
  return toAppUser(data.user);
}

export async function signOutAccount(): Promise<void> {
  memoryAuthToken = null;
  signOutLocalUser();
  try {
    await fetch('/api/auth', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'TaniHitung',
      },
      body: JSON.stringify({ action: 'logout' }),
    });
  } catch {
    // ignore network issues during logout
  }
}

export async function getAccessToken(userId: string): Promise<string> {
  if (memoryAuthToken && !isDemoUser(userId)) {
    return memoryAuthToken;
  }
  if (isDemoUser(userId)) {
    return `sandbox:${DEMO_USER_ID}`;
  }
  return '';
}

export async function fetchUserSubscription(userId: string): Promise<UserSubscription> {
  try {
    const res = await fetch(`/api/sandbox-account?user_id=${encodeURIComponent(userId)}`, {
      credentials: 'include',
      headers: buildApiHeaders(),
    });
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
    const res = await fetch(`/api/sandbox-account?user_id=${encodeURIComponent(userId)}`, {
      credentials: 'include',
      headers: buildApiHeaders(),
    });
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
  if (isDemoUser(userId)) {
    return readLocalCycles();
  }

  const res = await fetch('/api/cycles', {
    method: 'GET',
    credentials: 'include',
    headers: buildApiHeaders(),
  });
  const data = (await res.json()) as { cycles?: FarmCycle[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat daftar lahan.');
  }
  return data.cycles ?? [];
}

export async function saveFarmCycleToDb(
  userId: string,
  cycle: FarmCycle
): Promise<{ saved: FarmCycle; error?: string }> {
  if (isDemoUser(userId)) {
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

  try {
    const res = await fetch('/api/cycles', {
      method: 'POST',
      credentials: 'include',
      headers: buildApiHeaders(true),
      body: JSON.stringify(cycle),
    });
    const data = (await res.json()) as { saved?: FarmCycle; error?: string };
    if (!res.ok || !data.saved) {
      return {
        saved: cycle,
        error: data.error || 'Gagal menyimpan data RAB ke server.',
      };
    }
    return { saved: data.saved };
  } catch {
    return {
      saved: cycle,
      error: 'Koneksi ke server terganggu saat menyimpan data RAB.',
    };
  }
}

export async function deleteFarmCycleFromDb(userId: string, cycleId: string): Promise<void> {
  if (isDemoUser(userId)) {
    const existing = readLocalCycles().filter((c) => c.id !== cycleId);
    writeLocalCycles(existing);
    return;
  }

  const res = await fetch(`/api/cycles?id=${encodeURIComponent(cycleId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildApiHeaders(),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error || 'Gagal menghapus data lahan.');
  }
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
  if (isDemoUser(userId)) {
    return readLocalExpenses()
      .filter((e) => e.cycle_id === cycleId)
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date));
  }

  const res = await fetch(`/api/expenses?cycle_id=${encodeURIComponent(cycleId)}`, {
    method: 'GET',
    credentials: 'include',
    headers: buildApiHeaders(),
  });
  const data = (await res.json()) as { expenses?: ActualExpense[]; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal memuat catatan pengeluaran.');
  }
  return data.expenses ?? [];
}

export async function addActualExpenseToDb(
  userId: string,
  expense: Omit<ActualExpense, 'id' | 'created_at' | 'user_id'>,
  activeCycle?: FarmCycle
): Promise<ActualExpense> {
  if (isDemoUser(userId)) {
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

  const res = await fetch('/api/expenses', {
    method: 'POST',
    credentials: 'include',
    headers: buildApiHeaders(true),
    body: JSON.stringify({
      ...expense,
      active_cycle: activeCycle
        ? {
            commodity_name: activeCycle.commodity_name,
            land_area: activeCycle.land_area,
            land_unit: activeCycle.land_unit,
            planting_days: activeCycle.planting_days,
            target_yield_kg: activeCycle.target_yield_kg,
            target_price_per_kg: activeCycle.target_price_per_kg,
          }
        : undefined,
    }),
  });

  const data = (await res.json()) as { expense?: ActualExpense; error?: string };
  if (!res.ok || !data.expense) {
    throw new Error(data.error || 'Gagal menyimpan catatan pengeluaran.');
  }
  return data.expense;
}

export async function deleteActualExpenseFromDb(
  userId: string,
  _cycleId: string,
  expenseId: string
): Promise<void> {
  if (isDemoUser(userId)) {
    const remaining = readLocalExpenses().filter((e) => e.id !== expenseId);
    writeLocalExpenses(remaining);
    return;
  }

  const res = await fetch(`/api/expenses?id=${encodeURIComponent(expenseId)}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: buildApiHeaders(),
  });
  if (!res.ok) {
    const data = (await res.json()) as { error?: string };
    throw new Error(data.error || 'Gagal menghapus catatan pengeluaran.');
  }
}
