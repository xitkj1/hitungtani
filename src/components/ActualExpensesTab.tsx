import { useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import {
  calculateBudgetVariance,
  formatNumberID,
  formatRupiah,
} from '../utils/calculations';
import { ProGateOverlay } from './ProGateOverlay';
import type { ActualExpense, CostCategory, FarmCycle, PlanTier } from '../types/agri';

interface ActualExpensesTabProps {
  cycle: FarmCycle;
  expenses: ActualExpense[];
  planTier: PlanTier;
  onAddExpense: (expense: Omit<ActualExpense, 'id' | 'created_at' | 'user_id'>) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onOpenPricingModal: () => void;
}

const EXPENSE_CATEGORIES: Array<CostCategory | 'Biaya Tetap'> = [
  'Biaya Tetap',
  'Benih/Bibit',
  'Pupuk',
  'Pestisida/Herbisida',
  'Tenaga Kerja',
  'Operasional/Angkut',
];

export function ActualExpensesTab({
  cycle,
  expenses,
  planTier,
  onAddExpense,
  onDeleteExpense,
  onOpenPricingModal,
}: ActualExpensesTabProps) {
  const hasPro = planTier === 'pro' || planTier === 'poktan';
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<string>('Pupuk');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const variance = calculateBudgetVariance(cycle, expenses);
  const barWidthPct = Math.min(100, Math.max(0, variance.utilizationPct));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const numAmount = Number(amount);
    if (!description.trim()) {
      setFormError('Keterangan pengeluaran wajib diisi.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('Nominal pengeluaran harus lebih besar dari Rp0.');
      return;
    }

    setSubmitting(true);
    try {
      await onAddExpense({
        cycle_id: cycle.id,
        expense_date: expenseDate,
        category,
        description: description.trim(),
        amount: numAmount,
      });
      setDescription('');
      setAmount('');
    } catch (err) {
      setFormError(
        err instanceof Error && err.message
          ? err.message
          : 'Gagal menyimpan pengeluaran lapangan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const content = (
    <div className="space-y-6">
      {/* Summary Header & Variance KPIs */}
      <section className="bg-white border border-[#E2E6E1] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-[#E2E6E1]">
          <div>
            <h2 className="text-base font-bold text-[#141A15]">
              Realisasi vs. Rencana Anggaran ({cycle.commodity_name})
            </h2>
            <p className="text-xs text-[#526056] mt-0.5">
              Pantau pengeluaran harian di lapangan terhadap total plafon RAB yang direncanakan.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
              variance.isOverBudget
                ? 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25'
                : 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25'
            }`}
          >
            {variance.isOverBudget ? 'Melebihi Anggaran RAB' : 'Dalam Batas Anggaran'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
          <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-4">
            <span className="text-xs text-[#526056] block mb-1">Anggaran RAB (Rencana)</span>
            <span className="font-mono-tabular text-lg font-bold text-[#141A15]">
              {formatRupiah(variance.plannedBudget)}
            </span>
          </div>

          <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-4">
            <span className="text-xs text-[#526056] block mb-1">Total Realisasi Terpakai</span>
            <span
              data-testid="actual-total-spent"
              className={`font-mono-tabular text-lg font-bold ${
                variance.isOverBudget ? 'text-[#B91C1C]' : 'text-[#141A15]'
              }`}
            >
              {formatRupiah(variance.totalActual)}
            </span>
          </div>

          <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-4">
            <span className="text-xs text-[#526056] block mb-1">
              {variance.remainingBudget >= 0 ? 'Sisa Anggaran Tersedia' : 'Selisih Over-Budget'}
            </span>
            <span
              className={`font-mono-tabular text-lg font-bold ${
                variance.remainingBudget >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {formatRupiah(variance.remainingBudget)}
            </span>
          </div>
        </div>

        {/* Utilization Progress Bar */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-medium text-[#526056]">Serapan Anggaran Lapangan</span>
            <span className="font-mono-tabular font-semibold text-[#141A15]">
              {formatNumberID(variance.utilizationPct, 1)}%
            </span>
          </div>
          <div className="w-full h-3 bg-[#EEF1EC] rounded-full overflow-hidden">
            <div
              style={{ width: `${barWidthPct}%` }}
              className={`h-full transition-all duration-200 ${
                variance.isOverBudget
                  ? 'bg-[#B91C1C]'
                  : variance.utilizationPct > 85
                  ? 'bg-[#B45309]'
                  : 'bg-[#1B4332]'
              }`}
            />
          </div>
          {variance.isOverBudget && (
            <div
              role="alert"
              className="mt-3 flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#B91C1C]/8 border border-[#B91C1C]/25 text-xs font-medium text-[#B91C1C]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Realisasi belanja melebihi RAB sebesar{' '}
                <strong className="font-mono-tabular">
                  {formatRupiah(Math.abs(variance.remainingBudget))}
                </strong>
                . Tinjau ulang harga saprodi atau proyeksi harga jual panen.
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Add Expense Form + Ledger Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-[#E2E6E1] rounded-xl p-5 space-y-4"
        >
          <h3 className="text-sm font-bold text-[#141A15] pb-3 border-b border-[#E2E6E1]">
            Catat Pengeluaran Harian
          </h3>

          <div>
            <label htmlFor="exp-date" className="block text-xs font-semibold text-[#141A15] mb-1">
              Tanggal Transaksi
            </label>
            <input
              id="exp-date"
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full font-mono-tabular bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exp-cat" className="block text-xs font-semibold text-[#141A15] mb-1">
              Kategori Biaya
            </label>
            <select
              id="exp-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none"
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="exp-desc" className="block text-xs font-semibold text-[#141A15] mb-1">
              Keterangan Belanja / Upah
            </label>
            <input
              id="exp-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Beli 3 sak NPK Phonska susulan"
              className="w-full bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exp-amount" className="block text-xs font-semibold text-[#141A15] mb-1">
              Nominal (Rp)
            </label>
            <input
              id="exp-amount"
              type="number"
              min={1}
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Contoh: 450000"
              className="w-full font-mono-tabular bg-[#F7F8F6] focus:bg-white border border-[#E2E6E1] focus:border-[#1B4332] rounded-lg px-3 py-2 text-sm text-[#141A15] focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-[#B91C1C] font-medium">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {submitting ? 'Menyimpan...' : 'Catat Realisasi'}
          </button>
        </form>

        {/* Expense Table */}
        <section className="lg:col-span-8 bg-white border border-[#E2E6E1] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E6E1] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#141A15]">
              Buku Kas Pengeluaran Lapangan ({expenses.length})
            </h3>
            <span className="font-mono-tabular text-xs font-semibold text-[#141A15]">
              Total: {formatRupiah(variance.totalActual)}
            </span>
          </div>

          {expenses.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-[#141A15] mb-1">
                Belum ada catatan realisasi belanja
              </p>
              <p className="text-xs text-[#526056]">
                Catat pembelian pupuk, pestisida, atau upah harian melalui formulir di samping.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E2E6E1] text-xs font-semibold text-[#526056]">
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Kategori</th>
                    <th className="py-2.5 px-4">Keterangan</th>
                    <th className="py-2.5 px-4 text-right">Nominal</th>
                    <th className="py-2.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6E1] text-sm">
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-[#F7F8F6]/60">
                      <td className="py-2.5 px-4 font-mono-tabular text-xs text-[#526056] whitespace-nowrap">
                        {exp.expense_date}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-medium text-[#141A15] whitespace-nowrap">
                        {exp.category}
                      </td>
                      <td className="py-2.5 px-4 text-sm text-[#141A15]">{exp.description}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-sm font-semibold text-right text-[#141A15] whitespace-nowrap">
                        {formatRupiah(exp.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          aria-label={`Hapus pengeluaran ${exp.description}`}
                          className="p-1.5 text-[#526056] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 rounded-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );

  if (!hasPro) {
    return (
      <ProGateOverlay
        featureTitle="Realisasi vs. Rencana (Budget vs. Actual)"
        featureDescription="Catat pengeluaran harian di lapangan dan pantau otomatis serapan anggaran terhadap RAB agar tidak terjadi pembengkakan modal."
        onUpgradeClick={onOpenPricingModal}
      >
        {content}
      </ProGateOverlay>
    );
  }

  return content;
}
