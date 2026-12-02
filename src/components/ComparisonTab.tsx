import {
  calculateFinancialSummary,
  formatNumberID,
  formatRupiah,
  LAND_UNIT_META,
} from '../utils/calculations';
import { ProGateOverlay } from './ProGateOverlay';
import type { FarmCycle, PlanTier } from '../types/agri';

interface ComparisonTabProps {
  savedCycles: FarmCycle[];
  activeCycle: FarmCycle;
  planTier: PlanTier;
  onOpenPricingModal: () => void;
  onSelectCycle: (cycleId: string) => void;
}

export function ComparisonTab({
  savedCycles,
  activeCycle,
  planTier,
  onOpenPricingModal,
  onSelectCycle,
}: ComparisonTabProps) {
  const hasPro = planTier === 'pro' || planTier === 'poktan';

  // Include active cycle in preview if fewer than 2 saved cycles exist
  const listToCompare: FarmCycle[] =
    savedCycles.length > 0
      ? savedCycles.some((c) => c.id === activeCycle.id)
        ? savedCycles
        : [activeCycle, ...savedCycles]
      : [activeCycle];

  const rows = listToCompare.map((cycle) => ({
    cycle,
    summary: calculateFinancialSummary(cycle),
  }));

  const maxBarValue = Math.max(
    1,
    ...rows.flatMap((r) => [
      r.summary.totalProductionCost,
      r.summary.projectedRevenue,
      Math.max(0, r.summary.netProfit),
    ])
  );

  const content = (
    <div className="space-y-6">
      {/* Bar Chart Comparison */}
      <section className="bg-white border border-[#E2E6E1] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[#E2E6E1]">
          <div>
            <h2 className="text-base font-bold text-[#141A15]">
              Perbandingan Kinerja Antar-Musim &amp; Komoditas
            </h2>
            <p className="text-xs text-[#526056] mt-0.5">
              Evaluasi efisiensi biaya, HPP per kg, dan proyeksi laba bersih lintas lahan tersimpan.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#526056]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#B45309]" /> Total Biaya
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#1B4332]" /> Pendapatan Kotor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#15803D]" /> Laba Bersih
            </span>
          </div>
        </div>

        <div className="space-y-4">
          {rows.map(({ cycle, summary }) => {
            const costPct = (summary.totalProductionCost / maxBarValue) * 100;
            const revPct = (summary.projectedRevenue / maxBarValue) * 100;
            const profitPct = (Math.max(0, summary.netProfit) / maxBarValue) * 100;

            return (
              <div
                key={cycle.id}
                className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-bold text-[#141A15]">
                      {cycle.commodity_name || 'Lahan Baru'}
                    </span>
                    <span className="text-xs text-[#526056] ml-2">
                      · {cycle.land_area ?? 0} {LAND_UNIT_META[cycle.land_unit].shortLabel} (
                      {cycle.planting_days ?? 0} hari)
                    </span>
                  </div>
                  <span
                    className={`font-mono-tabular text-xs font-bold px-2 py-0.5 rounded border ${
                      summary.isFeasible
                        ? 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25'
                        : 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25'
                    }`}
                  >
                    R/C {formatNumberID(summary.rcRatio, 2)}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-24 text-[#526056] shrink-0">Biaya</span>
                    <div className="flex-1 h-2.5 bg-[#E2E6E1] rounded-full overflow-hidden">
                      <div style={{ width: `${costPct}%` }} className="h-full bg-[#B45309]" />
                    </div>
                    <span className="w-28 text-right font-mono-tabular font-medium text-[#141A15]">
                      {formatRupiah(summary.totalProductionCost)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-24 text-[#526056] shrink-0">Pendapatan</span>
                    <div className="flex-1 h-2.5 bg-[#E2E6E1] rounded-full overflow-hidden">
                      <div style={{ width: `${revPct}%` }} className="h-full bg-[#1B4332]" />
                    </div>
                    <span className="w-28 text-right font-mono-tabular font-medium text-[#141A15]">
                      {formatRupiah(summary.projectedRevenue)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="w-24 text-[#526056] shrink-0">Laba Bersih</span>
                    <div className="flex-1 h-2.5 bg-[#E2E6E1] rounded-full overflow-hidden">
                      <div style={{ width: `${profitPct}%` }} className="h-full bg-[#15803D]" />
                    </div>
                    <span
                      className={`w-28 text-right font-mono-tabular font-bold ${
                        summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {formatRupiah(summary.netProfit)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Comparison Table */}
      <section className="bg-white border border-[#E2E6E1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E6E1] flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#141A15]">
            Matriks Kelayakan Lintas Musim ({rows.length} Lahan)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F8F6] border-b border-[#E2E6E1] text-xs font-semibold text-[#526056]">
                <th className="py-3 px-4">Komoditas</th>
                <th className="py-3 px-4">Luas</th>
                <th className="py-3 px-4 text-right">Total Biaya</th>
                <th className="py-3 px-4 text-right">HPP / kg</th>
                <th className="py-3 px-4 text-right">Total Pendapatan</th>
                <th className="py-3 px-4 text-right">Laba Bersih</th>
                <th className="py-3 px-4 text-right">R/C Ratio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6E1] text-sm">
              {rows.map(({ cycle, summary }) => {
                const isSaved = savedCycles.some((c) => c.id === cycle.id);
                return (
                  <tr key={cycle.id} className="hover:bg-[#F7F8F6]/70">
                    <td className="py-3 px-4">
                      {isSaved ? (
                        <button
                          type="button"
                          onClick={() => onSelectCycle(cycle.id)}
                          className="font-semibold text-[#1B4332] hover:underline text-left cursor-pointer"
                        >
                          {cycle.commodity_name}
                        </button>
                      ) : (
                        <span className="font-semibold text-[#141A15]">
                          {cycle.commodity_name || 'Lahan Baru'} (Aktif)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#526056] whitespace-nowrap">
                      {cycle.land_area ?? 0} {LAND_UNIT_META[cycle.land_unit].shortLabel}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-[#141A15]">
                      {formatRupiah(summary.totalProductionCost)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-[#141A15]">
                      {formatRupiah(summary.hppPerKg)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-right text-[#141A15]">
                      {formatRupiah(summary.projectedRevenue)}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono-tabular text-right font-bold ${
                        summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {formatRupiah(summary.netProfit)}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono-tabular text-right font-bold ${
                        summary.isFeasible ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {formatNumberID(summary.rcRatio, 2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );

  if (!hasPro) {
    return (
      <ProGateOverlay
        featureTitle="Perbandingan Antar-Musim & Komoditas"
        featureDescription="Bandingkan HPP per kilogram, margin keuntungan, dan R/C Ratio antar komoditas atau musim tanam untuk menentukan komoditas paling menguntungkan."
        onUpgradeClick={onOpenPricingModal}
      >
        {content}
      </ProGateOverlay>
    );
  }

  return content;
}
