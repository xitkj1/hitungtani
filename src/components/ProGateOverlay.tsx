import { Lock } from 'lucide-react';
import type { ReactNode } from 'react';

interface ProGateOverlayProps {
  featureTitle: string;
  featureDescription: string;
  onUpgradeClick: () => void;
  children: ReactNode;
}

export function ProGateOverlay({
  featureTitle,
  featureDescription,
  onUpgradeClick,
  children,
}: ProGateOverlayProps) {
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none select-none opacity-45 blur-[2px] max-h-[540px] overflow-hidden"
      >
        {children}
      </div>

      <div className="absolute inset-0 flex items-center justify-center p-4 bg-[#F7F8F6]/65">
        <div className="max-w-md w-full bg-white border border-[#E2E6E1] rounded-xl p-6 text-center shadow-sm">
          <div className="w-11 h-11 rounded-lg bg-[#B45309]/10 border border-[#B45309]/25 text-[#B45309] flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs font-semibold text-[#B45309] tracking-wide mb-1">
            Fitur Eksklusif TaniHitung Pro
          </p>
          <h2 className="text-lg font-bold text-[#141A15] mb-2">{featureTitle}</h2>
          <p className="text-sm text-[#526056] leading-relaxed mb-5">{featureDescription}</p>
          <button
            type="button"
            onClick={onUpgradeClick}
            className="w-full px-4 py-2.5 bg-[#1B4332] hover:bg-[#143326] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Buka Fitur dengan TaniHitung Pro
          </button>
          <p className="mt-3 text-xs text-[#526056]">
            Mulai dari Rp29.000/bulan atau Rp99.000 per musim tanam (6 bulan).
          </p>
        </div>
      </div>
    </div>
  );
}
