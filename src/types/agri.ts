export type LandUnit = 'ha' | 'rantai' | 'patok' | 'm2';

export type CostCategory =
  | 'Benih/Bibit'
  | 'Pupuk'
  | 'Pestisida/Herbisida'
  | 'Tenaga Kerja'
  | 'Operasional/Angkut';

export type CostUnit = 'kg' | 'liter' | 'sak' | 'HOK' | 'paket' | 'unit' | 'musim';

export type PlanTier = 'free' | 'pro' | 'poktan';

export type WorkspaceTab = 'calculator' | 'actuals' | 'sensitivity' | 'comparison';

export interface FixedCostItem {
  id: string;
  item_name: string;
  amount: number | null;
}

export interface VariableCostItem {
  id: string;
  category: CostCategory;
  item_name: string;
  quantity: number | null;
  unit: string;
  unit_price: number | null;
}

export interface FarmCycle {
  id: string;
  user_id?: string;
  commodity_name: string;
  land_area: number | null;
  land_unit: LandUnit;
  planting_days: number | null;
  target_yield_kg: number | null;
  target_price_per_kg: number | null;
  fixed_costs: FixedCostItem[];
  variable_costs: VariableCostItem[];
  created_at: string;
  updated_at?: string;
}

export interface ActualExpense {
  id: string;
  cycle_id: string;
  user_id?: string;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  created_at: string;
}

export interface FinancialSummary {
  landAreaM2: number;
  totalFixedCost: number;
  totalVariableCost: number;
  totalProductionCost: number;
  saprodiCost: number;
  laborAndOpsCost: number;
  fixedCostSharePct: number;
  saprodiSharePct: number;
  laborOpsSharePct: number;
  hppPerKg: number;
  projectedRevenue: number;
  netProfit: number;
  rcRatio: number;
  isFeasible: boolean;
  bepVolumeKg: number;
  bepPricePerKg: number;
}

export interface SensitivityParams {
  saprodiChangePct: number; // -20 to +50
  yieldChangePct: number; // -50 to +30
  priceChangePct: number; // -40 to +40
}

export interface PaymentTransaction {
  id: string;
  user_id: string;
  order_id: string;
  plan_purchased: string;
  amount: number;
  status: 'pending' | 'paid' | 'failed' | 'expired';
  gateway_ref: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface UserSubscription {
  plan_tier: PlanTier;
  valid_until: string | null;
}

export interface AppUser {
  id: string;
  email: string;
  full_name: string;
  isGuest: boolean;
}
