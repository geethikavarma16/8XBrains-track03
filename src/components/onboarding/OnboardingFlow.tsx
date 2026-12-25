import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
  Target,
  Globe,
} from 'lucide-react';
import {
  INITIAL_ONBOARDING_DATA,
  LANGUAGE_OPTIONS,
  LocalAccountRecord,
  OnboardingData,
  OnboardingScreen,
} from '../../types/onboarding';
import { formatINR } from '../../utils/format';
import { BrandLogo } from '../ui/BrandLogo';
import {
  EmisStep,
  ExpensesStep,
  GoalsSetupStep,
  IncomeStep,
  LanguageStep,
  PreferencesStep,
  PrivacyStep,
  SubscriptionsStep,
  SummaryStep,
} from './OnboardingSteps';

const ACCOUNTS_STORAGE_KEY = 'pennywise_accounts_v1';
const DRAFT_STORAGE_KEY = 'pennywise_onboarding_draft_v1';

const STEP_ORDER: OnboardingScreen[] = [
  'language',
  'income',
  'expenses',
  'emis',
  'goals',
  'subscriptions',
  'preferences',
  'privacy',
  'summary',
];

const OPTIONAL_STEPS = new Set<OnboardingScreen>([
  'income',
  'expenses',
  'emis',
  'goals',
  'subscriptions',
]);

function loadAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: LocalAccountRecord[]): void {
  try {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota errors
  }
}

function isValidIdentifier(value: string): boolean {
  const trimmed = value.trim();
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
  const digitsOnly = trimmed.replace(/\D/g, '');
  const isMobile = digitsOnly.length >= 10 && digitsOnly.length <= 13 && /^[\d+\-\s()]+$/.test(trimmed);
  return isEmail || isMobile;
}

