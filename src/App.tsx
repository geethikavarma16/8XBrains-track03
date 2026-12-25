import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Bell, Mic, CheckCircle2 } from 'lucide-react';
import {
  INITIAL_BILLS,
  INITIAL_LEAKS,
  INITIAL_PAUSE_HISTORY,
  INITIAL_PROFILE,
  INITIAL_TRANSACTIONS,
} from './data/seedData';
import { INITIAL_VAULT_GOALS } from './data/vaultContent';
import {
  FinanceProfile,
  FinanceSnapshot,
  NavTab,
  OwnedItem,
  PauseDecisionRecord,
  RecurringLeak,
  SavingsGoal,
  Transaction,
  UpcomingBill,
  WaitlistReminder,
} from './types/finance';
import {
  computeEmiMonthlyTotal,
  computeExpenseMonthlyTotal,
  INITIAL_ONBOARDING_DATA,
  OnboardingData,
  OnboardingScreen,
} from './types/onboarding';
import { currentTimeLabel, formatINR } from './utils/format';
import { getIsoToday } from './utils/expenseEngine';
import { BottomNav, DesktopSidebar } from './components/Navigation';
import { BrandLogo } from './components/ui/BrandLogo';
import { TodayScreen } from './components/TodayScreen';
import { QuickExpenseModal } from './components/QuickExpenseModal';
import { VoiceAssistantModal } from './components/VoiceAssistantModal';
import { AllBillsModal, NotificationsModal, ProfileModal } from './components/TodayModals';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';

const PauseScreen = lazy(() =>
  import('./components/PauseScreen').then((m) => ({ default: m.PauseScreen }))
);
const LeaksScreen = lazy(() =>
  import('./components/LeaksScreen').then((m) => ({ default: m.LeaksScreen }))
);
const PennyVaultScreen = lazy(() =>
  import('./components/PennyVaultScreen').then((m) => ({ default: m.PennyVaultScreen }))
);

function leakMonthlyEquivalent(l: RecurringLeak): number {
  return l.cadence === 'Annual' ? Math.round(l.amount / 12) : l.amount;
}

function TabLoadingFallback() {
  return (
    <div className="rounded-3xl border border-[#E2E8E3] bg-white p-8 flex items-center justify-center gap-3 text-[13.5px] font-medium text-[#52605A]">
      <span className="h-4 w-4 rounded-full border-2 border-[#123D32] border-t-transparent animate-spin" />
      <span>Loading view...</span>
    </div>
  );
}

const DEMO_STORAGE_KEY = 'pennywise_state_v4';
const SESSION_STORAGE_KEY = 'pennywise_session_v1';
const USER_PROFILES_STORAGE_KEY = 'pennywise_user_profiles_v1';

type AuthMode = 'onboarding' | 'demo' | 'user';

interface SessionState {
  mode: AuthMode;
  activeIdentifier?: string;
}

interface SavedUserWorkspace {
  onboardingData: OnboardingData;
  state: PersistedState;
}

const DEFAULT_OWNED_ITEMS: OwnedItem[] = [
  { id: 'own-1', name: 'Lipstick', countLabel: '2 owned' },
  { id: 'own-2', name: 'Handbag', countLabel: '1 daily tote' },
];

interface PersistedState {
  transactions: Transaction[];
  bills: UpcomingBill[];
  leaks: RecurringLeak[];
  goals: SavingsGoal[];
  monthlySavedThisMonth: number;
  completedLessonIds: string[];
  quizBestScore: number;
  pauseHistory: PauseDecisionRecord[];
  ownedItems: OwnedItem[];
  useMemory: boolean;
  waitlistReminders: WaitlistReminder[];
}

function getDefaultDemoState(): PersistedState {
  return {
    transactions: INITIAL_TRANSACTIONS,
    bills: INITIAL_BILLS,
    leaks: INITIAL_LEAKS,
    goals: INITIAL_VAULT_GOALS,
    monthlySavedThisMonth: 2500,
    completedLessonIds: ['what-is-investing'],
    quizBestScore: 0,
    pauseHistory: INITIAL_PAUSE_HISTORY,
    ownedItems: DEFAULT_OWNED_ITEMS,
    useMemory: true,
    waitlistReminders: [],
  };
}

function getDaysLeftInMonth(): number {
  const now = new Date();
  const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(1, totalDays - now.getDate() + 1);
}

