import type {
  ActualExpense,
  FarmCycle,
  FinancialSummary,
  LandUnit,
  SensitivityParams,
} from '../types/agri';

export const LAND_UNIT_META: Record<LandUnit, { label: string; shortLabel: string; m2Factor: number }> = {
  ha: { label: 'Hektare (ha)', shortLabel: 'ha', m2Factor: 10000 },
  rantai: { label: 'Rantai (400 m²)', shortLabel: 'rantai', m2Factor: 400 },
  patok: { label: 'Patok / Borongan (1.400 m²)', shortLabel: 'patok', m2Factor: 1400 },
  m2: { label: 'Meter Persegi (m²)', shortLabel: 'm²', m2Factor: 1 },
};

export function convertToSquareMeters(area: number | null | undefined, unit: LandUnit): number {
  const safeArea = typeof area === 'number' && Number.isFinite(area) && area > 0 ? area : 0;
  return safeArea * LAND_UNIT_META[unit].m2Factor;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '-' : '';
  const formatted = Math.abs(safe).toLocaleString('id-ID');
  return `${sign}Rp${formatted}`;
}

export function formatNumberID(value: number, decimals = 0): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function calculateFinancialSummary(cycle: FarmCycle): FinancialSummary {
  const landAreaM2 = convertToSquareMeters(cycle.land_area, cycle.land_unit);

  const totalFixedCost = cycle.fixed_costs.reduce((sum, item) => {
    const val = typeof item.amount === 'number' && Number.isFinite(item.amount) && item.amount > 0 ? item.amount : 0;
    return sum + val;
  }, 0);

  let saprodiCost = 0;
  let laborAndOpsCost = 0;

  for (const item of cycle.variable_costs) {
    const qty = typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
    const price = typeof item.unit_price === 'number' && Number.isFinite(item.unit_price) && item.unit_price > 0 ? item.unit_price : 0;
    const subtotal = qty * price;
    if (
      item.category === 'Benih/Bibit' ||
      item.category === 'Pupuk' ||
      item.category === 'Pestisida/Herbisida'
    ) {
      saprodiCost += subtotal;
    } else {
      laborAndOpsCost += subtotal;
    }
  }

  const totalVariableCost = saprodiCost + laborAndOpsCost;
  const totalProductionCost = totalFixedCost + totalVariableCost;

  const targetYield =
    typeof cycle.target_yield_kg === 'number' && Number.isFinite(cycle.target_yield_kg) && cycle.target_yield_kg > 0
      ? cycle.target_yield_kg
      : 0;
  const targetPrice =
    typeof cycle.target_price_per_kg === 'number' &&
    Number.isFinite(cycle.target_price_per_kg) &&
    cycle.target_price_per_kg > 0
      ? cycle.target_price_per_kg
      : 0;

  const hppPerKg = targetYield > 0 ? totalProductionCost / targetYield : 0;
  const projectedRevenue = targetYield * targetPrice;
  const netProfit = projectedRevenue - totalProductionCost;
  const rcRatio = totalProductionCost > 0 ? projectedRevenue / totalProductionCost : 0;
  const isFeasible = rcRatio > 1.0;

  const bepVolumeKg = targetPrice > 0 ? totalProductionCost / targetPrice : 0;
  const bepPricePerKg = targetYield > 0 ? totalProductionCost / targetYield : 0;

  const fixedCostSharePct = totalProductionCost > 0 ? (totalFixedCost / totalProductionCost) * 100 : 0;
  const saprodiSharePct = totalProductionCost > 0 ? (saprodiCost / totalProductionCost) * 100 : 0;
  const laborOpsSharePct = totalProductionCost > 0 ? (laborAndOpsCost / totalProductionCost) * 100 : 0;

  return {
    landAreaM2,
    totalFixedCost,
    totalVariableCost,
    totalProductionCost,
    saprodiCost,
    laborAndOpsCost,
    fixedCostSharePct,
    saprodiSharePct,
    laborOpsSharePct,
    hppPerKg,
    projectedRevenue,
    netProfit,
    rcRatio,
    isFeasible,
    bepVolumeKg,
    bepPricePerKg,
  };
}

