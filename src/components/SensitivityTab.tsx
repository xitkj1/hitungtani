import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import {
  calculateFinancialSummary,
  calculateSensitivitySummary,
  formatNumberID,
  formatRupiah,
} from '../utils/calculations';
import { ProGateOverlay } from './ProGateOverlay';
import type { FarmCycle, PlanTier, SensitivityParams } from '../types/agri';

interface SensitivityTabProps {
  cycle: FarmCycle;
  planTier: PlanTier;
  onOpenPricingModal: () => void;
}

const DEFAULT_PARAMS: SensitivityParams = {
  saprodiChangePct: 0,
  yieldChangePct: 0,
  priceChangePct: 0,
};

export function SensitivityTab({ cycle, planTier, onOpenPricingModal }: SensitivityTabProps) {
  const hasPro = planTier === 'pro' || planTier === 'poktan';
  const [params, setParams] = useState<SensitivityParams>(DEFAULT_PARAMS);

  const normal = calculateFinancialSummary(cycle);
  const simulated = calculateSensitivitySummary(cycle, params);
  const profitDiff = simulated.netProfit - normal.netProfit;

  const formatDeltaPct = (val: number) => (val > 0 ? `+${val}%` : `${val}%`);

  const content = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Sliders Panel */}
      <section className="lg:col-span-5 bg-white border border-[#E2E6E1] rounded-xl p-5 space-y-5">
        <div className="flex items-start justify-between gap-2 pb-3.5 border-b border-[#E2E6E1]">
          <div>
            <h2 className="text-base font-bold text-[#141A15]">
              Simulasi Risiko &amp; Sensitivitas
            </h2>
            <p className="text-xs text-[#526056] mt-0.5">
              Uji ketahanan usaha tani terhadap kenaikan harga pupuk, penurunan panen, atau anjloknya harga jual.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setParams(DEFAULT_PARAMS)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#526056] hover:text-[#141A15] bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        {/* Slider 1: Harga Pupuk & Saprodi */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="slider-saprodi" className="text-xs font-semibold text-[#141A15]">
              Perubahan Harga Pupuk &amp; Saprodi
            </label>
            <span
              className={`font-mono-tabular text-xs font-bold ${
                params.saprodiChangePct > 0
                  ? 'text-[#B45309]'
                  : params.saprodiChangePct < 0
                  ? 'text-[#15803D]'
                  : 'text-[#141A15]'
              }`}
            >
              {formatDeltaPct(params.saprodiChangePct)}
            </span>
          </div>
          <input
            id="slider-saprodi"
            type="range"
            min={-20}
            max={50}
            step={5}
            value={params.saprodiChangePct}
            onChange={(e) =>
              setParams((prev) => ({ ...prev, saprodiChangePct: Number(e.target.value) }))
            }
            className="w-full tani-range"
          />
          <div className="flex justify-between text-[11px] text-[#526056] font-mono-tabular mt-1">
            <span>-20%</span>
            <span>0% (Normal)</span>
            <span>+50%</span>
          </div>
        </div>

        {/* Slider 2: Volume Hasil Panen */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="slider-yield" className="text-xs font-semibold text-[#141A15]">
              Perubahan Volume Hasil Panen
            </label>
            <span
              className={`font-mono-tabular text-xs font-bold ${
                params.yieldChangePct < 0
                  ? 'text-[#B91C1C]'
                  : params.yieldChangePct > 0
                  ? 'text-[#15803D]'
                  : 'text-[#141A15]'
              }`}
            >
              {formatDeltaPct(params.yieldChangePct)}
            </span>
          </div>
          <input
            id="slider-yield"
            type="range"
            min={-50}
            max={30}
            step={5}
            value={params.yieldChangePct}
            onChange={(e) =>
              setParams((prev) => ({ ...prev, yieldChangePct: Number(e.target.value) }))
            }
            className="w-full tani-range"
          />
          <div className="flex justify-between text-[11px] text-[#526056] font-mono-tabular mt-1">
            <span>-50% (Gagal Sebagian)</span>
            <span>0%</span>
            <span>+30%</span>
          </div>
        </div>

        {/* Slider 3: Harga Jual Panen */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="slider-price" className="text-xs font-semibold text-[#141A15]">
              Perubahan Harga Jual Panen
            </label>
            <span
              className={`font-mono-tabular text-xs font-bold ${
                params.priceChangePct < 0
                  ? 'text-[#B91C1C]'
                  : params.priceChangePct > 0
                  ? 'text-[#15803D]'
                  : 'text-[#141A15]'
              }`}
            >
              {formatDeltaPct(params.priceChangePct)}
            </span>
          </div>
          <input
            id="slider-price"
            type="range"
            min={-40}
            max={40}
            step={5}
            value={params.priceChangePct}
            onChange={(e) =>
              setParams((prev) => ({ ...prev, priceChangePct: Number(e.target.value) }))
            }
            className="w-full tani-range"
          />
          <div className="flex justify-between text-[11px] text-[#526056] font-mono-tabular mt-1">
            <span>-40% (Anjlok)</span>
            <span>0%</span>
            <span>+40%</span>
          </div>
        </div>

        {/* Quick Stress Test Presets */}
        <div className="pt-3 border-t border-[#E2E6E1]">
          <span className="text-xs font-semibold text-[#526056] block mb-2">
            Skenario Uji Cepat:
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setParams({ saprodiChangePct: 30, yieldChangePct: -20, priceChangePct: 0 })
              }
              className="px-2.5 py-1.5 text-xs font-medium bg-[#F7F8F6] hover:bg-[#EEF1EC] border border-[#E2E6E1] rounded-md text-[#141A15] cursor-pointer"
            >
              Pupuk +30% &amp; Panen -20%
            </button>
            <button
              type="button"
              onClick={() =>
                setParams({ saprodiChangePct: 0, yieldChangePct: 0, priceChangePct: -30 })
              }
              className="px-2.5 py-1.5 text-xs font-medium bg-[#F7F8F6] hover:bg-[#EEF1EC] border border-[#E2E6E1] rounded-md text-[#141A15] cursor-pointer"
            >
              Harga Panen Anjlok -30%
            </button>
          </div>
        </div>
      </section>

      {/* Side-by-Side Comparison */}
      <section className="lg:col-span-7 bg-white border border-[#E2E6E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6E1] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#141A15]">
              Perbandingan Skenario Normal vs. Simulasi
            </h3>
            <p className="text-xs text-[#526056] mt-0.5">
              Dampak langsung terhadap HPP, laba bersih, dan kelayakan R/C Ratio ({cycle.commodity_name}).
            </p>
          </div>
          <span
            data-testid="sim-feasibility-badge"
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
              simulated.isFeasible
                ? 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25'
                : 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25'
            }`}
          >
            Simulasi: {simulated.isFeasible ? 'Layak (> 1,0)' : 'Tidak Layak (< 1,0)'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F8F6] border-b border-[#E2E6E1] text-xs font-semibold text-[#526056]">
                <th className="py-3 px-4">Indikator Finansial</th>
                <th className="py-3 px-4 text-right">Skenario Normal</th>
                <th className="py-3 px-4 text-right">Skenario Simulasi</th>
                <th className="py-3 px-4 text-right">Selisih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E1] text-sm">
              <tr>
                <td className="py-3 px-4 font-medium text-[#141A15]">Total Biaya Produksi</td>
                <td className="py-3 px-4 font-mono-tabular text-right text-[#526056]">
                  {formatRupiah(normal.totalProductionCost)}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-right font-semibold text-[#141A15]">
                  {formatRupiah(simulated.totalProductionCost)}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-right text-xs text-[#526056]">
                  {formatRupiah(simulated.totalProductionCost - normal.totalProductionCost)}
                </td>
              </tr>

              <tr>
                <td className="py-3 px-4 font-medium text-[#141A15]">HPP per Kilogram</td>
                <td className="py-3 px-4 font-mono-tabular text-right text-[#526056]">
                  {formatRupiah(normal.hppPerKg)}
                </td>
                <td
                  data-testid="sim-hpp"
                  className="py-3 px-4 font-mono-tabular text-right font-semibold text-[#141A15]"
                >
                  {formatRupiah(simulated.hppPerKg)}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-right text-xs text-[#526056]">
                  {formatRupiah(simulated.hppPerKg - normal.hppPerKg)}
                </td>
              </tr>

              <tr>
                <td className="py-3 px-4 font-medium text-[#141A15]">Proyeksi Pendapatan Kotor</td>
                <td className="py-3 px-4 font-mono-tabular text-right text-[#526056]">
                  {formatRupiah(normal.projectedRevenue)}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-right font-semibold text-[#141A15]">
                  {formatRupiah(simulated.projectedRevenue)}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-right text-xs text-[#526056]">
                  {formatRupiah(simulated.projectedRevenue - normal.projectedRevenue)}
                </td>
              </tr>

              <tr className="bg-[#F7F8F6]/60">
                <td className="py-3.5 px-4 font-bold text-[#141A15]">Laba / Rugi Bersih</td>
                <td className="py-3.5 px-4 font-mono-tabular text-right font-semibold text-[#141A15]">
                  {formatRupiah(normal.netProfit)}
                </td>
                <td
                  data-testid="sim-net-profit"
                  className={`py-3.5 px-4 font-mono-tabular text-right font-bold ${
                    simulated.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {formatRupiah(simulated.netProfit)}
                </td>
                <td
                  className={`py-3.5 px-4 font-mono-tabular text-right text-xs font-semibold ${
                    profitDiff >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {profitDiff >= 0 ? `+${formatRupiah(profitDiff)}` : formatRupiah(profitDiff)}
                </td>
              </tr>

              <tr>
                <td className="py-3 px-4 font-bold text-[#141A15]">R/C Ratio</td>
                <td className="py-3 px-4 font-mono-tabular text-right font-semibold text-[#141A15]">
                  {formatNumberID(normal.rcRatio, 2)}
                </td>
                <td
                  data-testid="sim-rc-ratio"
                  className={`py-3 px-4 font-mono-tabular text-right font-bold ${
                    simulated.isFeasible ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {formatNumberID(simulated.rcRatio, 2)}
                </td>
                <td className="py-3 px-4 font-mono-tabular text-right text-xs text-[#526056]">
                  {formatNumberID(simulated.rcRatio - normal.rcRatio, 2)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );

  if (!hasPro) {
    return (
      <ProGateOverlay
        featureTitle="Simulasi Risiko & Sensitivitas Harga"
        featureDescription="Uji ketahanan usaha tani terhadap kenaikan harga pupuk hingga +50%, penurunan panen, dan fluktuasi harga jual sebelum musim tanam dimulai."
        onUpgradeClick={onOpenPricingModal}
      >
        {content}
      </ProGateOverlay>
    );
  }

  return content;
}
