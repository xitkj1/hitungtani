import { useState, type FormEvent } from 'react';
import { Check, Eye, EyeOff, Sprout } from 'lucide-react';
import {
  diagnoseAuthNetworkFailure,
  registerWithUsernamePassword,
  signInWithUsernamePassword,
} from '../lib/firebase';
import type { AppUser } from '../types/agri';

interface AuthGateProps {
  onAuthenticated: (user: AppUser) => void;
  onDemoSignIn: () => void;
}

const CAPABILITIES = [
  'Simulasi RAB biaya tetap & biaya variabel per musim tanam',
  'Perhitungan otomatis HPP/kg, R/C Ratio, dan Titik Impas (BEP)',
  'Buku kas realisasi lapangan & uji sensitivitas harga pupuk/panen',
];

export function AuthGate({ onAuthenticated, onDemoSignIn }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const fbUser =
        mode === 'login'
          ? await signInWithUsernamePassword(username, password)
          : await registerWithUsernamePassword(username, password, fullName);

      onAuthenticated({
        id: fbUser.uid,
        email: fbUser.email || 'petani@akun.tanihitung.id',
        full_name:
          fbUser.displayName ||
          fullName.trim() ||
          username.trim() ||
          fbUser.email?.split('@')[0] ||
          'Petani',
        isGuest: false,
      });
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      const message = err instanceof Error ? err.message : '';

      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('Username atau password salah.');
      } else if (code === 'auth/email-already-in-use') {
        setErrorMsg('Username tersebut sudah terdaftar. Silakan masuk lewat tab Masuk.');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('Password terlalu lemah. Gunakan minimal 6 karakter.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMsg('Terlalu banyak percobaan login gagal. Tunggu sebentar lalu coba lagi.');
      } else if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/admin-restricted-operation'
      ) {
        setErrorMsg(
          'Login Username/Password (Email/Password) belum diaktifkan di Firebase Console -> Authentication -> Sign-in method.'
        );
      } else if (code === 'auth/network-request-failed') {
        const probe = await diagnoseAuthNetworkFailure();
        if (!probe.identityToolkit) {
          setErrorMsg(
            'Browser atau jaringan Anda memblokir akses ke identitytoolkit.googleapis.com. Matikan sementara AdBlock / Brave Shields atau aktifkan Secure DNS (1.1.1.1 / 8.8.8.8) di pengaturan browser.'
          );
        } else {
          setErrorMsg('Koneksi ke server autentikasi terganggu. Silakan coba beberapa saat lagi.');
        }
      } else if (!code && message) {
        setErrorMsg(message);
      } else {
        setErrorMsg(
          `Gagal memproses akun${code ? ` (${code})` : ''}. Periksa kembali username dan password Anda.`
        );
      }
    } finally {
      setLoading(false);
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
        <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-5">
          <div>
            <h2 className="text-xl font-bold text-[#141A15]">
              {mode === 'login' ? 'Masuk ke TaniHitung' : 'Daftar Akun Baru'}
            </h2>
            <p className="text-xs text-[#526056] mt-1 leading-relaxed">
              Gunakan username dan password untuk menyimpan dan menyinkronkan data RAB lahan Anda.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F7F8F6] border border-[#E2E6E1] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-[#141A15] border border-[#E2E6E1]'
                  : 'text-[#526056] hover:text-[#141A15]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-[#141A15] border border-[#E2E6E1]'
                  : 'text-[#526056] hover:text-[#141A15]'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-medium text-[#141A15] mb-1.5"
                >
                  Nama Lengkap / Kelompok Tani
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  autoComplete="name"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6E1] rounded-lg focus:outline-none focus:border-[#1B4332]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-username"
                className="block text-xs font-medium text-[#141A15] mb-1.5"
              >
                Username
              </label>
              <input
                id="auth-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: budi_tani"
                autoComplete="username"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6E1] rounded-lg focus:outline-none focus:border-[#1B4332]"
              />
              {mode === 'register' && (
                <p className="text-[11px] text-[#526056] mt-1">
                  3-32 karakter (huruf kecil, angka, titik, atau garis bawah).
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[#141A15] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full px-3.5 py-2.5 pr-10 text-sm bg-white border border-[#E2E6E1] rounded-lg focus:outline-none focus:border-[#1B4332]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[#526056] hover:text-[#141A15] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-lg bg-[#B91C1C]/8 border border-[#B91C1C]/25 text-xs font-medium text-[#B91C1C]"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {loading
                ? 'Memproses...'
                : mode === 'login'
                  ? 'Masuk'
                  : 'Daftar & Masuk'}
            </button>
          </form>

          <div className="pt-4 border-t border-[#E2E6E1]">
            <p className="text-xs text-[#526056] mb-2.5">
              Ingin langsung mencoba simulasi terlebih dahulu?
            </p>
            <button
              type="button"
              onClick={onDemoSignIn}
              disabled={loading}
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
