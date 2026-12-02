import { useEffect, useState } from 'react';
import { Check, Sprout } from 'lucide-react';
import {
  diagnoseAuthNetworkFailure,
  signInWithFirebaseGoogle,
  signInWithFirebaseGoogleRedirect,
  warmUpFirebaseAuthConnections,
} from '../lib/firebase';
import type { AppUser } from '../types/agri';

interface AuthGateProps {
  initialError?: string | null;
  onAuthenticated: (user: AppUser) => void;
  onDemoSignIn: () => void;
}

const CAPABILITIES = [
  'Simulasi RAB biaya tetap & biaya variabel per musim tanam',
  'Perhitungan otomatis HPP/kg, R/C Ratio, dan Titik Impas (BEP)',
  'Buku kas realisasi lapangan & uji sensitivitas harga pupuk/panen',
];

function GoogleLogoIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

function isStandaloneWindow(): boolean {
  try {
    return typeof window !== 'undefined' && window.self === window.top;
  } catch {
    return false;
  }
}

export function AuthGate({ initialError = null, onAuthenticated, onDemoSignIn }: AuthGateProps) {
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);

  useEffect(() => {
    warmUpFirebaseAuthConnections();
  }, []);

  useEffect(() => {
    if (initialError) {
      setErrorMsg(initialError);
    }
  }, [initialError]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setShowRedirectFallback(false);
    setGoogleLoading(true);
    try {
      const fbUser = await signInWithFirebaseGoogle();
      onAuthenticated({
        id: fbUser.uid,
        email: fbUser.email || 'petani@tanihitung.id',
        full_name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Petani',
        isGuest: false,
      });
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMsg('Jendela login Google ditutup sebelum proses selesai.');
        setShowRedirectFallback(isStandaloneWindow());
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg(
          'Popup login Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.'
        );
        setShowRedirectFallback(isStandaloneWindow());
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg(
          `Domain "${window.location.hostname}" belum terdaftar di Firebase Console -> Authentication -> Settings -> Authorized domains.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg('Provider Login Google belum diaktifkan di Firebase Console.');
      } else if (code === 'auth/network-request-failed') {
        const probe = await diagnoseAuthNetworkFailure();
        const blocked: string[] = [];
        if (!probe.apisGoogle) blocked.push('apis.google.com');
        if (!probe.firebaseAuthHost) blocked.push('firebaseapp.com');
        if (!probe.identityToolkit) blocked.push('identitytoolkit.googleapis.com');

        if (blocked.length > 0) {
          setErrorMsg(
            `Browser atau jaringan Anda memblokir akses ke ${blocked.join(', ')}. Matikan sementara AdBlock / Brave Shields / ekstensi privasi atau ganti DNS/jaringan, lalu coba lagi.`
          );
        } else {
          setErrorMsg(
            'Inisialisasi popup Google melewati batas waktu 5 detik (timeout). Silakan klik "Masuk dengan Google" sekali lagi atau gunakan Mode Redirect di bawah.'
          );
          setShowRedirectFallback(isStandaloneWindow());
        }
      } else {
        setErrorMsg(
          `Gagal masuk dengan Google${code ? ` (${code})` : ''}. Coba muat ulang halaman dan ulangi lagi.`
        );
        setShowRedirectFallback(isStandaloneWindow());
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleRedirect = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    try {
      await signInWithFirebaseGoogleRedirect();
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      setErrorMsg(
        `Mode redirect gagal dijalankan${code ? ` (${code})` : ''}. Pastikan browser mengizinkan cookie/storage untuk login Google.`
      );
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F6] text-[#141A15] flex flex-col justify-center px-4 py-10">
      <div className="max-w-4xl w-full mx-auto grid grid-cols-1 md:grid-cols-12 bg-white border border-[#E2E6E1] rounded-xl overflow-hidden">
        {/* Left Context Column */}
        <div className="md:col-span-5 bg-[#1B4332] text-white p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <Sprout className="w-5 h-5 text-white" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight leading-tight">TaniHitung</h1>
                <p className="text-xs text-white/80">Simulasi RAB &amp; Kelayakan Usaha Tani</p>
              </div>
            </div>

            <h2 className="text-lg font-semibold leading-snug mb-3">
              Masuk untuk mulai menghitung biaya &amp; kelayakan panen
            </h2>
            <p className="text-xs text-white/80 leading-relaxed mb-6">
              Seluruh data lahan, anggaran saprodi, dan riwayat simulasi tersimpan aman per akun pengguna.
            </p>

            <ul className="space-y-3">
              {CAPABILITIES.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs text-white/90">
                  <Check className="w-4 h-4 text-[#A7F3D0] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right Login Column */}
        <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-6">
          <div>
            <h2 className="text-xl font-bold text-[#141A15]">Masuk ke TaniHitung</h2>
            <p className="text-xs text-[#526056] mt-1.5 leading-relaxed">
              Gunakan akun Google Anda untuk menyinkronkan data RAB lahan, buku kas realisasi, dan simulasi usaha tani secara otomatis.
            </p>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="w-full py-3 px-4 bg-white hover:bg-[#F7F8F6] disabled:opacity-60 border border-[#E2E6E1] text-[#141A15] text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-3 cursor-pointer shadow-xs"
          >
            <GoogleLogoIcon />
            <span>{googleLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Google'}</span>
          </button>

          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-[#B91C1C]/8 border border-[#B91C1C]/25 text-xs font-medium text-[#B91C1C] space-y-2.5"
            >
              <p>{errorMsg}</p>
              {showRedirectFallback && (
                <button
                  type="button"
                  onClick={handleGoogleRedirect}
                  disabled={googleLoading}
                  className="px-3 py-1.5 rounded-md bg-white border border-[#B91C1C]/30 text-[#141A15] hover:bg-[#F7F8F6] text-xs font-semibold cursor-pointer"
                >
                  Coba Masuk Google (Mode Redirect)
                </button>
              )}
            </div>
          )}

          <div className="pt-5 border-t border-[#E2E6E1]">
            <p className="text-xs text-[#526056] mb-2.5">
              Ingin langsung mencoba simulasi terlebih dahulu?
            </p>
            <button
              type="button"
              onClick={onDemoSignIn}
              disabled={googleLoading}
              className="w-full py-2.5 px-4 bg-[#F7F8F6] hover:bg-[#EEF1EC] border border-[#E2E6E1] text-[#141A15] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
            >
              Masuk Cepat dengan Akun Demo (Budi Santoso)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