function computeCompletionPercent(data: OnboardingData): number {
  const checks = [
    Boolean(data.fullName.trim()),
    Boolean(data.language),
    Boolean(data.monthlyIncome && data.monthlyIncome > 0),
    data.fixedExpenses.length > 0,
    data.goals.length > 0,
    data.monthlySavingsTarget > 0,
    data.coreConsentAccepted,
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

const WelcomeIllustration: React.FC = () => (
  <svg
    viewBox="0 0 280 180"
    className="w-full max-w-[260px] h-auto mx-auto"
    role="img"
    aria-label="Illustration of growing savings and balanced monthly spending"
  >
    <rect x="20" y="18" width="240" height="144" rx="28" fill="#E8F5EE" />
    {/* Soft background arcs */}
    <circle cx="212" cy="54" r="24" fill="#D2ECDD" />
    <circle cx="62" cy="126" r="18" fill="#D2ECDD" />

    {/* Stylized piggy / savings jar card */}
    <rect x="74" y="56" width="132" height="82" rx="18" fill="#FFFFFF" stroke="#CFE6D8" strokeWidth="2" />
    <rect x="92" y="74" width="52" height="8" rx="4" fill="#DCEAE1" />
    <rect x="92" y="90" width="96" height="10" rx="5" fill="#E8F5EE" />
    <rect x="92" y="90" width="64" height="10" rx="5" fill="#16A36A" />

    {/* Small rising bar indicator */}
    <rect x="92" y="112" width="14" height="14" rx="4" fill="#CFE6D8" />
    <rect x="112" y="106" width="14" height="20" rx="4" fill="#9ADBBF" />
    <rect x="132" y="100" width="14" height="26" rx="4" fill="#16A36A" />

    {/* Amber coin */}
    <circle cx="196" cy="58" r="20" fill="#F2B84B" />
    <circle cx="196" cy="58" r="15" fill="none" stroke="#FFF4DC" strokeWidth="1.5" />
    <text
      x="196"
      y="64"
      textAnchor="middle"
      fontSize="16"
      fontWeight="700"
      fill="#4E3303"
      fontFamily="Plus Jakarta Sans, sans-serif"
    >
      ₹
    </text>

    {/* Forest leaf sprouting from savings card */}
    <path
      d="M174 126 C174 106, 194 98, 198 118 C184 124, 178 126, 174 126 Z"
      fill="#123D32"
    />
    <path
      d="M174 126 C166 112, 154 110, 154 122 C164 126, 170 126, 174 126 Z"
      fill="#16A36A"
    />

    {/* Floating shield check badge */}
    <circle cx="74" cy="58" r="16" fill="#123D32" />
    <path
      d="M68 58.5 L72.2 62.5 L80.5 54"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface OnboardingFlowProps {
  initialData: OnboardingData;
  initialScreen?: OnboardingScreen;
  isEditingExisting?: boolean;
  onComplete: (data: OnboardingData) => void;
  onExploreDemo: () => void;
  onLoginExisting?: (identifier: string, fullName: string) => boolean;
  onCancelEdit?: () => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  initialData,
  initialScreen = 'welcome',
  isEditingExisting = false,
  onComplete,
  onExploreDemo,
  onLoginExisting,
  onCancelEdit,
}) => {
  const [screen, setScreen] = useState<OnboardingScreen>(initialScreen);
  const [authTab, setAuthTab] = useState<'register' | 'login'>('register');
  const [data, setData] = useState<OnboardingData>(() => {
    if (isEditingExisting) return initialData;
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        return { ...INITIAL_ONBOARDING_DATA, ...JSON.parse(raw) };
      }
    } catch {
      // Ignore invalid draft
    }
    return initialData;
  });

  // Auth form fields
  const [fullNameInput, setFullNameInput] = useState(data.fullName);
  const [identifierInput, setIdentifierInput] = useState(data.identifier);
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [stepError, setStepError] = useState('');
  const [returnToSummary, setReturnToSummary] = useState(false);

  useEffect(() => {
    if (isEditingExisting) return;
    try {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore storage quota errors
    }
  }, [data, isEditingExisting]);

  const stepIndex = STEP_ORDER.indexOf(screen);
  const isGuidedStep = stepIndex !== -1;
  const isOptionalStep = OPTIONAL_STEPS.has(screen);
  const progressPct = isGuidedStep ? Math.round(((stepIndex + 1) / STEP_ORDER.length) * 100) : 0;

  const selectedLanguageLabel = useMemo(() => {
    return LANGUAGE_OPTIONS.find((l) => l.code === data.language)?.label || 'English';
  }, [data.language]);

  const completionPct = useMemo(() => computeCompletionPercent(data), [data]);

  const updateData = (patch: Partial<OnboardingData>) => {
    setData((prev) => ({ ...prev, ...patch }));
    if (stepError) setStepError('');
  };

  const clearDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const goBack = () => {
    setStepError('');
    setAuthError('');
    if (screen === 'auth') {
      setScreen('welcome');
      return;
    }
    if (returnToSummary && screen !== 'summary') {
      setReturnToSummary(false);
      setScreen('summary');
      return;
    }
    if (stepIndex === 0) {
      if (isEditingExisting && onCancelEdit) {
        onCancelEdit();
      } else {
        setScreen('auth');
      }
      return;
    }
    if (stepIndex > 0) {
      setScreen(STEP_ORDER[stepIndex - 1]);
    }
  };

  const goNext = (skipCurrent = false) => {
    setStepError('');

    if (screen === 'income' && !skipCurrent) {
      if (!data.monthlyIncome || data.monthlyIncome <= 0 || !Number.isFinite(data.monthlyIncome)) {
        setStepError('Enter a monthly income greater than ₹0, or tap Skip for now.');
        return;
      }
      updateData({ incomeSkipped: false });
    }

    if (screen === 'income' && skipCurrent) {
      updateData({ monthlyIncome: null, incomeSkipped: true });
    }

    if (screen === 'privacy' && !data.coreConsentAccepted) {
      setStepError('Please confirm the required local data storage notice to continue.');
      return;
    }

    if (returnToSummary && screen !== 'summary') {
      setReturnToSummary(false);
      setScreen('summary');
      return;
    }

    if (screen === 'summary') {
      if (isEditingExisting) {
        clearDraft();
        onComplete(data);
      } else {
        setScreen('complete');
      }
      return;
    }

    if (stepIndex >= 0 && stepIndex < STEP_ORDER.length - 1) {
      setScreen(STEP_ORDER[stepIndex + 1]);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleEditFromSummary = (target: OnboardingScreen) => {
    setStepError('');
    setReturnToSummary(true);
    setScreen(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const normalizedId = identifierInput.trim().toLowerCase();
    const trimmedName = fullNameInput.trim();

    if (!isValidIdentifier(normalizedId)) {
      setAuthError('Enter a valid email address or 10-digit mobile number.');
      return;
    }

    if (passwordInput.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    const accounts = loadAccounts();

    if (authTab === 'register') {
      if (trimmedName.length < 2) {
        setAuthError('Please enter your full name.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError('Passwords do not match. Please re-enter.');
        return;
      }
      const existing = accounts.find((a) => a.identifier.toLowerCase() === normalizedId);
      if (existing) {
        setAuthError('An account with this email or mobile already exists on this device. Try logging in.');
        return;
      }

      saveAccounts([
        ...accounts,
        { fullName: trimmedName, identifier: normalizedId, password: passwordInput },
      ]);
      updateData({ fullName: trimmedName, identifier: normalizedId });
      setScreen('language');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Login tab
    const account = accounts.find((a) => a.identifier.toLowerCase() === normalizedId);
    if (!account) {
      setAuthError('No local account found for this email or mobile. Create an account to get started.');
      return;
    }
    if (account.password !== passwordInput) {
      setAuthError('Incorrect password. Please try again.');
      return;
    }

    if (onLoginExisting && onLoginExisting(account.identifier, account.fullName)) {
      return;
    }

    updateData({ fullName: account.fullName, identifier: account.identifier });
    setScreen('language');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- Screen 1: Welcome ---------- */
  if (screen === 'welcome') {
    return (
      <div className="min-h-screen bg-[#F8FAF7] text-[#202B27] flex flex-col justify-between px-5 py-8 sm:py-12">
        <div className="w-full max-w-[440px] mx-auto flex-1 flex flex-col justify-center">
          <div className="flex items-center justify-center gap-2.5">
            <BrandLogo size="lg" framed={false} />
            <span className="font-display text-[24px] font-bold tracking-tight text-[#123D32]">
              PennyWise
            </span>
          </div>

          <div className="mt-7">
            <WelcomeIllustration />
          </div>

          <div className="mt-7 text-center">
            <h1 className="font-display text-[28px] sm:text-[32px] font-bold tracking-tight text-[#123D32] leading-tight">
              Welcome to PennyWise!
            </h1>
            <p className="mt-2 text-[15px] text-[#52605A] leading-relaxed">
              Your personal AI money-saving companion.
            </p>
            <p className="mt-2 text-[13px] text-[#7B8781] leading-relaxed max-w-[340px] mx-auto">
              Let&apos;s understand your money better. Just a few details will help create a
              smarter spending plan.
            </p>
          </div>

          <div className="mt-8 space-y-3">
            <button
              type="button"
              onClick={() => {
                setAuthTab('register');
                setAuthError('');
                setScreen('auth');
              }}
              className="w-full min-h-[50px] rounded-2xl bg-[#123D32] text-white font-display text-[15px] font-semibold hover:bg-[#0C2B23] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setAuthError('');
                setScreen('auth');
              }}
              className="w-full min-h-[48px] rounded-2xl bg-white border border-[#DCE3DE] text-[#123D32] text-[14.5px] font-semibold hover:bg-[#E8F5EE] transition-colors"
            >
              I already have an account — Login
            </button>
          </div>
        </div>

        <div className="w-full max-w-[440px] mx-auto pt-6 text-center">
          <button
            type="button"
            onClick={onExploreDemo}
            className="text-[13.5px] font-medium text-[#52605A] hover:text-[#123D32] underline underline-offset-4 decoration-[#C5CFC8] transition-colors"
          >
            Explore with demo data
          </button>
        </div>
      </div>
    );
  }

  /* ---------- Screen 2: Account Setup / Login ---------- */
  if (screen === 'auth') {
    return (
      <div className="min-h-screen bg-[#F8FAF7] text-[#202B27] flex flex-col">
        <header className="sticky top-0 z-20 bg-[#F8FAF7]/95 backdrop-blur-md border-b border-[#E6ECE8] px-4 h-[56px] flex items-center justify-between">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back to welcome"
            className="h-9 px-2 -ml-2 rounded-xl inline-flex items-center gap-1 text-[13.5px] font-medium text-[#123D32] hover:bg-[#E8F5EE]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div className="flex items-center gap-2">
            <BrandLogo size="sm" framed={false} />
            <span className="font-display text-[16px] font-bold text-[#123D32]">PennyWise</span>
          </div>
          <div className="w-[56px]" aria-hidden="true" />
        </header>

        <main className="flex-1 px-5 py-7 sm:py-10">
          <div className="w-full max-w-[440px] mx-auto space-y-6">
            <div>
              <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
                {authTab === 'register' ? 'Create your profile' : 'Welcome back'}
              </h1>
              <p className="mt-1 text-[14px] text-[#52605A]">
                {authTab === 'register'
                  ? 'Start your local financial profile in under a minute.'
                  : 'Log in to continue with your saved profile on this device.'}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDF1EE]">
              {(['register', 'login'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setAuthTab(tab);
                    setAuthError('');
                  }}
                  className={`flex-1 min-h-[38px] rounded-lg text-[13.5px] font-semibold transition-colors ${
                    authTab === tab
                      ? 'bg-white text-[#123D32] shadow-xs'
                      : 'text-[#52605A] hover:text-[#202B27]'
                  }`}
                >
                  {tab === 'register' ? 'Create Account' : 'Login'}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleAuthSubmit}
              className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4"
            >
              {authTab === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-[13px] font-semibold text-[#202B27]">
                    Full name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={fullNameInput}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    placeholder="e.g., Ananya Rao"
                    className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-3.5 text-[14.5px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-id" className="block text-[13px] font-semibold text-[#202B27]">
                  Email address or mobile number
                </label>
                <input
                  id="auth-id"
                  type="text"
                  autoComplete="username"
                  value={identifierInput}
                  onChange={(e) => setIdentifierInput(e.target.value)}
                  placeholder="e.g., name@email.com or 9876543210"
                  className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-3.5 text-[14.5px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-pass" className="block text-[13px] font-semibold text-[#202B27]">
                  Password
                </label>
                <div className="mt-1.5 relative">
                  <input
                    id="auth-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authTab === 'register' ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] pl-3.5 pr-11 text-[14.5px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[#52605A] hover:bg-[#EDF1EE]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {authTab === 'register' && (
                <div>
                  <label htmlFor="auth-confirm" className="block text-[13px] font-semibold text-[#202B27]">
                    Confirm password
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Re-enter your password"
                    className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-3.5 text-[14.5px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
                  />
                </div>
              )}

              {authError && (
                <p role="alert" className="text-[13px] font-medium text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#123D32] text-white font-display text-[15px] font-semibold hover:bg-[#0C2B23] transition-colors"
              >
                {authTab === 'register' ? 'Continue to Setup' : 'Log In'}
              </button>
            </form>

            <div className="flex items-start gap-2.5 text-[12.5px] text-[#52605A] leading-relaxed px-1">
              <Lock className="h-4 w-4 text-[#16A36A] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Local-device preview: your account and entries are saved only in this browser. No
                cloud encryption, OTP service, or bank account is connected.
              </p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  /* ---------- Screen 12: Onboarding Complete ---------- */
  if (screen === 'complete') {
    const firstGoal = data.goals[0];
    return (
      <div className="min-h-screen bg-[#F8FAF7] text-[#202B27] flex flex-col justify-center px-5 py-10">
        <div className="w-full max-w-[440px] mx-auto space-y-6">
          <div className="text-center">
            <div className="h-16 w-16 rounded-2xl bg-[#E8F5EE] text-[#16A36A] mx-auto flex items-center justify-center">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-5 font-display text-[28px] font-bold tracking-tight text-[#123D32] leading-tight">
              Your PennyWise journey starts here!
            </h1>
            <p className="mt-2 text-[14.5px] text-[#52605A] leading-relaxed">
              Your financial profile is ready. Let&apos;s make every rupee count.
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8E3] p-5 space-y-4">
            <div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-[#52605A]">Profile completion</span>
                <span className="font-display font-bold tabular-nums text-[#16A36A]">
                  {completionPct}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-[#EAF0EC] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#16A36A] transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#ECF0ED] space-y-3 text-[13.5px]">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[#52605A]">
                  <Globe className="h-4 w-4 text-[#123D32]" />
                  Language
                </span>
                <span className="font-semibold text-[#202B27]">{selectedLanguageLabel}</span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[#52605A]">
                  <ShieldCheck className="h-4 w-4 text-[#16A36A]" />
                  Monthly savings target
                </span>
                <span className="font-semibold tabular-nums text-[#123D32]">
                  {formatINR(data.monthlySavingsTarget)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[#52605A]">
                  <Target className="h-4 w-4 text-[#16A36A]" />
                  First goal
                </span>
                <span className="font-semibold text-[#202B27] text-right truncate max-w-[200px]">
                  {firstGoal
                    ? `${firstGoal.name} · ${formatINR(firstGoal.targetAmount)}`
                    : 'Not added yet'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              clearDraft();
              onComplete(data);
            }}
            className="w-full min-h-[50px] rounded-2xl bg-[#123D32] text-white font-display text-[15px] font-semibold hover:bg-[#0C2B23] transition-colors inline-flex items-center justify-center gap-2"
          >
            Continue to Dashboard
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  /* ---------- Guided Setup Steps (1–9) ---------- */
  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#202B27] flex flex-col">
      {/* Top Progress Header */}
      <header className="sticky top-0 z-20 bg-[#F8FAF7]/95 backdrop-blur-md border-b border-[#E6ECE8]">
        <div className="max-w-[520px] mx-auto px-4 h-[56px] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="h-9 px-2 -ml-2 rounded-xl inline-flex items-center gap-1 text-[13.5px] font-medium text-[#123D32] hover:bg-[#E8F5EE]"
          >
            <ArrowLeft className="h-4 w-4" />
            {returnToSummary ? 'Summary' : isEditingExisting && stepIndex === 0 ? 'Cancel' : 'Back'}
          </button>

          <span className="text-[12.5px] font-semibold text-[#52605A] tabular-nums">
            Step {stepIndex + 1} of {STEP_ORDER.length}
          </span>

          {isOptionalStep ? (
            <button
              type="button"
              onClick={() => goNext(true)}
              className="h-9 px-2 -mr-2 rounded-xl text-[13px] font-semibold text-[#52605A] hover:text-[#123D32] hover:bg-[#E8F5EE]"
            >
              Skip
            </button>
          ) : isEditingExisting && onCancelEdit ? (
            <button
              type="button"
              onClick={onCancelEdit}
              className="h-9 px-2 -mr-2 rounded-xl text-[13px] font-medium text-[#52605A] hover:text-[#123D32]"
            >
              Close
            </button>
          ) : (
            <div className="w-[48px]" aria-hidden="true" />
          )}
        </div>

        <div className="h-1 w-full bg-[#E6ECE8]">
          <div
            className="h-full bg-[#16A36A] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Main Step Content */}
      <main className="flex-1 px-5 py-7 pb-[112px]">
        <div className="max-w-[480px] mx-auto">
          {screen === 'language' && (
            <LanguageStep
              value={data.language}
              onChange={(code) => updateData({ language: code })}
            />
          )}
          {screen === 'income' && (
            <IncomeStep data={data} error={stepError} onUpdate={updateData} />
          )}
          {screen === 'expenses' && (
            <ExpensesStep
              items={data.fixedExpenses}
              onAdd={(item) =>
                setData((prev) => ({ ...prev, fixedExpenses: [...prev.fixedExpenses, item] }))
              }
              onRemove={(id) =>
                setData((prev) => ({
                  ...prev,
                  fixedExpenses: prev.fixedExpenses.filter((item) => item.id !== id),
                }))
              }
            />
          )}
          {screen === 'emis' && (
            <EmisStep
              items={data.emis}
              onAdd={(item) => setData((prev) => ({ ...prev, emis: [...prev.emis, item] }))}
              onRemove={(id) =>
                setData((prev) => ({
                  ...prev,
                  emis: prev.emis.filter((item) => item.id !== id),
                }))
              }
            />
          )}
          {screen === 'goals' && (
            <GoalsSetupStep
              items={data.goals}
              onAdd={(item) => setData((prev) => ({ ...prev, goals: [...prev.goals, item] }))}
              onRemove={(id) =>
                setData((prev) => ({
                  ...prev,
                  goals: prev.goals.filter((item) => item.id !== id),
                }))
              }
            />
          )}
          {screen === 'subscriptions' && (
            <SubscriptionsStep
              items={data.subscriptions}
              onAdd={(item) =>
                setData((prev) => ({ ...prev, subscriptions: [...prev.subscriptions, item] }))
              }
              onRemove={(id) =>
                setData((prev) => ({
                  ...prev,
                  subscriptions: prev.subscriptions.filter((item) => item.id !== id),
                }))
              }
            />
          )}
          {screen === 'preferences' && (
            <PreferencesStep data={data} onUpdate={updateData} />
          )}
          {screen === 'privacy' && (
            <PrivacyStep data={data} error={stepError} onUpdate={updateData} />
          )}
          {screen === 'summary' && (
            <SummaryStep data={data} onEditStep={handleEditFromSummary} />
          )}
        </div>
      </main>

      {/* Sticky Bottom Action Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-[#E6ECE8] pb-safe">
        <div className="max-w-[480px] mx-auto px-5 py-3.5 flex items-center gap-3">
          {isOptionalStep && (
            <button
              type="button"
              onClick={() => goNext(true)}
              className="min-h-[48px] px-4 rounded-xl border border-[#DCE3DE] bg-white text-[14px] font-medium text-[#52605A] hover:text-[#123D32] hover:bg-[#F3F6F4] whitespace-nowrap"
            >
              Skip for now
            </button>
          )}
          <button
            type="button"
            onClick={() => goNext(false)}
            className="flex-1 min-h-[48px] rounded-xl bg-[#123D32] text-white font-display text-[15px] font-semibold hover:bg-[#0C2B23] transition-colors inline-flex items-center justify-center gap-2"
          >
            {returnToSummary
              ? 'Save & Return'
              : screen === 'summary'
                ? isEditingExisting
                  ? 'Save Changes'
                  : 'Finish Setup'
                : 'Continue'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
