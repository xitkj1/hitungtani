import { useState } from 'react';
import { Check, QrCode, ShieldCheck, X } from 'lucide-react';
import { getAccessToken } from '../lib/dataService';
import { formatRupiah } from '../utils/calculations';
import type { AppUser } from '../types/agri';

interface PricingModalProps {
  isOpen: boolean;
  user: AppUser;
  triggerReason?: string | null;
  onClose: () => void;
  onUpgradeSuccess: () => Promise<void>;
}

interface CreatedInvoice {
  order_id: string;
  plan_purchased: string;
  plan_name: string;
  amount: number;
  duration_days: number;
  qris_reference: string;
  virtual_account: { bank: string; number: string };
  sandbox_available: boolean;
  snap_redirect_url: string | null;
}

const PRO_BENEFITS = [
  'Simpan Lahan & Musim Tanam Tanpa Batas (Free maks. 2 lahan)',
  'Buku Kas Realisasi vs. Rencana (Budget vs. Actual) dengan peringatan over-budget',
  'Simulasi Risiko & Sensitivitas Harga Pupuk, Panen, dan Harga Jual',
  'Analitik Perbandingan Antar-Musim & Komoditas',
  'Ekspor Dokumen RAB Formal (PDF Siap Cetak A4 & File CSV Excel)',
];

