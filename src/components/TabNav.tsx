import { BarChart3, Calculator, Lock, ReceiptText, SlidersHorizontal } from 'lucide-react';
import type { PlanTier, WorkspaceTab } from '../types/agri';

interface TabNavProps {
  activeTab: WorkspaceTab;
  planTier: PlanTier;
  onChangeTab: (tab: WorkspaceTab) => void;
}

const TABS: Array<{
  id: WorkspaceTab;
  label: string;
  isPro: boolean;
  icon: typeof Calculator;
}> = [
  { id: 'calculator', label: 'Kalkulator RAB & Kelayakan', isPro: false, icon: Calculator },
  { id: 'actuals', label: 'Realisasi vs. Rencana', isPro: true, icon: ReceiptText },
  { id: 'sensitivity', label: 'Simulasi Risiko & Sensitivitas', isPro: true, icon: SlidersHorizontal },
  { id: 'comparison', label: 'Perbandingan Antar-Musim', isPro: true, icon: BarChart3 },
];

export function TabNav({ activeTab, planTier, onChangeTab }: TabNavProps) {
  const hasPro = planTier === 'pro' || planTier === 'poktan';

  return (
    <nav
      aria-label="Navigasi Ruang Kerja"
      className="no-print bg-white border-b border-[#E2E6E1]"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
        <div
          role="tablist"
          aria-label="Fitur TaniHitung"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-px"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const showLock = tab.isPro && !hasPro;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#1B4332] text-[#1B4332] font-semibold'
                    : 'border-transparent text-[#526056] hover:text-[#141A15] hover:border-[#E2E6E1]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
                {showLock && (
                  <Lock
                    className="w-3.5 h-3.5 text-[#B45309] shrink-0"
                    aria-label="Fitur Pro"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