export function calculateSensitivitySummary(
  cycle: FarmCycle,
  params: SensitivityParams
): FinancialSummary {
  const saprodiMultiplier = 1 + params.saprodiChangePct / 100;
  const yieldMultiplier = 1 + params.yieldChangePct / 100;
  const priceMultiplier = 1 + params.priceChangePct / 100;

  const simulatedCycle: FarmCycle = {
    ...cycle,
    target_yield_kg: Math.max(0, (cycle.target_yield_kg ?? 0) * yieldMultiplier),
    target_price_per_kg: Math.max(0, (cycle.target_price_per_kg ?? 0) * priceMultiplier),
    variable_costs: cycle.variable_costs.map((item) => {
      const isSaprodi =
        item.category === 'Benih/Bibit' ||
        item.category === 'Pupuk' ||
        item.category === 'Pestisida/Herbisida';
      return isSaprodi
        ? { ...item, unit_price: Math.max(0, (item.unit_price ?? 0) * saprodiMultiplier) }
        : item;
    }),
  };

  return calculateFinancialSummary(simulatedCycle);
}

export interface BudgetVariance {
  plannedBudget: number;
  totalActual: number;
  remainingBudget: number;
  utilizationPct: number;
  isOverBudget: boolean;
}

export function calculateBudgetVariance(
  cycle: FarmCycle,
  expenses: ActualExpense[]
): BudgetVariance {
  const summary = calculateFinancialSummary(cycle);
  const plannedBudget = summary.totalProductionCost;
  const totalActual = expenses.reduce((sum, exp) => {
    const val = Number.isFinite(exp.amount) && exp.amount > 0 ? exp.amount : 0;
    return sum + val;
  }, 0);
  const remainingBudget = plannedBudget - totalActual;
  const utilizationPct = plannedBudget > 0 ? (totalActual / plannedBudget) * 100 : 0;

  return {
    plannedBudget,
    totalActual,
    remainingBudget,
    utilizationPct,
    isOverBudget: totalActual > plannedBudget,
  };
}

function escapeCsvField(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateRabCsv(cycle: FarmCycle): string {
  const summary = calculateFinancialSummary(cycle);
  const lines: string[] = [];

  lines.push('DOKUMEN RENCANA ANGGARAN BIAYA (RAB) USAHA TANI - TANIHITUNG');
  lines.push(`Komoditas,${escapeCsvField(cycle.commodity_name)}`);
  lines.push(
    `Luas Lahan,${cycle.land_area ?? 0} ${LAND_UNIT_META[cycle.land_unit].shortLabel} (${summary.landAreaM2} m2)`
  );
  lines.push(`Estimasi Masa Tanam,${cycle.planting_days ?? 0} Hari`);
  lines.push(`Target Panen,${cycle.target_yield_kg ?? 0} kg`);
  lines.push(`Proyeksi Harga Jual Petani,${cycle.target_price_per_kg ?? 0} Rp/kg`);
  lines.push('');

  lines.push('Jenis Biaya,Kategori,Nama Komponen,Volume,Satuan,Harga Satuan (Rp),Subtotal (Rp)');

  for (const fc of cycle.fixed_costs) {
    const fcAmt = fc.amount ?? 0;
    lines.push(
      [
        'Biaya Tetap',
        'Tetap',
        escapeCsvField(fc.item_name),
        1,
        'musim',
        fcAmt,
        fcAmt,
      ].join(',')
    );
  }

  for (const vc of cycle.variable_costs) {
    const vcQty = vc.quantity ?? 0;
    const vcPrice = vc.unit_price ?? 0;
    const subtotal = vcQty * vcPrice;
    lines.push(
      [
        'Biaya Variabel',
        escapeCsvField(vc.category),
        escapeCsvField(vc.item_name),
        vcQty,
        escapeCsvField(vc.unit),
        vcPrice,
        subtotal,
      ].join(',')
    );
  }

  lines.push('');
  lines.push('RINGKASAN KELAYAKAN FINANSIAL');
  lines.push(`Total Biaya Tetap,${summary.totalFixedCost}`);
  lines.push(`Total Biaya Variabel,${summary.totalVariableCost}`);
  lines.push(`Total Biaya Produksi,${summary.totalProductionCost}`);
  lines.push(`HPP per kg,${Math.round(summary.hppPerKg)}`);
  lines.push(`Proyeksi Pendapatan Kotor,${Math.round(summary.projectedRevenue)}`);
  lines.push(`Proyeksi Laba/Rugi Bersih,${Math.round(summary.netProfit)}`);
  lines.push(`R/C Ratio,${summary.rcRatio.toFixed(2)}`);
  lines.push(`BEP Volume (kg),${Math.round(summary.bepVolumeKg)}`);
  lines.push(`BEP Harga (Rp/kg),${Math.round(summary.bepPricePerKg)}`);
  lines.push(`Status Kelayakan,${summary.isFeasible ? 'Layak (> 1.0)' : 'Tidak Layak (< 1.0)'}`);

  return lines.join('\n');
}