function computeDaysUntilLabel(dueDateStr?: string): { dueLabel: string; daysUntil: number } {
  if (!dueDateStr) return { dueLabel: 'Monthly', daysUntil: 15 };
  const parsed = Number(dueDateStr);
  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 31) {
    const today = new Date().getDate();
    const diff = parsed >= today ? parsed - today : 30 - today + parsed;
    const dueLabel = diff === 0 ? 'Due today' : `In ${diff} day${diff === 1 ? '' : 's'}`;
    return { dueLabel, daysUntil: diff };
  }
  const dt = new Date(dueDateStr);
  if (!Number.isNaN(dt.getTime())) {
    const diffDays = Math.max(0, Math.ceil((dt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
    return {
      dueLabel: dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      daysUntil: diffDays,
    };
  }
  return { dueLabel: dueDateStr, daysUntil: 10 };
}

function hydrateStateFromOnboarding(data: OnboardingData, existing?: PersistedState): PersistedState {
  const bills: UpcomingBill[] = [
    ...data.fixedExpenses.map((exp) => {
      const { dueLabel, daysUntil } = computeDaysUntilLabel(exp.dueDate);
      return {
        id: `bill-exp-${exp.id}`,
        title: exp.name,
        amount:
          exp.frequency === 'Quarterly'
            ? Math.round(exp.amount / 3)
            : exp.frequency === 'Yearly'
              ? Math.round(exp.amount / 12)
              : exp.amount,
        dueLabel,
        kind: exp.name.toLowerCase().includes('rent') ? ('Rent' as const) : ('Bill' as const),
        daysUntil,
        autopay: false,
        paid: false,
      };
    }),
    ...data.emis.map((emi) => {
      const { dueLabel, daysUntil } = computeDaysUntilLabel(emi.dueDate);
      return {
        id: `bill-emi-${emi.id}`,
        title: emi.name,
        amount: emi.monthlyInstallment,
        dueLabel,
        kind: 'EMI' as const,
        daysUntil,
        autopay: false,
        paid: false,
      };
    }),
  ];

  const leaks: RecurringLeak[] = data.subscriptions.map((sub) => ({
    id: `leak-sub-${sub.id}`,
    name: sub.name,
    amount: sub.amount,
    cadence: sub.frequency,
    kind: 'Subscription',
    nextDebitLabel: sub.nextPaymentDate || 'Check provider app',
    lastUsedLabel: 'Added during onboarding',
    status: 'active',
    upiHandleOrProvider: 'Added manually',
    cancelSteps: [
      `Open the ${sub.name} app or website and sign in to your account.`,
      'Go to Account / Billing / Subscription settings.',
      'Select Cancel or Pause subscription and confirm.',
      'If paid via UPI AutoPay, check your UPI app mandates list to stop future debits.',
    ],
    note: 'Added during setup — PennyWise does not auto-detect or auto-cancel mandates.',
  }));

  const goals: SavingsGoal[] = data.goals.map((g, idx) => ({
    id: g.id,
    tier:
      idx === 0 || g.name.toLowerCase().includes('emergency')
        ? 'Safety Cushion'
        : '3–5 Year Goals',
    title: g.name,
    subtitle: g.targetDate ? `Target: ${g.targetDate}` : 'Personal savings goal',
    saved: g.currentSaved,
    target: Math.max(1, g.targetAmount),
    monthlyContribution:
      data.goals.length > 0 ? Math.round(data.monthlySavingsTarget / data.goals.length) : 0,
    horizonLabel: g.targetDate || 'Flexible timeline',
    targetDate: g.targetDate,
    description: 'Tracked manually from your profile — no bank account is linked.',
  }));

  return {
    transactions: existing?.transactions || [],
    bills,
    leaks,
    goals,
    monthlySavedThisMonth: existing?.monthlySavedThisMonth ?? 0,
    completedLessonIds: existing?.completedLessonIds || [],
    quizBestScore: existing?.quizBestScore ?? 0,
    pauseHistory: existing?.pauseHistory || [],
    ownedItems: existing?.ownedItems || [],
    useMemory: existing?.useMemory ?? true,
    waitlistReminders: existing?.waitlistReminders || [],
  };
}

function buildUserProfile(data: OnboardingData): FinanceProfile {
  const monthlyIncome = data.incomeSkipped ? 0 : Math.max(0, data.monthlyIncome || 0);
  const fixedExpenses =
    computeExpenseMonthlyTotal(data.fixedExpenses) + computeEmiMonthlyTotal(data.emis);
  const monthlySavingsGoal = Math.max(0, data.monthlySavingsTarget || 0);
  const daysLeftInMonth = getDaysLeftInMonth();
  const remainingBeforeFlexAndSave = monthlyIncome - fixedExpenses;
  const dailyBaseAllowance =
    monthlyIncome > 0
      ? Math.max(0, Math.round((remainingBeforeFlexAndSave - monthlySavingsGoal) / daysLeftInMonth))
      : 0;

  return {
    userName: data.fullName.trim() || 'PennyWise User',
    city: 'Local Profile',
    monthlyIncome,
    fixedExpenses,
    monthlySavingsGoal,
    availableBankBalance: Math.max(0, remainingBeforeFlexAndSave),
    dailyBaseAllowance,
    daysLeftInMonth,
  };
}

function loadDemoState(): PersistedState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions
          : INITIAL_TRANSACTIONS,
        bills: Array.isArray(parsed.bills) ? parsed.bills : INITIAL_BILLS,
        leaks: Array.isArray(parsed.leaks) ? parsed.leaks : INITIAL_LEAKS,
        goals: Array.isArray(parsed.goals) ? parsed.goals : INITIAL_VAULT_GOALS,
        monthlySavedThisMonth:
          typeof parsed.monthlySavedThisMonth === 'number' ? parsed.monthlySavedThisMonth : 2500,
        completedLessonIds: Array.isArray(parsed.completedLessonIds)
          ? parsed.completedLessonIds
          : ['what-is-investing'],
        quizBestScore: typeof parsed.quizBestScore === 'number' ? parsed.quizBestScore : 0,
        pauseHistory: Array.isArray(parsed.pauseHistory)
          ? parsed.pauseHistory
          : INITIAL_PAUSE_HISTORY,
        ownedItems: Array.isArray(parsed.ownedItems) ? parsed.ownedItems : DEFAULT_OWNED_ITEMS,
        useMemory: typeof parsed.useMemory === 'boolean' ? parsed.useMemory : true,
        waitlistReminders: Array.isArray(parsed.waitlistReminders) ? parsed.waitlistReminders : [],
      };
    }
  } catch {
    // Fallback to initial demonstration state if storage is unavailable
  }
  return getDefaultDemoState();
}

