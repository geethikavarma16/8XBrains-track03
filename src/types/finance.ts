export type NavTab = 'today' | 'pause' | 'leaks' | 'vault';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Groceries'
  | 'Transport'
  | 'Shopping'
  | 'Bills & Utilities'
  | 'Education'
  | 'Health'
  | 'Entertainment'
  | 'Travel'
  | 'Personal Care'
  | 'Other'
  | 'Food'
  | 'Bills';

export type IncomeSource =
  | 'Salary'
  | 'Internship stipend'
  | 'Freelance income'
  | 'Allowance'
  | 'Business income'
  | 'Other income';

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank';

export interface Transaction {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  type: 'expense' | 'income' | 'saving';
  paymentMethod: PaymentMethod;
  dateLabel: string;
  timeLabel: string;
  isoDate?: string;
  note?: string;
  source?: 'voice' | 'manual' | 'onboarding' | 'saving_goal';
  status?: 'confirmed';
  incomeSource?: IncomeSource;
  createdAtMs?: number;
}

export interface UpcomingBill {
  id: string;
  title: string;
  amount: number;
  dueLabel: string;
  kind: 'Bill' | 'EMI' | 'Rent' | 'Card';
  daysUntil: number;
  autopay: boolean;
  paid?: boolean;
}

export type LeakKind = 'Subscription' | 'UPI AutoPay' | 'Credit Card';
export type LeakStatus = 'unused' | 'review' | 'active' | 'paused_by_user';

export interface RecurringLeak {
  id: string;
  name: string;
  amount: number;
  cadence: 'Monthly' | 'Annual';
  kind: LeakKind;
  nextDebitLabel: string;
  lastUsedLabel: string;
  status: LeakStatus;
  upiHandleOrProvider: string;
  cancelSteps: string[];
  note: string;
}

export interface SavingsGoal {
  id: string;
  tier: 'Safety Cushion' | '3–5 Year Goals' | 'Long-Term Growth';
  title: string;
  subtitle: string;
  saved: number;
  target: number;
  monthlyContribution: number;
  horizonLabel: string;
  targetDate?: string;
  description: string;
}

export type PauseLanguage = 'en' | 'te' | 'tenglish';

export type PauseOutcome = 'skip_save' | 'cheaper_alt' | 'wait_24h' | 'good_to_buy';

export interface TrueCostInfo {
  productPrice: number;
  isCreditOrEmi: boolean;
  tenureMonths?: number;
  monthlyInstallment?: number;
  knownCharges?: number | null;
  totalRepayment?: number;
  chargesUnknown: boolean;
  remainingBudgetAfterEmi: number;
}

export interface PauseVerdict {
  outcome: PauseOutcome;
  title: string;
  item: string;
  amount: number;
  existingInventory: string;
  safeToSpendComparison: string;
  potentialSavings: number;
  recommendedAction: string;
  savingsGoalImpact: string;
  remainingBudgetAfterPurchase: number;
  summaryLocal: string;
  summaryEn: string;
  reasonPoints: string[];
  trueCost?: TrueCostInfo;
}

export interface PauseAttachment {
  name: string;
  dataUrl: string;
}

export interface PauseMessage {
  id: string;
  role: 'user' | 'assistant';
  text?: string;
  localText?: string;
  enText?: string;
  timestamp: string;
  quickReplies?: string[];
  verdict?: PauseVerdict | null;
  attachment?: PauseAttachment;
}

export interface PauseDecisionRecord {
  id: string;
  item: string;
  amount: number;
  outcome: PauseOutcome;
  savedAmount: number;
  goalName?: string;
  dateLabel: string;
}

export interface OwnedItem {
  id: string;
  name: string;
  countLabel: string;
}

export interface WaitlistReminder {
  id: string;
  item: string;
  amount: number;
  reason: string;
  remindAtMs: number;
}

export interface BudgetCategoryProgress {
  category: ExpenseCategory;
  spent: number;
  limit: number;
}

export interface FinanceProfile {
  userName: string;
  city: string;
  monthlyIncome: number;
  fixedExpenses: number;
  emiTotal?: number;
  monthlySavingsGoal: number;
  availableBankBalance: number;
  dailyBaseAllowance: number;
  daysLeftInMonth: number;
}

export interface FinanceSnapshot {
  safeToSpendToday: number;
  remainingFlexibleBudget: number;
  availableBankBalance: number;
  monthlyIncome: number;
  fixedExpenses: number;
  emergencySaved: number;
  emergencyTarget: number;
  monthlyRecurringTotal: number;
  unusedSubscriptionsCount: number;
}

export type VoiceState = 'ready' | 'recording' | 'processing' | 'responding' | 'playback' | 'error';

export interface VoiceParsedResult {
  intent: 'log_expense' | 'pause_purchase' | 'question';
  teText: string;
  enText: string;
  title: string;
  amount: number | null;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
}
