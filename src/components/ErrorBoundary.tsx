import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan saat memproses data aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('TaniHitung ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = 'Terjadi gangguan saat mengakses data. Silakan muat ulang halaman.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendly = 'Izin akses data Firestore ditolak. Pastikan Anda sudah masuk dengan akun Google yang terverifikasi.';
      }

      return (
        <div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-[#E2E6E1] rounded-xl p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-full bg-[#B91C1C]/10 text-[#B91C1C] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#141A15]">Gagal Memuat TaniHitung</h1>
              <p className="text-xs text-[#526056] mt-1.5 leading-relaxed">{friendly}</p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
