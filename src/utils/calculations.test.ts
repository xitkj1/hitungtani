import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBudgetVariance,
  calculateFinancialSummary,
  calculateSensitivitySummary,
  convertToSquareMeters,
  formatRupiah,
  generateRabCsv,
} from './calculations';
import type { ActualExpense, FarmCycle } from '../types/agri';

const sampleCycle: FarmCycle = {
  id: 'cycle-test-1',
  commodity_name: 'Cabai Merah Keriting',
  land_area: 1,
  land_unit: 'rantai',
  planting_days: 90,
  target_yield_kg: 500,
  target_price_per_kg: 28000,
  fixed_costs: [
    { id: 'f1', item_name: 'Sewa Lahan 1 Musim', amount: 1000000 },
    { id: 'f2', item_name: 'Penyusutan Mulsa & Alat', amount: 500000 },
  ],
  variable_costs: [
    {
      id: 'v1',
      category: 'Benih/Bibit',
      item_name: 'Bibit Cabai Hibrida',
      quantity: 1000,
      unit: 'unit',
      unit_price: 800,
    },
    {
      id: 'v2',
      category: 'Pupuk',
      item_name: 'NPK Phonska & Kandang',
      quantity: 4,
      unit: 'sak',
      unit_price: 300000,
    },
    {
      id: 'v3',
      category: 'Tenaga Kerja',
      item_name: 'Olah Tanah, Tanam & Panen',
      quantity: 25,
      unit: 'HOK',
      unit_price: 100000,
    },
  ],
  created_at: '2026-01-01T00:00:00Z',
};

test('convertToSquareMeters converts Indonesian land units accurately', () => {
  assert.equal(convertToSquareMeters(1, 'ha'), 10000);
  assert.equal(convertToSquareMeters(1, 'rantai'), 400);
  assert.equal(convertToSquareMeters(2, 'patok'), 2800);
  assert.equal(convertToSquareMeters(750, 'm2'), 750);
});

test('calculateFinancialSummary computes costs, HPP, BEP, profit, and R/C ratio accurately', () => {
  const s = calculateFinancialSummary(sampleCycle);
  // Fixed: 1.500.000
  // Saprodi: 800.000 + 1.200.000 = 2.000.000
  // Labor: 2.500.000
  // Total cost: 6.000.000
  assert.equal(s.landAreaM2, 400);
  assert.equal(s.totalFixedCost, 1500000);
  assert.equal(s.saprodiCost, 2000000);
  assert.equal(s.laborAndOpsCost, 2500000);
  assert.equal(s.totalVariableCost, 4500000);
  assert.equal(s.totalProductionCost, 6000000);
  // HPP: 6.000.000 / 500 = 12.000
  assert.equal(s.hppPerKg, 12000);
  // Revenue: 500 * 28.000 = 14.000.000
  assert.equal(s.projectedRevenue, 14000000);
  // Net profit: 8.000.000
  assert.equal(s.netProfit, 8000000);
  // R/C ratio: 14 / 6 = 2.3333...
  assert.ok(Math.abs(s.rcRatio - 14 / 6) < 0.0001);
  assert.equal(s.isFeasible, true);
  // BEP volume: 6.000.000 / 28.000 = 214.2857
  assert.ok(Math.abs(s.bepVolumeKg - 6000000 / 28000) < 0.01);
  // BEP price: 12.000
  assert.equal(s.bepPricePerKg, 12000);
});

test('calculateFinancialSummary handles zero yield and zero price without NaN/Infinity', () => {
  const zeroCycle: FarmCycle = {
    ...sampleCycle,
    target_yield_kg: 0,
    target_price_per_kg: 0,
  };
  const s = calculateFinancialSummary(zeroCycle);
  assert.equal(s.hppPerKg, 0);
  assert.equal(s.bepVolumeKg, 0);
  assert.equal(s.bepPricePerKg, 0);
  assert.equal(s.rcRatio, 0);
  assert.equal(s.isFeasible, false);
});

test('calculateSensitivitySummary adjusts saprodi prices, yield, and selling price', () => {
  const sim = calculateSensitivitySummary(sampleCycle, {
    saprodiChangePct: 50, // Saprodi 2.000.000 -> 3.000.000 (+1.000.000), Total cost -> 7.000.000
    yieldChangePct: -20, // 500 -> 400 kg
    priceChangePct: -10, // 28.000 -> 25.200
  });
  assert.equal(sim.saprodiCost, 3000000);
  assert.equal(sim.totalProductionCost, 7000000);
  assert.equal(sim.projectedRevenue, 400 * 25200);
  assert.equal(sim.netProfit, 400 * 25200 - 7000000);
  assert.equal(sim.hppPerKg, 7000000 / 400);
});

test('calculateBudgetVariance flags over-budget realization accurately', () => {
  const expenses: ActualExpense[] = [
    {
      id: 'e1',
      cycle_id: 'cycle-test-1',
      expense_date: '2026-01-10',
      category: 'Pupuk',
      description: 'Tambahan NPK Susulan',
      amount: 3500000,
      created_at: '2026-01-10T00:00:00Z',
    },
    {
      id: 'e2',
      cycle_id: 'cycle-test-1',
      expense_date: '2026-01-12',
      category: 'Tenaga Kerja',
      description: 'Upah Petik',
      amount: 3000000,
      created_at: '2026-01-12T00:00:00Z',
    },
  ];
  const variance = calculateBudgetVariance(sampleCycle, expenses);
  assert.equal(variance.plannedBudget, 6000000);
  assert.equal(variance.totalActual, 6500000);
  assert.equal(variance.remainingBudget, -500000);
  assert.equal(variance.isOverBudget, true);
});

test('formatRupiah and generateRabCsv output expected Indonesian strings', () => {
  assert.equal(formatRupiah(1500000), 'Rp1.500.000');
  assert.equal(formatRupiah(-250000), '-Rp250.000');
  const csv = generateRabCsv(sampleCycle);
  assert.ok(csv.includes('Cabai Merah Keriting'));
  assert.ok(csv.includes('Biaya Tetap'));
  assert.ok(csv.includes('Biaya Variabel'));
  assert.ok(csv.includes('R/C Ratio'));
});

test('calculateFinancialSummary handles blank/null form fields cleanly without NaN', () => {
  const blankCycle: FarmCycle = {
    id: 'blank-1',
    commodity_name: '',
    land_area: null,
    land_unit: 'ha',
    planting_days: null,
    target_yield_kg: null,
    target_price_per_kg: null,
    fixed_costs: [{ id: 'f0', item_name: '', amount: null }],
    variable_costs: [
      {
        id: 'v0',
        category: 'Benih/Bibit',
        item_name: '',
        quantity: null,
        unit: 'kg',
        unit_price: null,
      },
    ],
    created_at: '2026-01-01T00:00:00Z',
  };
  const s = calculateFinancialSummary(blankCycle);
  assert.equal(s.landAreaM2, 0);
  assert.equal(s.totalProductionCost, 0);
  assert.equal(s.hppPerKg, 0);
  assert.equal(s.netProfit, 0);
  assert.equal(s.rcRatio, 0);
});
