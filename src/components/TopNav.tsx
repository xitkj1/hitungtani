import { ChevronDown, Sprout, User, LockOpen } from 'lucide-react';
import { COMMODITY_PRESETS } from '../data/presets';
import type { AppUser, FarmCycle, PlanTier } from '../types/agri';

interface TopNavProps {
  user: AppUser;
  planTier: PlanTier;
  savedCycles: FarmCycle[];
  activeCycleId: string;
  onSelectPreset: (presetId: string) => void;
  onSelectSavedCycle: (cycleId: string) => void;
  onOpenAccountModal: () => void;
  onOpenPricingModal: () => void;
}

export function TopNav({
  user,
  planTier,
  savedCycles,
  activeCycleId,
  onSelectPreset,
  onSelectSavedCycle,
  onOpenAccountModal,
  onOpenPricingModal,
}: TopNavProps) {
  const tierLabel =
    planTier === 'pro' || planTier === 'poktan'
      ? 'Pro Aktif'
      : user.isGuest
      ? 'Akun Tamu'
      : 'Paket Gratis';

  return (
    <header className="no-print bg-white border-b border-[#E2E6E1]">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* Brand Title & Subtitle */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#1B4332] text-white flex items-center justify-center shrink-0">
            <Sprout className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-[#141A15] leading-tight truncate">
              TaniHitung
            </h1>
            <p className="text-xs text-[#526056] leading-tight truncate">
              Simulasi RAB &amp; Kelayakan Usaha Tani
            </p>
          </div>
        </div>

        {/* Utility Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Preset Selector */}
          <div className="relative">
            <label htmlFor="preset-selector" className="sr-only">
              Muat Contoh Komoditas
            </label>
            <select
              id="preset-selector"
              aria-label="Muat Contoh Komoditas"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  onSelectPreset(e.target.value);
                  e.target.value = '';
                }
              }}
              className="appearance-none bg-[#F7F8F6] hover:bg-[#EEF1EC] border border-[#E2E6E1] text-[#141A15] text-xs font-medium rounded-lg pl-3 pr-8 py-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30 focus:border-[#1B4332] transition-colors"
            >
              <option value="" disabled>
                Muat Contoh Komoditas
              </option>
              {COMMODITY_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#526056] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          {/* Saved Cycles Switcher */}
          <div className="relative">
            <label htmlFor="saved-cycles-selector" className="sr-only">
              Lahan Tersimpan
            </label>
            <select
              id="saved-cycles-selector"
              aria-label="Lahan Tersimpan"
              value={savedCycles.some((c) => c.id === activeCycleId) ? activeCycleId : ''}
              onChange={(e) => {
                if (e.target.value) {
                  onSelectSavedCycle(e.target.value);
                }
              }}
              className="appearance-none bg-[#F7F8F6] hover:bg-[#EEF1EC] border border-[#E2E6E1] text-[#141A15] text-xs font-medium rounded-lg pl-3 pr-8 py-2 max-w-[220px] truncate cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30 focus:border-[#1B4332] transition-colors"
            >
              <option value="" disabled>
                Lahan Tersimpan ({savedCycles.length})
              </option>
              {savedCycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.commodity_name} ({cycle.land_area} {cycle.land_unit})
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#526056] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          {planTier !== 'pro' && planTier !== 'poktan' && (
            <button
              type="button"
              onClick={onOpenPricingModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#B45309] bg-[#B45309]/10 hover:bg-[#B45309]/15 border border-[#B45309]/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Upgrade Pro
            </button>
          )}

          {/* Account & Tier Button */}
          <button
            type="button"
            onClick={onOpenAccountModal}
            aria-label={`Akun ${user.full_name} (${tierLabel})`}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-white hover:bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-[#1B4332]" aria-hidden="true" />
            <span className="font-semibold text-[#141A15] max-w-[110px] truncate">
              {user.full_name}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                planTier === 'pro' || planTier === 'poktan'
                  ? 'bg-[#15803D]/10 text-[#15803D] border border-[#15803D]/25'
                  : 'bg-[#F7F8F6] text-[#526056] border border-[#E2E6E1]'
              }`}
            >
              {tierLabel}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