function loadSession(): SessionState {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SessionState;
      if (parsed.mode === 'demo' || parsed.mode === 'user' || parsed.mode === 'onboarding') {
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return { mode: 'onboarding' };
}

function loadUserWorkspaces(): Record<string, SavedUserWorkspace> {
  try {
    const raw = localStorage.getItem(USER_PROFILES_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as Record<string, SavedUserWorkspace>;
  } catch {
    // Ignore
  }
  return {};
}

function saveUserWorkspaces(workspaces: Record<string, SavedUserWorkspace>): void {
  try {
    localStorage.setItem(USER_PROFILES_STORAGE_KEY, JSON.stringify(workspaces));
  } catch {
    // Ignore
  }
}

export default function App() {
  const [session, setSession] = useState<SessionState>(() => loadSession());
  const [activeTab, setActiveTab] = useState<NavTab>('today');
  const [onboardingInitialScreen, setOnboardingInitialScreen] =
    useState<OnboardingScreen>('welcome');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const [onboardingData, setOnboardingData] = useState<OnboardingData>(() => {
    const initialSession = loadSession();
    if (initialSession.mode === 'user' && initialSession.activeIdentifier) {
      const ws = loadUserWorkspaces()[initialSession.activeIdentifier];
      if (ws?.onboardingData) return ws.onboardingData;
    }
    return INITIAL_ONBOARDING_DATA;
  });

  const [state, setState] = useState<PersistedState>(() => {
    const initialSession = loadSession();
    if (initialSession.mode === 'user' && initialSession.activeIdentifier) {
      const ws = loadUserWorkspaces()[initialSession.activeIdentifier];
      if (ws?.state) return ws.state;
    }
    return loadDemoState();
  });

  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [billsModalFromBell, setBillsModalFromBell] = useState(false);
  const [pendingPausePrompt, setPendingPausePrompt] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const isDemoMode = session.mode === 'demo';

  // Persist session mode
  useEffect(() => {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    } catch {
      // Ignore
    }
  }, [session]);

  // Persist active workspace state (demo or user)
  useEffect(() => {
    try {
      if (session.mode === 'demo') {
        localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
      } else if (session.mode === 'user' && session.activeIdentifier) {
        const all = loadUserWorkspaces();
        all[session.activeIdentifier] = { onboardingData, state };
        saveUserWorkspaces(all);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [session, state, onboardingData]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (msg: string) => setToast(msg);

  const activeBaseProfile = useMemo<FinanceProfile>(
    () => (isDemoMode ? INITIAL_PROFILE : buildUserProfile(onboardingData)),
    [isDemoMode, onboardingData]
  );

  const extraExpensesAdded = useMemo(() => {
    if (!isDemoMode) {
      return state.transactions
        .filter((t) => t.type === 'expense')
        .reduce((sum, t) => sum + t.amount, 0);
    }
    const initialIds = new Set(INITIAL_TRANSACTIONS.map((t) => t.id));
    return state.transactions
      .filter((t) => t.type === 'expense' && !initialIds.has(t.id))
      .reduce((sum, t) => sum + t.amount, 0);
  }, [state.transactions, isDemoMode]);

  const todaySpent = useMemo(() => {
    const todayIso = getIsoToday();
    return state.transactions
      .filter((t) => t.type === 'expense' && (t.isoDate === todayIso || t.dateLabel === 'Today'))
      .reduce((sum, t) => sum + t.amount, 0);
  }, [state.transactions]);

  const extraSavingsAdded = useMemo(() => {
    if (!isDemoMode) {
      return state.transactions
        .filter((t) => t.type === 'saving')
        .reduce((sum, t) => sum + t.amount, 0);
    }
    const initialIds = new Set(INITIAL_TRANSACTIONS.map((t) => t.id));
    return state.transactions
      .filter((t) => t.type === 'saving' && !initialIds.has(t.id))
      .reduce((sum, t) => sum + t.amount, 0);
  }, [state.transactions, isDemoMode]);

  const extraIncomeAdded = useMemo(() => {
    if (!isDemoMode) {
      return state.transactions
        .filter((t) => t.type === 'income')
        .reduce((sum, t) => sum + t.amount, 0);
    }
    const initialIds = new Set(INITIAL_TRANSACTIONS.map((t) => t.id));
    return state.transactions
      .filter((t) => t.type === 'income' && !initialIds.has(t.id))
      .reduce((sum, t) => sum + t.amount, 0);
  }, [state.transactions, isDemoMode]);

  const safeToSpendToday = activeBaseProfile.dailyBaseAllowance - todaySpent;
  const remainingFlexibleBudget = Math.max(
    0,
    activeBaseProfile.monthlyIncome +
      extraIncomeAdded -
      activeBaseProfile.fixedExpenses -
      activeBaseProfile.monthlySavingsGoal -
      extraExpensesAdded
  );
  const availableBankBalance = Math.max(
    0,
    activeBaseProfile.availableBankBalance +
      extraIncomeAdded -
      extraExpensesAdded -
      extraSavingsAdded
  );

  const profileWithLiveBalance = useMemo(
    () => ({
      ...activeBaseProfile,
      monthlyIncome: activeBaseProfile.monthlyIncome + extraIncomeAdded,
      availableBankBalance,
    }),
    [activeBaseProfile, availableBankBalance, extraIncomeAdded]
  );

  const unusedLeaks = useMemo(
    () => state.leaks.filter((l) => l.status === 'unused'),
    [state.leaks]
  );
  const monthlyRecurringTotal = useMemo(
    () =>
      state.leaks
        .filter((l) => l.kind !== 'Credit Card' && l.status !== 'paused_by_user')
        .reduce((sum, l) => sum + leakMonthlyEquivalent(l), 0),
    [state.leaks]
  );

  const fallbackPrimaryGoal: SavingsGoal = useMemo(
    () => ({
      id: 'starter-goal',
      tier: 'Safety Cushion',
      title: 'Emergency Fund',
      subtitle: 'No goal added yet',
      saved: 0,
      target: Math.max(1000, activeBaseProfile.monthlySavingsGoal * 3 || 15000),
      monthlyContribution: activeBaseProfile.monthlySavingsGoal,
      horizonLabel: 'Flexible timeline',
      description: 'Add your first savings goal in PennyVault to track progress.',
    }),
    [activeBaseProfile.monthlySavingsGoal]
  );

  const primaryGoal = state.goals[0] || fallbackPrimaryGoal;
  const reminderCount =
    state.bills.filter((b) => !b.paid && b.daysUntil <= 4).length +
    unusedLeaks.length +
    state.waitlistReminders.length;

  const financeSnapshot: FinanceSnapshot = useMemo(
    () => ({
      safeToSpendToday,
      remainingFlexibleBudget,
      availableBankBalance,
      monthlyIncome: activeBaseProfile.monthlyIncome + extraIncomeAdded,
      fixedExpenses: activeBaseProfile.fixedExpenses,
      emergencySaved: primaryGoal.saved,
      emergencyTarget: primaryGoal.target,
      monthlyRecurringTotal,
      unusedSubscriptionsCount: unusedLeaks.length,
    }),
    [
      safeToSpendToday,
      remainingFlexibleBudget,
      availableBankBalance,
      activeBaseProfile.monthlyIncome,
      extraIncomeAdded,
      activeBaseProfile.fixedExpenses,
      primaryGoal.saved,
      primaryGoal.target,
      monthlyRecurringTotal,
      unusedLeaks.length,
    ]
  );

  /* ---------- Onboarding & Session Handlers ---------- */
  const handleExploreDemo = () => {
    setIsEditingProfile(false);
    setState(loadDemoState());
    setSession({ mode: 'demo' });
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoginExisting = (identifier: string): boolean => {
    const normalizedId = identifier.trim().toLowerCase();
    const ws = loadUserWorkspaces()[normalizedId];
    if (ws) {
      setOnboardingData(ws.onboardingData);
      setState(ws.state);
      setSession({ mode: 'user', activeIdentifier: normalizedId });
      setIsEditingProfile(false);
      setActiveTab('today');
      showToast(`Welcome back, ${ws.onboardingData.fullName || 'friend'}!`);
      return true;
    }
    return false;
  };

  const handleCompleteOnboarding = (data: OnboardingData) => {
    const identifier = (data.identifier || 'local-user').trim().toLowerCase();
    const normalizedData: OnboardingData = { ...data, identifier };
    const existingWorkspace = isEditingProfile && session.mode === 'user' ? state : undefined;
    const nextState = hydrateStateFromOnboarding(normalizedData, existingWorkspace);

    const all = loadUserWorkspaces();
    all[identifier] = { onboardingData: normalizedData, state: nextState };
    saveUserWorkspaces(all);

    setOnboardingData(normalizedData);
    setState(nextState);
    setSession({ mode: 'user', activeIdentifier: identifier });
    setIsEditingProfile(false);
    setActiveTab('today');
    showToast(isEditingProfile ? 'Financial profile updated' : 'Your PennyWise profile is ready!');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEditProfile = () => {
    if (isDemoMode) {
      setOnboardingInitialScreen('language');
      setIsEditingProfile(false);
    } else {
      setOnboardingInitialScreen('summary');
      setIsEditingProfile(true);
    }
    setSession((prev) => ({ ...prev, mode: 'onboarding' }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setIsEditingProfile(false);
    setSession((prev) => ({
      mode: prev.activeIdentifier ? 'user' : 'demo',
      activeIdentifier: prev.activeIdentifier,
    }));
  };

  const handleLogout = () => {
    setIsEditingProfile(false);
    setOnboardingInitialScreen('welcome');
    setSession({ mode: 'onboarding' });
    setActiveTab('today');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- Core App Handlers ---------- */
  const handleLogTransaction = (tx: Transaction) => {
    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
    }));
    showToast(
      tx.type === 'income'
        ? `Income saved successfully! (+${formatINR(tx.amount)})`
        : `Expense saved successfully! (${formatINR(tx.amount)})`
    );
  };

  const handleUpdateTransaction = (updated: Transaction) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((t) => (t.id === updated.id ? updated : t)),
    }));
    showToast(`Updated ${updated.title} · ${formatINR(updated.amount)}`);
  };

  const handleDeleteTransaction = (id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
    showToast('Transaction deleted');
  };

  const handleToggleBillPaid = (id: string) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => (b.id === id ? { ...b, paid: !b.paid } : b)),
    }));
  };

  const handleToggleLeakPaused = (id: string) => {
    setState((prev) => {
      const target = prev.leaks.find((l) => l.id === id);
      if (!target) return prev;
      const nextStatus: RecurringLeak['status'] =
        target.status === 'paused_by_user' ? 'review' : 'paused_by_user';
      const monthlySaved = leakMonthlyEquivalent(target);
      showToast(
        nextStatus === 'paused_by_user'
          ? `${target.name} marked paused · tracking ${formatINR(monthlySaved)}/mo saved`
          : `${target.name} marked active for review`
      );
      return {
        ...prev,
        leaks: prev.leaks.map((l) => (l.id === id ? { ...l, status: nextStatus } : l)),
      };
    });
  };

  const handleAddLeak = (leak: Omit<RecurringLeak, 'id'>) => {
    setState((prev) => ({
      ...prev,
      leaks: [{ ...leak, id: `leak-${Date.now()}` }, ...prev.leaks],
    }));
    showToast(`Added ${leak.name}`);
  };

  const handleUpdateLeak = (updated: RecurringLeak) => {
    setState((prev) => ({
      ...prev,
      leaks: prev.leaks.map((l) => (l.id === updated.id ? updated : l)),
    }));
    showToast(`Updated ${updated.name}`);
  };

  const handleDeleteLeak = (id: string) => {
    setState((prev) => ({
      ...prev,
      leaks: prev.leaks.filter((l) => l.id !== id),
    }));
    showToast('Recurring payment removed');
  };

  const handleAddGoalContribution = (goalId: string, amount: number) => {
    setState((prev) => {
      const goal = prev.goals.find((g) => g.id === goalId);
      if (!goal) {
        // User had no goals yet; create a starter Emergency Fund with this contribution
        const created: SavingsGoal = {
          ...fallbackPrimaryGoal,
          id: `goal-${Date.now()}`,
          saved: amount,
        };
        const newTx: Transaction = {
          id: `tx-save-${Date.now()}`,
          title: `${created.title} Transfer`,
          category: 'Other',
          amount,
          type: 'saving',
          paymentMethod: 'UPI',
          dateLabel: 'Today',
          timeLabel: currentTimeLabel(),
          note: 'Manually tracked (no bank transfer)',
        };
        showToast(`Recorded ${formatINR(amount)} toward ${created.title}`);
        return {
          ...prev,
          monthlySavedThisMonth: prev.monthlySavedThisMonth + amount,
          goals: [created, ...prev.goals],
          transactions: [newTx, ...prev.transactions],
        };
      }
      const newTx: Transaction = {
        id: `tx-save-${Date.now()}`,
        title: `${goal.title} Transfer`,
        category: 'Other',
        amount,
        type: 'saving',
        paymentMethod: 'UPI',
        dateLabel: 'Today',
        timeLabel: currentTimeLabel(),
        note: `Manually tracked toward ${goal.tier} (no bank transfer)`,
      };
      showToast(`Recorded ${formatINR(amount)} toward ${goal.title}`);
      return {
        ...prev,
        monthlySavedThisMonth: prev.monthlySavedThisMonth + amount,
        goals: prev.goals.map((g) => (g.id === goalId ? { ...g, saved: g.saved + amount } : g)),
        transactions: [newTx, ...prev.transactions],
      };
    });
  };

  const handleCreateGoal = (newGoal: Omit<SavingsGoal, 'id'>) => {
    setState((prev) => ({
      ...prev,
      goals: [...prev.goals, { ...newGoal, id: `goal-${Date.now()}` }],
    }));
    showToast(`Created goal: ${newGoal.title}`);
  };

  const handleUpdateGoal = (updated: SavingsGoal) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === updated.id ? updated : g)),
    }));
    showToast(`Updated ${updated.title}`);
  };

  const handleDeleteGoal = (goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
    showToast('Goal removed');
  };

  const handleToggleLessonComplete = (lessonId: string) => {
    setState((prev) => {
      const exists = prev.completedLessonIds.includes(lessonId);
      return {
        ...prev,
        completedLessonIds: exists
          ? prev.completedLessonIds
          : [...prev.completedLessonIds, lessonId],
      };
    });
    showToast('Lesson marked complete');
  };

  const handleSaveQuizScore = (score: number) => {
    setState((prev) => ({
      ...prev,
      quizBestScore: Math.max(prev.quizBestScore, score),
    }));
  };

  const handleRecordPauseDecision = (record: PauseDecisionRecord, goalIdForSweep?: string) => {
    setState((prev) => {
      const nextHistory = [record, ...prev.pauseHistory];
      if (!goalIdForSweep || record.savedAmount <= 0) {
        showToast(`Logged "${record.item}" in your Pause history`);
        return { ...prev, pauseHistory: nextHistory };
      }
      const targetGoal = prev.goals.find((g) => g.id === goalIdForSweep) || prev.goals[0];
      if (!targetGoal) {
        showToast(`Logged "${record.item}" · ${formatINR(record.savedAmount)} avoided`);
        return {
          ...prev,
          monthlySavedThisMonth: prev.monthlySavedThisMonth + record.savedAmount,
          pauseHistory: nextHistory,
        };
      }
      const saveTx: Transaction = {
        id: `tx-ps-${Date.now()}`,
        title: `Skip & Sweep: ${record.item}`,
        category: 'Other',
        amount: record.savedAmount,
        type: 'saving',
        paymentMethod: 'UPI',
        dateLabel: 'Today',
        timeLabel: currentTimeLabel(),
        note: `Tracked toward ${targetGoal.title} (no bank transfer)`,
      };
      showToast(`Protected ${formatINR(record.savedAmount)} toward ${targetGoal.title}`);
      return {
        ...prev,
        monthlySavedThisMonth: prev.monthlySavedThisMonth + record.savedAmount,
        pauseHistory: nextHistory,
        goals: prev.goals.map((g) =>
          g.id === targetGoal.id ? { ...g, saved: g.saved + record.savedAmount } : g
        ),
        transactions: [saveTx, ...prev.transactions],
      };
    });
  };

  const handleToggleUseMemory = () => {
    setState((prev) => ({ ...prev, useMemory: !prev.useMemory }));
  };

  const handleAddOwnedItem = (name: string, countLabel: string) => {
    setState((prev) => ({
      ...prev,
      ownedItems: [{ id: `own-${Date.now()}`, name, countLabel }, ...prev.ownedItems],
    }));
  };

  const handleRemoveOwnedItem = (id: string) => {
    setState((prev) => ({
      ...prev,
      ownedItems: prev.ownedItems.filter((item) => item.id !== id),
    }));
  };

  const handleAddWaitlistReminder = (reminder: WaitlistReminder) => {
    setState((prev) => ({
      ...prev,
      waitlistReminders: [reminder, ...prev.waitlistReminders],
    }));
    showToast(`24-hour reminder set for ${reminder.item}`);
  };

  const handleRemoveWaitlistReminder = (id: string) => {
    setState((prev) => ({
      ...prev,
      waitlistReminders: prev.waitlistReminders.filter((r) => r.id !== id),
    }));
  };

  const handleResetDemoData = () => {
    setState(getDefaultDemoState());
    showToast('Demo data reset to sample values');
  };

  const handleRouteToPause = (promptText: string) => {
    setPendingPausePrompt(promptText);
    setActiveTab('pause');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- Render Onboarding Gate ---------- */
  if (session.mode === 'onboarding') {
    return (
      <OnboardingFlow
        initialData={isEditingProfile ? onboardingData : INITIAL_ONBOARDING_DATA}
        initialScreen={onboardingInitialScreen}
        isEditingExisting={isEditingProfile}
        onComplete={handleCompleteOnboarding}
        onExploreDemo={handleExploreDemo}
        onLoginExisting={handleLoginExisting}
        onCancelEdit={isEditingProfile ? handleCancelEdit : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#202B27] flex flex-col lg:flex-row">
      <DesktopSidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenQuickLog={() => setQuickLogOpen(true)}
        onOpenVoice={() => setVoiceOpen(true)}
        unusedLeaksCount={unusedLeaks.length}
      />

      {/* Mobile Compact Top Header — Logo unboxed per Focus Mode */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#F8FAF7]/95 backdrop-blur-md border-b border-[#E6ECE8] px-4 h-[56px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo size="sm" framed={false} />
          <span className="font-display text-[18px] font-bold tracking-tight text-[#123D32] whitespace-nowrap">
            PennyWise
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            aria-label={`Reminders (${reminderCount})`}
            className="relative h-9 w-9 rounded-xl bg-white border border-[#DCE3DE] flex items-center justify-center text-[#123D32] hover:bg-[#E8F5EE] transition-colors"
          >
            <Bell className="h-[17px] w-[17px]" />
            {reminderCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#F2B84B] text-[#4E3303] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {reminderCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Open profile and settings"
            className="h-9 w-9 rounded-full bg-[#123D32] text-white font-display text-[13px] font-bold flex items-center justify-center hover:bg-[#0C2B23] transition-colors"
          >
            {(profileWithLiveBalance.userName || 'P').slice(0, 1).toUpperCase()}
          </button>
        </div>
      </header>

      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 py-6 lg:py-8 pb-[104px] lg:pb-12">
        <div className="max-w-[1120px] mx-auto">
          {activeTab === 'today' && (
            <TodayScreen
              profile={profileWithLiveBalance}
              transactions={state.transactions}
              bills={state.bills}
              primaryGoal={primaryGoal}
              todaySpent={todaySpent}
              flexibleSpentThisMonth={extraExpensesAdded}
              remainingFlexibleBudget={remainingFlexibleBudget}
              safeToSpendToday={safeToSpendToday}
              unusedLeaks={unusedLeaks}
              onOpenQuickLog={() => setQuickLogOpen(true)}
              onOpenVoiceTracker={() => setVoiceOpen(true)}
              onOpenNotifications={() => setNotificationsOpen(true)}
              onOpenProfile={() => setProfileOpen(true)}
              onNavigate={handleSelectTab}
              onToggleBillPaid={handleToggleBillPaid}
              onAddGoalContribution={handleAddGoalContribution}
              onUpdateTransaction={handleUpdateTransaction}
              onDeleteTransaction={handleDeleteTransaction}
              isDemoMode={isDemoMode}
            />
          )}

          {activeTab === 'pause' && (
            <Suspense fallback={<TabLoadingFallback />}>
              <PauseScreen
                financeSnapshot={financeSnapshot}
                goals={state.goals}
                pendingPrompt={pendingPausePrompt}
                onClearPendingPrompt={() => setPendingPausePrompt(null)}
                pauseHistory={state.pauseHistory}
                ownedItems={state.ownedItems}
                useMemory={state.useMemory}
                waitlistReminders={state.waitlistReminders}
                onToggleUseMemory={handleToggleUseMemory}
                onAddOwnedItem={handleAddOwnedItem}
                onRemoveOwnedItem={handleRemoveOwnedItem}
                onRecordDecision={handleRecordPauseDecision}
                onAddWaitlistReminder={handleAddWaitlistReminder}
                onRemoveWaitlistReminder={handleRemoveWaitlistReminder}
              />
            </Suspense>
          )}

          {activeTab === 'leaks' && (
            <Suspense fallback={<TabLoadingFallback />}>
              <LeaksScreen
                leaks={state.leaks}
                onTogglePausedByUser={handleToggleLeakPaused}
                onAddLeak={handleAddLeak}
                onUpdateLeak={handleUpdateLeak}
                onDeleteLeak={handleDeleteLeak}
              />
            </Suspense>
          )}

          {activeTab === 'vault' && (
            <Suspense fallback={<TabLoadingFallback />}>
              <PennyVaultScreen
                goals={state.goals}
                monthlySavedThisMonth={state.monthlySavedThisMonth}
                monthlySavingsTarget={activeBaseProfile.monthlySavingsGoal}
                completedLessonIds={state.completedLessonIds}
                quizBestScore={state.quizBestScore}
                onAddGoalContribution={handleAddGoalContribution}
                onCreateGoal={handleCreateGoal}
                onUpdateGoal={handleUpdateGoal}
                onDeleteGoal={handleDeleteGoal}
                onToggleLessonComplete={handleToggleLessonComplete}
                onSaveQuizScore={handleSaveQuizScore}
              />
            </Suspense>
          )}
        </div>
      </main>

      <button
        type="button"
        onClick={() => setVoiceOpen(true)}
        aria-label="Speak to Track Expense"
        className="fixed right-4 bottom-[80px] lg:right-7 lg:bottom-7 z-40 h-14 w-14 rounded-full bg-[#123D32] text-white shadow-[0_8px_24px_rgba(18,61,50,0.28)] hover:bg-[#0C2B23] active:scale-[0.97] transition-all flex items-center justify-center"
      >
        <Mic className="h-6 w-6" />
      </button>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        unusedLeaksCount={unusedLeaks.length}
      />

      <QuickExpenseModal
        open={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
        onSave={handleLogTransaction}
        safeToSpendToday={safeToSpendToday}
        existingTransactions={state.transactions}
      />

      <VoiceAssistantModal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        financeSnapshot={financeSnapshot}
        existingTransactions={state.transactions}
        preferredLanguage={
          onboardingData.language === 'te' || onboardingData.language === 'tenglish'
            ? onboardingData.language
            : 'en'
        }
        onLogExpense={handleLogTransaction}
        onRouteToPause={handleRouteToPause}
        onOpenManualEntry={() => setQuickLogOpen(true)}
      />

      <NotificationsModal
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        bills={state.bills}
        unusedLeaks={unusedLeaks}
        onNavigateLeaks={() => handleSelectTab('leaks')}
        onOpenBills={() => setBillsModalFromBell(true)}
      />

      <AllBillsModal
        open={billsModalFromBell}
        onClose={() => setBillsModalFromBell(false)}
        bills={state.bills}
        onToggleBillPaid={handleToggleBillPaid}
      />

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profileWithLiveBalance}
        onResetDemoData={handleResetDemoData}
        onEditProfile={handleOpenEditProfile}
        onLogout={handleLogout}
        isDemoMode={isDemoMode}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-[84px] lg:bottom-7 z-50 animate-sheet-in flex items-center gap-2 rounded-xl bg-[#123D32] text-white px-4 py-3 text-[13.5px] font-medium shadow-[0_8px_24px_rgba(18,61,50,0.24)] max-w-[90vw]"
        >
          <CheckCircle2 className="h-4 w-4 text-[#6CE0AC] shrink-0" />
          <span className="truncate">{toast}</span>
        </div>
      )}
    </div>
  );
}