export function PricingModal({
  isOpen,
  user,
  triggerReason,
  onClose,
  onUpgradeSuccess,
}: PricingModalProps) {
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'season'>('season');
  const [invoice, setInvoice] = useState<CreatedInvoice | null>(null);
  const [loading, setLoading] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCreatePayment = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const token = await getAccessToken(user.id);
      const res = await fetch('/api/create-payment', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TaniHitung',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          plan_id: selectedPlan,
          sandbox_user_id: user.id,
          customer_name: user.full_name,
          customer_email: user.email,
        }),
      });
      const data = (await res.json()) as CreatedInvoice & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Gagal membuat tagihan pembayaran.');
        return;
      }
      setInvoice(data);
    } catch {
      setErrorMsg('Koneksi ke server pembayaran terputus. Coba lagi.');
    } finally {
      setLoading(false);
    }
  };

  const handleSimulateSandboxWebhook = async () => {
    if (!invoice) return;
    setErrorMsg(null);
    setSimulating(true);
    try {
      const token = await getAccessToken(user.id);
      const res = await fetch('/api/payment-webhook', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TaniHitung',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          order_id: invoice.order_id,
          sandbox_trigger: true,
          sandbox_user_id: user.id,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; status?: string; error?: string };
      if (!res.ok || data.status !== 'paid') {
        setErrorMsg(data.error || 'Simulasi webhook gagal diverifikasi.');
        return;
      }
      setSuccessMsg('Pembayaran terverifikasi. Seluruh fitur TaniHitung Pro telah aktif.');
      await onUpgradeSuccess();
    } catch {
      setErrorMsg('Gagal menghubungi endpoint webhook pembayaran.');
    } finally {
      setSimulating(false);
    }
  };

  const handleClose = () => {
    setInvoice(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pricing-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141A15]/50 backdrop-blur-[1px]"
    >
      <div className="bg-white border border-[#E2E6E1] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2E6E1]">
          <div>
            <h2 id="pricing-modal-title" className="text-lg font-bold text-[#141A15]">
              Upgrade ke TaniHitung Pro
            </h2>
            <p className="text-xs text-[#526056] mt-0.5">
              Kelola pembukuan budidaya, simulasi risiko harga, dan dokumen RAB formal dalam satu tempat.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup jendela upgrade"
            className="p-1.5 text-[#526056] hover:text-[#141A15] hover:bg-[#F7F8F6] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {triggerReason && !invoice && (
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#B45309]/10 border border-[#B45309]/25 text-xs font-medium text-[#B45309]">
            {triggerReason}
          </div>
        )}

        {successMsg ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#15803D]/10 text-[#15803D] flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#141A15]">Aktivasi Pro Berhasil</h3>
              <p className="text-sm text-[#526056] mt-1">{successMsg}</p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="px-5 py-2.5 bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Mulai Gunakan Fitur Pro
            </button>
          </div>
        ) : !invoice ? (
          <div className="mt-5 space-y-5">
            {/* Plan Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setSelectedPlan('monthly')}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  selectedPlan === 'monthly'
                    ? 'border-[#1B4332] bg-[#1B4332]/5 ring-1 ring-[#1B4332]'
                    : 'border-[#E2E6E1] bg-white hover:bg-[#F7F8F6]'
                }`}
              >
                <span className="text-xs font-semibold text-[#526056] block">
                  Untuk Fleksibilitas Bulanan
                </span>
                <span className="text-base font-bold text-[#141A15] block mt-1">
                  Paket Bulanan
                </span>
                <div className="mt-2 font-mono-tabular">
                  <span className="text-xl font-bold text-[#141A15]">Rp29.000</span>
                  <span className="text-xs text-[#526056]"> / bulan (30 hari)</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPlan('season')}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  selectedPlan === 'season'
                    ? 'border-[#1B4332] bg-[#1B4332]/5 ring-1 ring-[#1B4332]'
                    : 'border-[#E2E6E1] bg-white hover:bg-[#F7F8F6]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#B45309]">Hemat 43%</span>
                  <span className="text-[11px] font-semibold text-[#15803D]">Rekomendasi</span>
                </div>
                <span className="text-base font-bold text-[#141A15] block mt-1">
                  Paket Musim Tanam
                </span>
                <div className="mt-2 font-mono-tabular">
                  <span className="text-xl font-bold text-[#141A15]">Rp99.000</span>
                  <span className="text-xs text-[#526056]"> / 6 bulan (180 hari)</span>
                </div>
              </button>
            </div>

            {/* Benefits */}
            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-xl p-4">
              <h3 className="text-xs font-bold text-[#141A15] mb-3">
                Seluruh Manfaat yang Terbuka di Paket Pro:
              </h3>
              <ul className="space-y-2">
                {PRO_BENEFITS.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-2 text-xs text-[#141A15]">
                    <Check
                      className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{benefit}</span>
                  </li>
                ))}
              </ul>
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-sm font-medium text-[#526056] hover:text-[#141A15] bg-white border border-[#E2E6E1] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleCreatePayment}
                className="px-5 py-2.5 bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {loading ? 'Membuat Tagihan...' : 'Buat Tagihan Pembayaran'}
              </button>
            </div>
          </div>
        ) : (
          /* Payment Instruction Screen */
          <div className="mt-5 space-y-5">
            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E2E6E1]">
                <div>
                  <span className="text-xs text-[#526056] block">Nomor Tagihan (Order ID)</span>
                  <span
                    data-testid="payment-order-id"
                    className="font-mono-tabular text-sm font-bold text-[#141A15]"
                  >
                    {invoice.order_id}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#526056] block">Total Pembayaran</span>
                  <span className="font-mono-tabular text-lg font-bold text-[#1B4332]">
                    {formatRupiah(invoice.amount)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div className="bg-white border border-[#E2E6E1] rounded-lg p-3.5">
                  <div className="flex items-center gap-2 mb-2">
                    <QrCode className="w-4 h-4 text-[#1B4332]" aria-hidden="true" />
                    <span className="text-xs font-bold text-[#141A15]">Pembayaran QRIS</span>
                  </div>
                  <p className="text-xs text-[#526056] mb-2">
                    Pindai menggunakan aplikasi perbankan atau dompet digital (GoPay, OVO, DANA, BRI, Mandiri).
                  </p>
                  <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded p-2 text-center font-mono-tabular text-xs font-semibold text-[#141A15]">
                    {invoice.qris_reference}
                  </div>
                </div>

                <div className="bg-white border border-[#E2E6E1] rounded-lg p-3.5">
                  <span className="text-xs font-bold text-[#141A15] block mb-2">
                    Transfer Virtual Account
                  </span>
                  <p className="text-xs text-[#526056] mb-1">{invoice.virtual_account.bank}</p>
                  <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded p-2 font-mono-tabular text-sm font-bold text-[#141A15] tracking-wider">
                    {invoice.virtual_account.number}
                  </div>
                  <p className="text-[11px] text-[#526056] mt-2">
                    Paket: {invoice.plan_name}
                  </p>
                </div>
              </div>
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {errorMsg}
              </p>
            )}

            {invoice.sandbox_available && (
              <div className="bg-[#B45309]/8 border border-[#B45309]/25 rounded-xl p-4">
                <p className="text-xs font-semibold text-[#B45309] mb-2">
                  Verifikasi Demo &amp; Pengujian Akademik
                </p>
                <p className="text-xs text-[#526056] mb-3">
                  Klik tombol di bawah untuk memicu endpoint server{' '}
                  <code className="font-mono-tabular">/api/payment-webhook</code> sehingga status transaksi berubah menjadi lunas dan langganan Pro aktif.
                </p>
                <button
                  type="button"
                  disabled={simulating}
                  onClick={handleSimulateSandboxWebhook}
                  className="w-full px-4 py-2.5 bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  {simulating
                    ? 'Memverifikasi Webhook...'
                    : 'Mode Uji Coba Sandbox (Simulasi Webhook Berhasil)'}
                </button>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInvoice(null)}
                className="px-4 py-2 text-xs font-medium text-[#526056] hover:text-[#141A15] border border-[#E2E6E1] rounded-lg cursor-pointer"
              >
                Kembali Pilih Paket
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
