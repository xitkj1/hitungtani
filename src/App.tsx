import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AccountModal } from './components/AccountModal';
import { ActualExpensesTab } from './components/ActualExpensesTab';
import { AuthGate } from './components/AuthGate';
import { CalculatorTab } from './components/CalculatorTab';
import { ComparisonTab } from './components/ComparisonTab';
import { FormalPrintModal } from './components/FormalPrintModal';
import { PricingModal } from './components/PricingModal';
import { SensitivityTab } from './components/SensitivityTab';
import { TabNav } from './components/TabNav';
import { TopNav } from './components/TopNav';
import { createCycleFromPreset, createEmptyCycle } from './data/presets';
import {
  addActualExpenseToDb,
  deleteActualExpenseFromDb,
  fetchActualExpenses,
  fetchPaymentTransactions,
  fetchSavedCycles,
  fetchUserSubscription,
  getStoredLocalSession,
  loginLocalDemoUser,
  saveFarmCycleToDb,
  signOutLocalUser,
} from './lib/dataService';
import {
  auth,
  consumeFirebaseRedirectResult,
  ensureFirebaseUserProfile,
  signOutFirebase,
} from './lib/firebase';
import type {
  ActualExpense,
  AppUser,
  FarmCycle,
  PaymentTransaction,
  UserSubscription,
  WorkspaceTab,
} from './types/agri';

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<UserSubscription>({
    plan_tier: 'free',
    valid_until: null,
  });
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [savedCycles, setSavedCycles] = useState<FarmCycle[]>([]);
  const [activeCycle, setActiveCycle] = useState<FarmCycle>(() => createEmptyCycle());
  const [actualExpenses, setActualExpenses] = useState<ActualExpense[]>([]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('calculator');

  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [isPricingOpen, setIsPricingOpen] = useState(false);
  const [pricingReason, setPricingReason] = useState<string | null>(null);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [printModalMode, setPrintModalMode] = useState<'summary' | 'formal' | null>(null);

  const loadAccountAndCycles = useCallback(async (currentUser: AppUser) => {
    try {
      const [sub, txs, cycles] = await Promise.all([
        fetchUserSubscription(currentUser.id),
        fetchPaymentTransactions(currentUser.id),
        fetchSavedCycles(currentUser.id).catch((err) => {
          console.error('Gagal memuat daftar lahan:', err);
          return [] as FarmCycle[];
        }),
      ]);
      setSubscription(sub);
      setTransactions(txs);
      setSavedCycles(cycles);
    } catch (err) {
      console.error('Gagal memuat data akun:', err);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    void consumeFirebaseRedirectResult().catch((err: unknown) => {
      if (!mounted) return;
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code) {
        setAuthError(
          `Gagal menyelesaikan login Google (${code}). Pastikan browser mengizinkan cookie/storage atau coba masuk kembali.`
        );
      }
    });

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (!mounted) return;
      if (fbUser) {
        const authUser: AppUser = {
          id: fbUser.uid,
          email: fbUser.email || 'petani@tanihitung.id',
          full_name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Petani',
          isGuest: false,
        };
        setUser(authUser);
        setAuthError(null);
        setAuthChecking(false);
        void ensureFirebaseUserProfile(fbUser).catch((err) => {
          console.error('Gagal menyinkronkan profil pengguna:', err);
        });
        void loadAccountAndCycles(authUser);
      } else {
        const localDemo = getStoredLocalSession();
        if (localDemo) {
          setUser(localDemo);
          setAuthChecking(false);
          void loadAccountAndCycles(localDemo);
        } else {
          setUser(null);
          setSavedCycles([]);
          setTransactions([]);
          setSubscription({ plan_tier: 'free', valid_until: null });
          setAuthChecking(false);
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [loadAccountAndCycles]);

  useEffect(() => {
    if (!user) {
      setActualExpenses([]);
      return;
    }
    let active = true;
    fetchActualExpenses(user.id, activeCycle.id)
      .then((list) => {
        if (active) setActualExpenses(list);
      })
      .catch((err) => {
        console.error('Gagal memuat realisasi pengeluaran:', err);
        if (active) setActualExpenses([]);
      });
    return () => {
      active = false;
    };
  }, [user, activeCycle.id]);

  const handleAuthenticated = (authedUser: AppUser) => {
    setUser(authedUser);
    void loadAccountAndCycles(authedUser);
  };

  const handleDemoSignIn = () => {
    const demoUser = loginLocalDemoUser();
    setUser(demoUser);
    void loadAccountAndCycles(demoUser);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F7F8F6] flex items-center justify-center p-6">
        <div className="bg-white border border-[#E2E6E1] rounded-xl px-6 py-4 text-sm font-medium text-[#526056]">
          Memeriksa sesi akun TaniHitung...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        initialError={authError}
        onAuthenticated={handleAuthenticated}
        onDemoSignIn={handleDemoSignIn}
      />
    );
  }

  const handleSelectPreset = (presetId: string) => {
    const nextCycle = createCycleFromPreset(presetId);
    setActiveCycle(nextCycle);
    setSaveFeedback(null);
  };

  const handleSelectSavedCycle = (cycleId: string) => {
    const found = savedCycles.find((c) => c.id === cycleId);
    if (found) {
      setActiveCycle(found);
      setSaveFeedback(null);
      setActiveTab('calculator');
    }
  };

  const handleSaveCycle = async () => {
    setSaveFeedback(null);
    if (!activeCycle.commodity_name.trim()) {
      setSaveFeedback({ type: 'error', message: 'Nama komoditas wajib diisi sebelum menyimpan.' });
      return;
    }
    if (!activeCycle.land_area || activeCycle.land_area <= 0 || !activeCycle.planting_days || activeCycle.planting_days <= 0) {
      setSaveFeedback({
        type: 'error',
        message: 'Luas lahan dan estimasi masa tanam wajib diisi lebih dari 0.',
      });
      return;
    }

    const isExistingSaved = savedCycles.some((c) => c.id === activeCycle.id);
    const hasPro = subscription.plan_tier === 'pro' || subscription.plan_tier === 'poktan';

    if (!isExistingSaved && !hasPro && savedCycles.length >= 2) {
      setPricingReason(
        'Paket Gratis dibatasi maksimal 2 lahan tersimpan. Upgrade ke TaniHitung Pro untuk menyimpan lahan tanpa batas.'
      );
      setIsPricingOpen(true);
      return;
    }

    setIsSaving(true);
    try {
      const { saved, error } = await saveFarmCycleToDb(user.id, activeCycle);
      if (error) {
        setSaveFeedback({ type: 'error', message: error });
        return;
      }
      setActiveCycle(saved);
      const updatedList = await fetchSavedCycles(user.id);
      setSavedCycles(updatedList);
      setSaveFeedback({
        type: 'success',
        message: `Data RAB "${saved.commodity_name}" berhasil disimpan.`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetCycle = () => {
    setActiveCycle(createEmptyCycle());
    setSaveFeedback(null);
  };

  const handleAddActualExpense = async (
    expense: Omit<ActualExpense, 'id' | 'created_at' | 'user_id'>
  ) => {
    const created = await addActualExpenseToDb(user.id, expense, activeCycle);
    setActualExpenses((prev) => [created, ...prev]);
    const updatedList = await fetchSavedCycles(user.id);
    setSavedCycles(updatedList);
  };

  const handleDeleteActualExpense = async (expenseId: string) => {
    await deleteActualExpenseFromDb(user.id, activeCycle.id, expenseId);
    setActualExpenses((prev) => prev.filter((e) => e.id !== expenseId));
  };

  const handleRefreshAccount = async () => {
    await loadAccountAndCycles(user);
  };

  const handleSignOut = async () => {
    await signOutFirebase().catch(() => undefined);
    signOutLocalUser();
    setUser(null);
    setSavedCycles([]);
    setTransactions([]);
    setActualExpenses([]);
    setSubscription({ plan_tier: 'free', valid_until: null });
    setActiveTab('calculator');
  };

  const openUpgradeModal = (reason?: string) => {
    setPricingReason(reason ?? null);
    setIsPricingOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F8F6] text-[#141A15]">
      <TopNav
        user={user}
        planTier={subscription.plan_tier}
        savedCycles={savedCycles}
        activeCycleId={activeCycle.id}
        onSelectPreset={handleSelectPreset}
        onSelectSavedCycle={handleSelectSavedCycle}
        onOpenAccountModal={() => setIsAccountOpen(true)}
        onOpenPricingModal={() => openUpgradeModal()}
      />

      <TabNav
        activeTab={activeTab}
        planTier={subscription.plan_tier}
        onChangeTab={setActiveTab}
      />

      <main className="no-print flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'calculator' && (
          <CalculatorTab
            cycle={activeCycle}
            planTier={subscription.plan_tier}
            isSaving={isSaving}
            saveFeedback={saveFeedback}
            onChangeCycle={(updated) => {
              setActiveCycle(updated);
              if (saveFeedback) setSaveFeedback(null);
            }}
            onSaveCycle={handleSaveCycle}
            onResetCycle={handleResetCycle}
            onOpenSummaryPrint={() => setPrintModalMode('summary')}
            onOpenFormalExport={() => setPrintModalMode('formal')}
            onOpenPricingModal={() =>
              openUpgradeModal(
                'Ekspor Dokumen RAB Formal (PDF & CSV) tersedia di paket TaniHitung Pro.'
              )
            }
          />
        )}

        {activeTab === 'actuals' && (
          <ActualExpensesTab
            cycle={activeCycle}
            expenses={actualExpenses}
            planTier={subscription.plan_tier}
            onAddExpense={handleAddActualExpense}
            onDeleteExpense={handleDeleteActualExpense}
            onOpenPricingModal={() => openUpgradeModal()}
          />
        )}

        {activeTab === 'sensitivity' && (
          <SensitivityTab
            cycle={activeCycle}
            planTier={subscription.plan_tier}
            onOpenPricingModal={() => openUpgradeModal()}
          />
        )}

        {activeTab === 'comparison' && (
          <ComparisonTab
            savedCycles={savedCycles}
            activeCycle={activeCycle}
            planTier={subscription.plan_tier}
            onOpenPricingModal={() => openUpgradeModal()}
            onSelectCycle={handleSelectSavedCycle}
          />
        )}
      </main>

      <footer className="no-print border-t border-[#E2E6E1] bg-white">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#526056]">
          <span>TaniHitung · Kalkulator RAB &amp; Kelayakan Usaha Tani Indonesia</span>
          {auth.currentUser && <span>Tersambung ke Firebase Cloud</span>}
        </div>
      </footer>

      <PricingModal
        isOpen={isPricingOpen}
        user={user}
        triggerReason={pricingReason}
        onClose={() => {
          setIsPricingOpen(false);
          setPricingReason(null);
        }}
        onUpgradeSuccess={handleRefreshAccount}
      />

      <AccountModal
        isOpen={isAccountOpen}
        user={user}
        subscription={subscription}
        transactions={transactions}
        onClose={() => setIsAccountOpen(false)}
        onSignOut={handleSignOut}
        onOpenPricingModal={() => openUpgradeModal()}
      />

      <FormalPrintModal
        isOpen={printModalMode !== null}
        mode={printModalMode ?? 'summary'}
        cycle={activeCycle}
        ownerName={user.full_name}
        onClose={() => setPrintModalMode(null)}
      />
    </div>
  );
}
