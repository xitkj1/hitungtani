import { Download, Printer, X } from 'lucide-react';
import {
  calculateFinancialSummary,
  formatNumberID,
  formatRupiah,
  generateRabCsv,
  LAND_UNIT_META,
} from '../utils/calculations';
import type { FarmCycle } from '../types/agri';

interface FormalPrintModalProps {
  isOpen: boolean;
  mode: 'summary' | 'formal';
  cycle: FarmCycle;
  ownerName: string;
  onClose: () => void;
}

export function FormalPrintModal({
  isOpen,
  mode,
  cycle,
  ownerName,
  onClose,
}: FormalPrintModalProps) {
  if (!isOpen) return null;

  const summary = calculateFinancialSummary(cycle);

  const handleDownloadCsv = () => {
    const csvContent = generateRabCsv(cycle);
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = (cycle.commodity_name || 'rab-tanihitung')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `RAB-${slug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141A15]/55 overflow-y-auto"
    >
      <div className="bg-white border border-[#E2E6E1] rounded-xl max-w-4xl w-full max-h-[92vh] overflow-y-auto print-sheet">
        {/* Toolbar (Hidden on Print) */}
        <div className="no-print sticky top-0 z-10 bg-white border-b border-[#E2E6E1] px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="print-modal-title" className="text-base font-bold text-[#141A15]">
              {mode === 'formal'
                ? 'Dokumen RAB Formal (Siap Cetak A4 & Ekspor CSV)'
                : 'Ringkasan Kelayakan Usaha Tani'}
            </h2>
            <p className="text-xs text-[#526056]">
              Pratinjau tata letak cetak sebelum disimpan sebagai PDF atau dicetak.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {mode === 'formal' && (
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-[#F7F8F6] border border-[#E2E6E1] text-[#141A15] text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Unduh CSV
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              Cetak / Simpan PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau dokumen"
              className="p-1.5 text-[#526056] hover:text-[#141A15] rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="p-6 sm:p-8 space-y-6 text-[#141A15]">
          {/* Document Header */}
          <div className="border-b-2 border-[#1B4332] pb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-[#1B4332] uppercase tracking-wider">
                {mode === 'formal'
                  ? 'Rencana Anggaran Biaya (RAB) & Analisis Kelayakan Usaha Tani'
                  : 'Ringkasan Simulasi Usaha Tani — TaniHitung'}
              </p>
              <h3 className="text-xl font-bold text-[#141A15] mt-1">{cycle.commodity_name}</h3>
            </div>
            <div className="text-right text-xs text-[#526056]">
              <p>Tanggal Dokumen: {new Date().toLocaleDateString('id-ID')}</p>
              <p>Penyusun: {ownerName}</p>
            </div>
          </div>

          {/* Land & Target Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg p-3.5 text-xs">
            <div>
              <span className="text-[#526056] block">Luas Lahan</span>
              <span className="font-mono-tabular font-bold text-[#141A15]">
                {cycle.land_area ?? 0} {LAND_UNIT_META[cycle.land_unit].shortLabel} (
                {formatNumberID(summary.landAreaM2)} m²)
              </span>
            </div>
            <div>
              <span className="text-[#526056] block">Masa Tanam</span>
              <span className="font-mono-tabular font-bold text-[#141A15]">
                {cycle.planting_days ?? 0} Hari
              </span>
            </div>
            <div>
              <span className="text-[#526056] block">Target Hasil Panen</span>
              <span className="font-mono-tabular font-bold text-[#141A15]">
                {formatNumberID(cycle.target_yield_kg ?? 0)} kg
              </span>
            </div>
            <div>
              <span className="text-[#526056] block">Proyeksi Harga Jual</span>
              <span className="font-mono-tabular font-bold text-[#141A15]">
                {formatRupiah(cycle.target_price_per_kg ?? 0)} /kg
              </span>
            </div>
          </div>

          {mode === 'formal' && (
            <>
              {/* Fixed Costs Table */}
              <div>
                <h4 className="text-xs font-bold text-[#141A15] mb-2">
                  A. Rincian Biaya Tetap (Fixed Cost)
                </h4>
                <table className="w-full border-collapse border border-[#E2E6E1] text-xs">
                  <thead>
                    <tr className="bg-[#F7F8F6]">
                      <th className="border border-[#E2E6E1] py-2 px-3 text-left">No</th>
                      <th className="border border-[#E2E6E1] py-2 px-3 text-left">
                        Komponen Biaya Tetap
                      </th>
                      <th className="border border-[#E2E6E1] py-2 px-3 text-right">Nominal (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cycle.fixed_costs.map((fc, idx) => (
                      <tr key={fc.id}>
                        <td className="border border-[#E2E6E1] py-1.5 px-3 font-mono-tabular">
                          {idx + 1}
                        </td>
                        <td className="border border-[#E2E6E1] py-1.5 px-3">{fc.item_name || '-'}</td>
                        <td className="border border-[#E2E6E1] py-1.5 px-3 text-right font-mono-tabular">
                          {formatRupiah(fc.amount ?? 0)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#F7F8F6] font-bold">
                      <td colSpan={2} className="border border-[#E2E6E1] py-2 px-3 text-right">
                        Total Biaya Tetap
                      </td>
                      <td className="border border-[#E2E6E1] py-2 px-3 text-right font-mono-tabular">
                        {formatRupiah(summary.totalFixedCost)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Variable Costs Table */}
              <div>
                <h4 className="text-xs font-bold text-[#141A15] mb-2">
                  B. Rincian Biaya Variabel (Saprodi &amp; Tenaga Kerja)
                </h4>
                <table className="w-full border-collapse border border-[#E2E6E1] text-xs">
                  <thead>
                    <tr className="bg-[#F7F8F6]">
                      <th className="border border-[#E2E6E1] py-2 px-3 text-left">Kategori</th>
                      <th className="border border-[#E2E6E1] py-2 px-3 text-left">Nama Item</th>
                      <th className="border border-[#E2E6E1] py-2 px-3 text-right">Volume</th>
                      <th className="border border-[#E2E6E1] py-2 px-3 text-right">
                        Harga Satuan
                      </th>
                      <th className="border border-[#E2E6E1] py-2 px-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cycle.variable_costs.map((vc) => (
                      <tr key={vc.id}>
                        <td className="border border-[#E2E6E1] py-1.5 px-3">{vc.category}</td>
                        <td className="border border-[#E2E6E1] py-1.5 px-3">{vc.item_name || '-'}</td>
                        <td className="border border-[#E2E6E1] py-1.5 px-3 text-right font-mono-tabular">
                          {formatNumberID(vc.quantity ?? 0)} {vc.unit}
                        </td>
                        <td className="border border-[#E2E6E1] py-1.5 px-3 text-right font-mono-tabular">
                          {formatRupiah(vc.unit_price ?? 0)}
                        </td>
                        <td className="border border-[#E2E6E1] py-1.5 px-3 text-right font-mono-tabular">
                          {formatRupiah((vc.quantity ?? 0) * (vc.unit_price ?? 0))}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-[#F7F8F6] font-bold">
                      <td colSpan={4} className="border border-[#E2E6E1] py-2 px-3 text-right">
                        Total Biaya Variabel
                      </td>
                      <td className="border border-[#E2E6E1] py-2 px-3 text-right font-mono-tabular">
                        {formatRupiah(summary.totalVariableCost)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Feasibility Analysis Summary */}
          <div>
            <h4 className="text-xs font-bold text-[#141A15] mb-2">
              {mode === 'formal' ? 'C. Analisis Kelayakan & Titik Impas (BEP)' : 'Hasil Analisis'}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[#526056] block">Total Biaya Produksi</span>
                <span className="font-mono-tabular text-sm font-bold">
                  {formatRupiah(summary.totalProductionCost)}
                </span>
              </div>
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[#526056] block">HPP per Kilogram</span>
                <span className="font-mono-tabular text-sm font-bold">
                  {formatRupiah(summary.hppPerKg)} /kg
                </span>
              </div>
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[#526056] block">Proyeksi Laba Bersih</span>
                <span className="font-mono-tabular text-sm font-bold">
                  {formatRupiah(summary.netProfit)}
                </span>
              </div>
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[#526056] block">BEP Volume Panen</span>
                <span className="font-mono-tabular text-sm font-bold">
                  {formatNumberID(summary.bepVolumeKg, 1)} kg
                </span>
              </div>
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[#526056] block">BEP Harga Jual</span>
                <span className="font-mono-tabular text-sm font-bold">
                  {formatRupiah(summary.bepPricePerKg)} /kg
                </span>
              </div>
              <div className="border border-[#E2E6E1] rounded-lg p-3">
                <span className="text-[#526056] block">R/C Ratio</span>
                <span className="font-mono-tabular text-sm font-bold">
                  {formatNumberID(summary.rcRatio, 2)} (
                  {summary.isFeasible ? 'Layak' : 'Tidak Layak'})
                </span>
              </div>
            </div>
          </div>

          {mode === 'formal' && (
            <div className="pt-8 grid grid-cols-2 gap-8 text-xs text-center">
              <div>
                <p className="text-[#526056] mb-14">Mengetahui, Ketua Kelompok Tani / Mitra</p>
                <p className="font-semibold border-t border-[#141A15] inline-block px-8 pt-1">
                  ( ........................................ )
                </p>
              </div>
              <div>
                <p className="text-[#526056] mb-14">Disusun Oleh, Pemilik / Pengelola Lahan</p>
                <p className="font-semibold border-t border-[#141A15] inline-block px-8 pt-1">
                  {ownerName}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
