export type OnboardingScreen =
  | 'welcome'
  | 'auth'
  | 'language'
  | 'income'
  | 'expenses'
  | 'emis'
  | 'goals'
  | 'subscriptions'
  | 'preferences'
  | 'privacy'
  | 'summary'
  | 'complete';

export type AppLanguageCode = 'en' | 'te' | 'tenglish' | 'hi' | 'ta';

export type IncomeType = 'Salary' | 'Freelance' | 'Business' | 'Allowance' | 'Other';
export type FrequencyType = 'Monthly' | 'Bi-weekly' | 'Weekly' | 'Irregular';
export type SavingsStyle = 'gentle' | 'challenges' | 'minimal';

export interface OnboardingExpenseItem {
  id: string;
  name: string;
  amount: number;
  frequency: 'Monthly' | 'Quarterly' | 'Yearly';
  dueDate?: string;
}

export interface OnboardingEmiItem {
  id: string;
  name: string;
  monthlyInstallment: number;
  dueDate?: string;
  remainingBalance?: number | null;
  interestRate?: number | null;
}

export interface OnboardingGoalItem {
  id: string;
  name: string;
  targetAmount: number;
  currentSaved: number;
  targetDate?: string;
}

export interface OnboardingSubscriptionItem {
  id: string;
  name: string;
  amount: number;
  frequency: 'Monthly' | 'Annual';
  nextPaymentDate?: string;
}

export interface OnboardingData {
  fullName: string;
  identifier: string; // email or mobile
  language: AppLanguageCode;
  monthlyIncome: number | null;
  incomeSkipped: boolean;
  incomeType: IncomeType;
  incomeFrequency: FrequencyType;
  fixedExpenses: OnboardingExpenseItem[];
  emis: OnboardingEmiItem[];
  goals: OnboardingGoalItem[];
  subscriptions: OnboardingSubscriptionItem[];
  savingsStyle: SavingsStyle;
  monthlySavingsTarget: number;
  wantsBudget: number | null;
  weeklySummaryEnabled: boolean;
  billRemindersEnabled: boolean;
  coreConsentAccepted: boolean;
  optionalIntegrationsConsent: boolean;
}

export interface LocalAccountRecord {
  fullName: string;
  identifier: string;
  password: string;
}

export const INITIAL_ONBOARDING_DATA: OnboardingData = {
  fullName: '',
  identifier: '',
  language: 'tenglish',
  monthlyIncome: null,
  incomeSkipped: false,
  incomeType: 'Salary',
  incomeFrequency: 'Monthly',
  fixedExpenses: [],
  emis: [],
  goals: [],
  subscriptions: [],
  savingsStyle: 'gentle',
  monthlySavingsTarget: 5000,
  wantsBudget: null,
  weeklySummaryEnabled: true,
  billRemindersEnabled: true,
  coreConsentAccepted: false,
  optionalIntegrationsConsent: false,
};

export const LANGUAGE_OPTIONS: {
  code: AppLanguageCode;
  label: string;
  nativeLabel: string;
  example: string;
  note?: string;
}[] = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English',
    example: '“Let’s pause and check your budget.”',
  },
  {
    code: 'te',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    example: '“కొంచెం ఆగి మీ బడ్జెట్‌ను చూద్దాం.”',
  },
  {
    code: 'tenglish',
    label: 'Telugu + English (Tenglish)',
    nativeLabel: 'తెలుగు + English',
    example: '“Konchem wait chesi nee budget chuddam.”',
  },
  {
    code: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    example: '“चलिए थोड़ा रुककर बजट देखते हैं।”',
    note: 'Planned voice support',
  },
  {
    code: 'ta',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    example: '“கொஞ்சம் நிறுத்தி உங்கள் பட்ஜெட்டை பார்ப்போம்.”',
    note: 'Planned voice support',
  },
];

export function computeExpenseMonthlyTotal(items: OnboardingExpenseItem[]): number {
  return items.reduce((sum, item) => {
    if (item.frequency === 'Quarterly') return sum + Math.round(item.amount / 3);
    if (item.frequency === 'Yearly') return sum + Math.round(item.amount / 12);
    return sum + item.amount;
  }, 0);
}

export function computeEmiMonthlyTotal(items: OnboardingEmiItem[]): number {
  return items.reduce((sum, item) => sum + item.monthlyInstallment, 0);
}

export function computeTotalOutstandingDebt(items: OnboardingEmiItem[]): number {
  return items.reduce((sum, item) => sum + (item.remainingBalance || 0), 0);
}

export function computeSubscriptionMonthlyTotal(items: OnboardingSubscriptionItem[]): number {
  return items.reduce((sum, item) => {
    if (item.frequency === 'Annual') return sum + Math.round(item.amount / 12);
    return sum + item.amount;
  }, 0);
}
