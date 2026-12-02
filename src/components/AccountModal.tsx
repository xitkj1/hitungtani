import { LogOut, X } from 'lucide-react';
import { formatRupiah } from '../utils/calculations';
import type { AppUser, PaymentTransaction, PlanTier, UserSubscription } from '../types/agri';

interface AccountModalProps {
  isOpen: boolean;
  user: AppUser;
  subscription: UserSubscription;
  transactions: PaymentTransaction[];
  onClose: () => void;
  onSignOut: () => Promise<void>;
  onOpenPricingModal: () => void;
}

const STATUS_LABELS: Record<PaymentTransaction['status'], { label: string; cls: string }> = {
  paid: {
    label: 'Berhasil',
    cls: 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25',
  },
  pending: {
    label: 'Menunggu',
    cls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/25',
  },
  failed: {
    label: 'Gagal',
    cls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25',
  },
  expired: {
    label: 'Kedaluwarsa',
    cls: 'bg-[#F7F8F6] text-[#526056] border-[#E2E6E1]',
  },
};

function formatPlanLabel(code: string): string {
  if (code === 'season') return 'Paket Musim Tanam (6 Bln)';
  if (code === 'monthly') return 'Paket Bulanan (30 Hari)';
  return code;
}

export function AccountModal({
  isOpen,
  user,
  subscription,
  transactions,
  onClose,
  onSignOut,
  onOpenPricingModal,
}: AccountModalProps) {
  if (!isOpen) return null;

  const tier: PlanTier = subscription.plan_tier;
  const hasPro = tier === 'pro' || tier === 'poktan';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141A15]/50 backdrop-blur-[1px]"
    >
      <div className="bg-white border border-[#E2E6E1] rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E2E6E1]">
          <div>
            <h2 id="account-modal-title" className="text-lg font-bold text-[#141A15]">
              Akun Pengguna &amp; Riwayat Transaksi
            </h2>
            <p className="text-xs text-[#526056] mt-0.5">
              Status langganan diverifikasi langsung dari basis data server.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela akun"
            className="p-1.5 text-[#526056] hover:text-[#141A15] hover:bg-[#F7F8F6] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Current Profile & Tier Card */}
        <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-[#141A15]">{user.full_name}</span>
              <span
                className={`px-2 py-0.5 rounded text-xs font-semibold border ${
                  hasPro
                    ? 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25'
                    : 'bg-white text-[#526056] border-[#E2E6E1]'
                }`}
              >
                {hasPro ? 'Pro Aktif' : 'Paket Gratis'}
              </span>
            </div>
            <p className="text-xs text-[#526056]">
              {user.email.endsWith('@akun.tanihitung.id')
                ? `@${user.email.replace('@akun.tanihitung.id', '')}`
                : user.email}
            </p>
            {hasPro && subscription.valid_until && (
              <p className="text-xs text-[#15803D] font-medium">
                Berlaku hingga{' '}
                {new Date(subscription.valid_until).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!hasPro && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPricingModal();
                }}
                className="px-3.5 py-2 bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Upgrade Pro
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                onClose();
                await onSignOut();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-[#EEF1EC] text-[#526056] border border-[#E2E6E1] text-xs font-medium rounded-lg cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>

        {/* Riwayat Transaksi */}
        <section>
          <h3 className="text-sm font-bold text-[#141A15] mb-3">Riwayat Transaksi Pembayaran</h3>
          {transactions.length === 0 ? (
            <div className="bg-[#F7F8F6] border border-[#E2E6E1] rounded-xl p-6 text-center">
              <p className="text-xs text-[#526056]">
                Belum ada riwayat transaksi langganan Pro pada akun ini.
              </p>
            </div>
          ) : (
            <div className="border border-[#E2E6E1] rounded-xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E2E6E1] text-xs font-semibold text-[#526056]">
                    <th className="py-2.5 px-3.5">Order ID</th>
                    <th className="py-2.5 px-3.5">Paket</th>
                    <th className="py-2.5 px-3.5 text-right">Nominal</th>
                    <th className="py-2.5 px-3.5">Tanggal</th>
                    <th className="py-2.5 px-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E6E1] text-xs">
                  {transactions.map((tx) => {
                    const st = STATUS_LABELS[tx.status] ?? STATUS_LABELS.pending;
                    return (
                      <tr key={tx.id}>
                        <td className="py-2.5 px-3.5 font-mono-tabular font-medium text-[#141A15] whitespace-nowrap">
                          {tx.order_id}
                        </td>
                        <td className="py-2.5 px-3.5 text-[#141A15]">
                          {formatPlanLabel(tx.plan_purchased)}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono-tabular text-right font-semibold text-[#141A15] whitespace-nowrap">
                          {formatRupiah(tx.amount)}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono-tabular text-[#526056] whitespace-nowrap">
                          {new Date(tx.paid_at || tx.created_at).toLocaleDateString('id-ID')}
                        </td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
