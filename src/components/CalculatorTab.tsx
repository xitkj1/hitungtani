import {
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  calculateFinancialSummary,
  formatNumberID,
  formatRupiah,
  LAND_UNIT_META,
} from '../utils/calculations';
import type {
  CostCategory,
  FarmCycle,
  FixedCostItem,
  LandUnit,
  PlanTier,
  VariableCostItem,
} from '../types/agri';

interface CalculatorTabProps {
  cycle: FarmCycle;
  planTier: PlanTier;
  isSaving: boolean;
  saveFeedback: { type: 'success' | 'error'; message: string } | null;
  onChangeCycle: (updated: FarmCycle) => void;
  onSaveCycle: () => void;
  onResetCycle: () => void;
  onOpenSummaryPrint: () => void;
  onOpenFormalExport: () => void;
  onOpenPricingModal: () => void;
}

const COST_CATEGORIES: CostCategory[] = [
  'Benih/Bibit',
  'Pupuk',
  'Pestisida/Herbisida',
  'Tenaga Kerja',
  'Operasional/Angkut',
];

const VARIABLE_UNITS = ['kg', 'liter', 'sak', 'HOK', 'paket', 'unit'];

export function CalculatorTab({
  cycle,
  planTier,
  isSaving,
  saveFeedback,
  onChangeCycle,
  onSaveCycle,
  onResetCycle,
  onOpenSummaryPrint,
  onOpenFormalExport,
  onOpenPricingModal,
}: CalculatorTabProps) {
  const summary = calculateFinancialSummary(cycle);
  const hasPro = planTier === 'pro' || planTier === 'poktan';

  const updateFixedCost = (id: string, patch: Partial<FixedCostItem>) => {
    onChangeCycle({
      ...cycle,
      fixed_costs: cycle.fixed_costs.map((fc) => (fc.id === id ? { ...fc, ...patch } : fc)),
    });
  };

  const addFixedCost = () => {
    onChangeCycle({
      ...cycle,
      fixed_costs: [
        ...cycle.fixed_costs,
        {
          id: `fc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          item_name: '',
          amount: null,
        },
      ],
    });
  };

  const removeFixedCost = (id: string) => {
    onChangeCycle({
      ...cycle,
      fixed_costs: cycle.fixed_costs.filter((fc) => fc.id !== id),
    });
  };

  const updateVariableCost = (id: string, patch: Partial<VariableCostItem>) => {
    onChangeCycle({
      ...cycle,
      variable_costs: cycle.variable_costs.map((vc) => (vc.id === id ? { ...vc, ...patch } : vc)),
    });
  };

  const addVariableCost = () => {
    onChangeCycle({
      ...cycle,
      variable_costs: [
        ...cycle.variable_costs,
        {
          id: `vc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          category: 'Pupuk',
          item_name: '',
          quantity: null,
          unit: 'sak',
          unit_price: null,
        },
      ],
    });
  };

  const removeVariableCost = (id: string) => {
    onChangeCycle({
      ...cycle,
      variable_costs: cycle.variable_costs.filter((vc) => vc.id !== id),
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* LEFT COLUMN: STRUCTURED COST & YIELD LEDGER */}
      <div className="lg:col-span-7 space-y-5">
        {/* 1. Profil Lahan & Komoditas */}
        <section
          aria-labelledby="heading-profil-lahan"
          className="bg-white border border-[#E2E6E1] rounded-xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-[#E2E6E1]">
            <div>
              <h2 id="heading-profil-lahan" className="text-base font-bold text-[#141A15]">
                1. Profil Lahan &amp; Komoditas
              </h2>
              <p className="text-xs text-[#526056] mt-0.5">
                Identitas budidaya dan konversi luas baku lahan secara otomatis.
              </p>
            </div>
            <span className="font-mono-tabular text-xs font-medium text-[#1B4332] bg-[#1B4332]/8 border border-[#1B4332]/20 px-2.5 py-1 rounded-md">
              Konversi: {formatNumberID(summary.landAreaM2)} m²
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div className="sm:col-span-12">
              <label
                htmlFor="commodity-name"
                className="block text-xs font-semibold text-[#141A15] mb-1.5"
              >
                Nama Komoditas &amp; Varietas
              </label>
              <input
                id="commodity-name"
                type="text"
                value={cycle.commodity_name}
                onChange={(e) => onChangeCycle({ ...cycle, commodity_name: e.target.value })}
                placeholder="Contoh: Cabai Merah Keriting"
                className="w-full bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20"
              />
            </div>

            <div className="sm:col-span-4">
              <label
                htmlFor="land-area"
                className="block text-xs font-semibold text-[#141A15] mb-1.5"
              >
                Luas Lahan
              </label>
              <input
                id="land-area"
                type="number"
                min={0.01}
                step="any"
                value={cycle.land_area ?? ''}
                placeholder="Contoh: 1"
                onChange={(e) =>
                  onChangeCycle({
                    ...cycle,
                    land_area: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full font-mono-tabular bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20"
              />
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="land-unit"
                className="block text-xs font-semibold text-[#141A15] mb-1.5"
              >
                Satuan Luas
              </label>
              <select
                id="land-unit"
                value={cycle.land_unit}
                onChange={(e) =>
                  onChangeCycle({ ...cycle, land_unit: e.target.value as LandUnit })
                }
                className="w-full bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20"
              >
                {Object.entries(LAND_UNIT_META).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label
                htmlFor="planting-days"
                className="block text-xs font-semibold text-[#141A15] mb-1.5"
              >
                Masa Tanam (Hari)
              </label>
              <input
                id="planting-days"
                type="number"
                min={1}
                step={1}
                value={cycle.planting_days ?? ''}
                placeholder="Contoh: 90"
                onChange={(e) =>
                  onChangeCycle({
                    ...cycle,
                    planting_days:
                      e.target.value === '' ? null : Math.max(1, Math.round(Number(e.target.value) || 1)),
                  })
                }
                className="w-full font-mono-tabular bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20"
              />
            </div>
          </div>
        </section>

        {/* 2. Biaya Tetap (Fixed Cost) */}
        <section
          aria-labelledby="heading-biaya-tetap"
          className="bg-white border border-[#E2E6E1] rounded-xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-[#E2E6E1]">
            <div>
              <h2 id="heading-biaya-tetap" className="text-base font-bold text-[#141A15]">
                2. Biaya Tetap (Fixed Cost)
              </h2>
              <p className="text-xs text-[#526056] mt-0.5">
                Sewa lahan per musim, mulsa/ajir, iuran irigasi, dan penyusutan alat tani.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-[#526056] block">Subtotal Biaya Tetap</span>
              <span className="font-mono-tabular text-sm font-bold text-[#141A15]">
                {formatRupiah(summary.totalFixedCost)}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {cycle.fixed_costs.length === 0 ? (
              <p className="text-xs text-[#526056] py-3 text-center bg-[#F7F8F6] rounded-lg border border-dashed border-[#E2E6E1]">
                Belum ada komponen biaya tetap. Klik tombol di bawah untuk menambahkan.
              </p>
            ) : (
              cycle.fixed_costs.map((fc, index) => (
                <div
                  key={fc.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-[#F7F8F6] p-2.5 rounded-lg border border-[#E2E6E1]/80"
                >
                  <div className="sm:col-span-7">
                    <label htmlFor={`fc-name-${fc.id}`} className="sr-only">
                      Nama Komponen Biaya Tetap {index + 1}
                    </label>
                    <input
                      id={`fc-name-${fc.id}`}
                      type="text"
                      value={fc.item_name}
                      onChange={(e) => updateFixedCost(fc.id, { item_name: e.target.value })}
                      placeholder="Contoh: Sewa Lahan 1 Musim"
                      className="w-full bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md px-2.5 py-1.5 text-sm text-[#141A15] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label htmlFor={`fc-amount-${fc.id}`} className="sr-only">
                      Nominal Biaya Tetap {fc.item_name}
                    </label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[#526056] font-mono-tabular">
                        Rp
                      </span>
                      <input
                        id={`fc-amount-${fc.id}`}
                        type="number"
                        min={0}
                        step="any"
                        value={fc.amount ?? ''}
                        placeholder="Contoh: 850000"
                        onChange={(e) =>
                          updateFixedCost(fc.id, {
                            amount:
                              e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="w-full font-mono-tabular text-right bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md pl-8 pr-2.5 py-1.5 text-sm text-[#141A15] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeFixedCost(fc.id)}
                      aria-label={`Hapus biaya tetap ${fc.item_name || index + 1}`}
                      className="p-1.5 text-[#526056] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            type="button"
            onClick={addFixedCost}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1B4332] bg-[#1B4332]/8 hover:bg-[#1B4332]/15 border border-[#1B4332]/20 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Tambah Biaya Tetap
          </button>
        </section>

        {/* 3. Biaya Variabel (Saprodi & Tenaga Kerja) */}
        <section
          aria-labelledby="heading-biaya-variabel"
          className="bg-white border border-[#E2E6E1] rounded-xl p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-[#E2E6E1]">
            <div>
              <h2 id="heading-biaya-variabel" className="text-base font-bold text-[#141A15]">
                3. Biaya Variabel (Saprodi &amp; Tenaga Kerja)
              </h2>
              <p className="text-xs text-[#526056] mt-0.5">
                Benih, pupuk, pestisida, HOK tenaga kerja, hingga angkut panen.
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-[#526056] block">Subtotal Biaya Variabel</span>
              <span className="font-mono-tabular text-sm font-bold text-[#141A15]">
                {formatRupiah(summary.totalVariableCost)}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {cycle.variable_costs.length === 0 ? (
              <p className="text-xs text-[#526056] py-3 text-center bg-[#F7F8F6] rounded-lg border border-dashed border-[#E2E6E1]">
                Belum ada komponen biaya variabel. Klik tombol di bawah untuk menambahkan.
              </p>
            ) : (
              cycle.variable_costs.map((vc, index) => {
                const rowSubtotal = (vc.quantity ?? 0) * (vc.unit_price ?? 0);
                return (
                  <div
                    key={vc.id}
                    className="bg-[#F7F8F6] p-3 rounded-lg border border-[#E2E6E1]/80 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                      <div className="sm:col-span-4">
                        <label htmlFor={`vc-cat-${vc.id}`} className="sr-only">
                          Kategori {vc.item_name}
                        </label>
                        <select
                          id={`vc-cat-${vc.id}`}
                          value={vc.category}
                          onChange={(e) =>
                            updateVariableCost(vc.id, {
                              category: e.target.value as CostCategory,
                            })
                          }
                          className="w-full bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md px-2.5 py-1.5 text-xs font-medium text-[#141A15] focus:outline-none"
                        >
                          {COST_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-7">
                        <label htmlFor={`vc-name-${vc.id}`} className="sr-only">
                          Nama Item Biaya Variabel {index + 1}
                        </label>
                        <input
                          id={`vc-name-${vc.id}`}
                          type="text"
                          value={vc.item_name}
                          onChange={(e) => updateVariableCost(vc.id, { item_name: e.target.value })}
                          placeholder="Contoh: Pupuk NPK Phonska"
                          className="w-full bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md px-2.5 py-1.5 text-sm text-[#141A15] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeVariableCost(vc.id)}
                          aria-label={`Hapus biaya variabel ${vc.item_name || index + 1}`}
                          className="p-1.5 text-[#526056] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-center">
                      <div className="sm:col-span-3">
                        <label
                          htmlFor={`vc-qty-${vc.id}`}
                          className="block text-[11px] text-[#526056] mb-1"
                        >
                          Volume
                        </label>
                        <input
                          id={`vc-qty-${vc.id}`}
                          type="number"
                          min={0}
                          step="any"
                          value={vc.quantity ?? ''}
                          placeholder="Contoh: 5"
                          onChange={(e) =>
                            updateVariableCost(vc.id, {
                              quantity:
                                e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full font-mono-tabular text-right bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md px-2.5 py-1.5 text-xs text-[#141A15] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor={`vc-unit-${vc.id}`}
                          className="block text-[11px] text-[#526056] mb-1"
                        >
                          Satuan
                        </label>
                        <select
                          id={`vc-unit-${vc.id}`}
                          value={vc.unit}
                          onChange={(e) => updateVariableCost(vc.id, { unit: e.target.value })}
                          className="w-full bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md px-2 py-1.5 text-xs text-[#141A15] focus:outline-none"
                        >
                          {VARIABLE_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-4">
                        <label
                          htmlFor={`vc-price-${vc.id}`}
                          className="block text-[11px] text-[#526056] mb-1"
                        >
                          Harga Satuan (Rp)
                        </label>
                        <input
                          id={`vc-price-${vc.id}`}
                          type="number"
                          min={0}
                          step="any"
                          value={vc.unit_price ?? ''}
                          placeholder="Contoh: 250000"
                          onChange={(e) =>
                            updateVariableCost(vc.id, {
                              unit_price:
                                e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                            })
                          }
                          className="w-full font-mono-tabular text-right bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-md px-2.5 py-1.5 text-xs text-[#141A15] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3 text-right">
                        <span className="block text-[11px] text-[#526056] mb-1">Subtotal</span>
                        <span className="font-mono-tabular text-xs font-bold text-[#141A15] block py-1.5">
                          {formatRupiah(rowSubtotal)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={addVariableCost}
            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1B4332] bg-[#1B4332]/8 hover:bg-[#1B4332]/15 border border-[#1B4332]/20 rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Tambah Biaya Variabel
          </button>
        </section>

        {/* 4. Target Panen & Harga Jual */}
        <section
          aria-labelledby="heading-target-panen"
          className="bg-white border border-[#E2E6E1] rounded-xl p-5"
        >
          <div className="pb-3.5 mb-4 border-b border-[#E2E6E1]">
            <h2 id="heading-target-panen" className="text-base font-bold text-[#141A15]">
              4. Target Panen &amp; Harga Jual Petani
            </h2>
            <p className="text-xs text-[#526056] mt-0.5">
              Estimasi bobot panen bersih dan harga jual tingkat petani (farm-gate price).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="target-yield"
                className="block text-xs font-semibold text-[#141A15] mb-1.5"
              >
                Estimasi Total Hasil Panen (kg)
              </label>
              <input
                id="target-yield"
                type="number"
                min={0}
                step="any"
                value={cycle.target_yield_kg ?? ''}
                placeholder="Contoh: 480"
                onChange={(e) =>
                  onChangeCycle({
                    ...cycle,
                    target_yield_kg:
                      e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full font-mono-tabular bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20"
              />
            </div>

            <div>
              <label
                htmlFor="target-price"
                className="block text-xs font-semibold text-[#141A15] mb-1.5"
              >
                Proyeksi Harga Jual Petani (Rp/kg)
              </label>
              <input
                id="target-price"
                type="number"
                min={0}
                step="any"
                value={cycle.target_price_per_kg ?? ''}
                placeholder="Contoh: 28000"
                onChange={(e) =>
                  onChangeCycle({
                    ...cycle,
                    target_price_per_kg:
                      e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  })
                }
                className="w-full font-mono-tabular bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none focus:ring-2 focus:ring-[#1B4332]/20"
              />
            </div>
          </div>

          {/* Action Bar */}
          <div className="mt-5 pt-4 border-t border-[#E2E6E1] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={onSaveCycle}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" aria-hidden="true" />
                {isSaving ? 'Menyimpan...' : 'Simpan ke Database'}
              </button>

              <button
                type="button"
                onClick={onResetCycle}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-[#F7F8F6] text-[#526056] hover:text-[#141A15] border border-[#E2E6E1] text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset Data
              </button>
            </div>

            {!hasPro && (
              <span className="text-xs text-[#526056]">
                Paket Gratis: maks. 2 lahan tersimpan
              </span>
            )}
          </div>

          {saveFeedback && (
            <div
              role="status"
              className={`mt-3 px-3.5 py-2.5 rounded-lg text-xs font-medium border ${
                saveFeedback.type === 'success'
                  ? 'bg-[#15803D]/8 text-[#15803D] border-[#15803D]/25'
                  : 'bg-[#B91C1C]/8 text-[#B91C1C] border-[#B91C1C]/25'
              }`}
            >
              {saveFeedback.message}
            </div>
          )}
        </section>
      </div>

      {/* RIGHT COLUMN: STICKY REAL-TIME FINANCIAL SUMMARY PANEL */}
      <aside
        aria-label="Ringkasan Kelayakan Finansial"
        className="lg:col-span-5 lg:sticky lg:top-5 space-y-4"
      >
        <div className="bg-white border border-[#E2E6E1] rounded-xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#E2E6E1]">
            <div>
              <h2 className="text-base font-bold text-[#141A15]">
                Ringkasan Kelayakan Usaha Tani
              </h2>
              <p className="text-xs text-[#526056] mt-0.5">
                {cycle.commodity_name.trim()
                  ? `${cycle.commodity_name} · ${cycle.land_area ?? 0} ${LAND_UNIT_META[cycle.land_unit].shortLabel} (${formatNumberID(summary.landAreaM2)} m²)`
                  : 'Isi formulir di sebelah kiri atau pilih contoh komoditas'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 ${
                summary.totalProductionCost === 0 && summary.projectedRevenue === 0
                  ? 'bg-[#F7F8F6] text-[#526056] border-[#E2E6E1]'
                  : summary.isFeasible
                  ? 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25'
                  : 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25'
              }`}
            >
              {summary.totalProductionCost === 0 && summary.projectedRevenue === 0
                ? 'Menunggu Data'
                : summary.isFeasible
                ? 'Layak (> 1,0)'
                : 'Tidak Layak (< 1,0)'}
            </span>
          </div>

          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-3.5">
              <span className="text-xs text-[#526056] block mb-1">Total Biaya Produksi</span>
              <span
                data-testid="kpi-total-cost"
                className="font-mono-tabular text-lg font-bold text-[#141A15] block"
              >
                {formatRupiah(summary.totalProductionCost)}
              </span>
              <span className="text-[11px] text-[#526056] mt-1 block font-mono-tabular">
                Tetap {formatRupiah(summary.totalFixedCost)}
              </span>
            </div>

            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-3.5">
              <span className="text-xs text-[#526056] block mb-1">
                HPP (Harga Pokok Produksi)
              </span>
              <span
                data-testid="kpi-hpp"
                className="font-mono-tabular text-lg font-bold text-[#141A15] block"
              >
                {formatRupiah(summary.hppPerKg)}
                <span className="text-xs font-normal text-[#526056]"> /kg</span>
              </span>
              <span className="text-[11px] text-[#526056] mt-1 block font-mono-tabular">
                Target {formatNumberID(cycle.target_yield_kg ?? 0)} kg
              </span>
            </div>

            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-3.5">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs text-[#526056]">Proyeksi Laba / Rugi</span>
                <span
                  className={`text-[11px] font-semibold ${
                    summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {summary.netProfit >= 0 ? 'Untung' : 'Rugi'}
                </span>
              </div>
              <span
                data-testid="kpi-net-profit"
                className={`font-mono-tabular text-lg font-bold block ${
                  summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatRupiah(summary.netProfit)}
              </span>
              <span className="text-[11px] text-[#526056] mt-1 block font-mono-tabular">
                Omzet {formatRupiah(summary.projectedRevenue)}
              </span>
            </div>

            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-3.5">
              <span className="text-xs text-[#526056] block mb-1">R/C Ratio (Kelayakan)</span>
              <span
                data-testid="kpi-rc-ratio"
                className={`font-mono-tabular text-lg font-bold block ${
                  summary.isFeasible ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatNumberID(summary.rcRatio, 2)}
              </span>
              <span className="text-[11px] text-[#526056] mt-1 block">
                {summary.isFeasible
                  ? 'Pendapatan melebihi biaya'
                  : 'Pendapatan belum menutup biaya'}
              </span>
            </div>
          </div>

          {/* Titik Impas (Break-Even Point) */}
          <div className="pt-4 border-t border-[#E2E6E1]">
            <h3 className="text-xs font-bold text-[#141A15] mb-2.5">
              Titik Impas (Break-Even Point)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[11px] text-[#526056] block">BEP Volume Panen</span>
                <span
                  data-testid="bep-volume"
                  className="font-mono-tabular text-sm font-bold text-[#141A15] mt-0.5 block"
                >
                  {formatNumberID(summary.bepVolumeKg, 1)} kg
                </span>
                <span className="text-[11px] text-[#526056] block mt-0.5">
                  Minimal hasil balik modal
                </span>
              </div>
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[11px] text-[#526056] block">BEP Harga Jual</span>
                <span
                  data-testid="bep-price"
                  className="font-mono-tabular text-sm font-bold text-[#141A15] mt-0.5 block"
                >
                  {formatRupiah(summary.bepPricePerKg)} /kg
                </span>
                <span className="text-[11px] text-[#526056] block mt-0.5">
                  Harga jual minimal impas
                </span>
              </div>
            </div>
          </div>

          {/* Struktur Biaya */}
          <div className="pt-4 border-t border-[#E2E6E1]">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-[#141A15]">Struktur Komposisi Biaya</h3>
              <span className="text-[11px] text-[#526056] font-mono-tabular">100%</span>
            </div>

            <div
              className="w-full h-3 rounded-full overflow-hidden bg-[#EEF1EC] flex"
              role="img"
              aria-label={`Komposisi biaya: Tetap ${formatNumberID(summary.fixedCostSharePct, 1)}%, Saprodi ${formatNumberID(summary.saprodiSharePct, 1)}%, Tenaga Kerja & Operasional ${formatNumberID(summary.laborOpsSharePct, 1)}%`}
            >
              <div
                style={{ width: `${summary.fixedCostSharePct}%` }}
                className="bg-[#1B4332] h-full"
                title={`Biaya Tetap: ${formatNumberID(summary.fixedCostSharePct, 1)}%`}
              />
              <div
                style={{ width: `${summary.saprodiSharePct}%` }}
                className="bg-[#52796F] h-full"
                title={`Saprodi: ${formatNumberID(summary.saprodiSharePct, 1)}%`}
              />
              <div
                style={{ width: `${summary.laborOpsSharePct}%` }}
                className="bg-[#B45309] h-full"
                title={`Tenaga Kerja & Operasional: ${formatNumberID(summary.laborOpsSharePct, 1)}%`}
              />
            </div>

            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#526056]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#1B4332] shrink-0" />
                  <span>Biaya Tetap</span>
                </div>
                <span className="font-mono-tabular font-semibold text-[#141A15]">
                  {formatNumberID(summary.fixedCostSharePct, 1)}% ·{' '}
                  {formatRupiah(summary.totalFixedCost)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#526056]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#52796F] shrink-0" />
                  <span>Saprodi (Benih, Pupuk, Pestisida)</span>
                </div>
                <span className="font-mono-tabular font-semibold text-[#141A15]">
                  {formatNumberID(summary.saprodiSharePct, 1)}% ·{' '}
                  {formatRupiah(summary.saprodiCost)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#526056]">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#B45309] shrink-0" />
                  <span>Tenaga Kerja &amp; Operasional</span>
                </div>
                <span className="font-mono-tabular font-semibold text-[#141A15]">
                  {formatNumberID(summary.laborOpsSharePct, 1)}% ·{' '}
                  {formatRupiah(summary.laborAndOpsCost)}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Export Actions */}
          <div className="pt-4 border-t border-[#E2E6E1] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenSummaryPrint}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F7F8F6] text-[#141A15] border border-[#E2E6E1] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#526056]" aria-hidden="true" />
              Cetak Ringkas
            </button>

            <button
              type="button"
              onClick={hasPro ? onOpenFormalExport : onOpenPricingModal}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                hasPro
                  ? 'bg-[#1B4332] hover:bg-[#143326] text-white border-[#1B4332]'
                  : 'bg-[#F7F8F6] hover:bg-[#EEF1EC] text-[#141A15] border-[#E2E6E1]'
              }`}
            >
              {hasPro ? (
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#B45309]" aria-hidden="true" />
              )}
              Ekspor RAB Formal (PDF / CSV)
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
