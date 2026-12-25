import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  HelpCircle,
  Mic,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  FinanceProfile,
  NavTab,
  RecurringLeak,
  SavingsGoal,
  Transaction,
  UpcomingBill,
} from '../types/finance';
import { formatINR, formatINRSigned, getGreeting, clampPercent } from '../utils/format';
import {
  CategoryIcon,
  ProgressBar,
  SectionHeader,
  SurfaceCard,
} from './ui/Primitives';
import {
  AllBillsModal,
  GoalDetailModal,
  SafeToSpendModal,
} from './TodayModals';
import { TransactionHistoryModal } from './TransactionHistoryModal';
import { computeCategoryBreakdown, normalizeCategory } from '../utils/expenseEngine';
import { computeFinancialHealth, computeSpendingInsights } from '../utils/financialIntelligence';

interface TodayScreenProps {
  profile: FinanceProfile;
  transactions: Transaction[];
  bills: UpcomingBill[];
  primaryGoal: SavingsGoal;
  todaySpent: number;
  flexibleSpentThisMonth: number;
  remainingFlexibleBudget: number;
  safeToSpendToday: number;
  unusedLeaks: RecurringLeak[];
  onOpenQuickLog: () => void;
  onOpenVoiceTracker: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onNavigate: (tab: NavTab) => void;
  onToggleBillPaid: (id: string) => void;
  onAddGoalContribution: (goalId: string, amount: number) => void;
  onUpdateTransaction?: (tx: Transaction) => void;
  onDeleteTransaction?: (id: string) => void;
  isDemoMode?: boolean;
}

function formatCurrentDate(): string {
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
}

export const TodayScreen: React.FC<TodayScreenProps> = ({
  profile,
  transactions,
  bills,
  primaryGoal,
  todaySpent,
  flexibleSpentThisMonth,
  remainingFlexibleBudget,
  safeToSpendToday,
  unusedLeaks,
  onOpenQuickLog,
  onOpenVoiceTracker,
  onOpenNotifications,
  onOpenProfile,
  onNavigate,
  onToggleBillPaid,
  onAddGoalContribution,
  onUpdateTransaction,
  onDeleteTransaction,
  isDemoMode = true,
}) => {
  const [showCalcModal, setShowCalcModal] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [showBillsModal, setShowBillsModal] = useState(false);
  const [showAllTxModal, setShowAllTxModal] = useState(false);

  const safeRemainingPct = clampPercent(safeToSpendToday, profile.dailyBaseAllowance);
  const flexibleBudgetTotal = Math.max(
    1,
    profile.monthlyIncome - profile.fixedExpenses - profile.monthlySavingsGoal
  );
  const goalPct = clampPercent(primaryGoal.saved, primaryGoal.target);
  const goalRemaining = Math.max(0, primaryGoal.target - primaryGoal.saved);

  // Financial confidence indicator based on remaining daily budget ratio
  const confidence =
    safeToSpendToday < 0
      ? { label: 'Over today’s guide', color: 'text-[#F6CB72]', dot: '#F2B84B' }
      : safeRemainingPct >= 50
        ? { label: 'On track', color: 'text-[#96EBC5]', dot: '#58D69E' }
        : { label: 'Take it slow', color: 'text-[#F6CB72]', dot: '#F2B84B' };

  // SVG Ring for Safe-to-Spend focal card
  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc * (1 - safeRemainingPct / 100);

  // Show top 3 sample bills on dashboard ("Electricity Bill", "Internet Bill", "Mobile Recharge")
  const previewBills = bills.slice(0, 3);
  // Show latest confirmed expense and income entries distinctly
  const recentEntries = transactions
    .filter((t) => t.type === 'expense' || t.type === 'income')
    .slice(0, 5);
  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(transactions),
    [transactions]
  );
  const totalMonthlyTrackedExpenses = useMemo(
    () => categoryBreakdown.reduce((sum, c) => sum + c.amount, 0),
    [categoryBreakdown]
  );
  const reminderCount =
    bills.filter((b) => !b.paid && b.daysUntil <= 4).length + unusedLeaks.length;
  const spendingInsights = useMemo(
    () => computeSpendingInsights(transactions),
    [transactions]
  );
  const healthSummary = useMemo(
    () => computeFinancialHealth(profile, flexibleSpentThisMonth, primaryGoal, bills),
    [profile, flexibleSpentThisMonth, primaryGoal, bills]
  );

  return (
    <div className="space-y-6">
      {/* Greeting row with Desktop Notifications + Profile Avatar */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight text-[#123D32] leading-tight">
            {getGreeting()}!
          </h1>
          <p className="mt-0.5 text-[13px] text-[#52605A] truncate">
            {formatCurrentDate()}
            <span aria-hidden="true"> · </span>
            {isDemoMode ? 'Demo data' : 'Personal profile'}
          </p>
        </div>

        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label={`Reminders (${reminderCount})`}
            className="relative h-10 w-10 rounded-xl border border-[#DCE3DE] bg-white flex items-center justify-center text-[#123D32] hover:bg-[#E8F5EE] transition-colors"
          >
            <Bell className="h-[18px] w-[18px]" />
            {reminderCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#F2B84B] text-[#4E3303] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {reminderCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile and demo settings"
            className="h-10 w-10 rounded-full bg-[#123D32] text-white font-display text-[14px] font-bold flex items-center justify-center hover:bg-[#0C2B23] transition-colors"
          >
            {profile.userName.slice(0, 1).toUpperCase()}
          </button>
        </div>
      </div>

      {/* HERO: Safe to Spend Today + Speak to Track Expense */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section
          aria-label="Safe to Spend Today"
          className="lg:col-span-8 bg-[#123D32] text-white rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5 shadow-[0_12px_32px_rgba(18,61,50,0.14)]"
        >
          <div className="flex items-start justify-between gap-6">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                <span className="font-medium text-[#D2EDE1]">Safe to Spend Today</span>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span className={`font-medium ${confidence.color}`}>
                  {confidence.label}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline gap-3 flex-wrap">
                <span className="font-display text-[48px] sm:text-[56px] font-bold tracking-tight tabular-nums leading-none text-white">
                  {formatINR(Math.max(0, safeToSpendToday))}
                </span>
                {safeToSpendToday < 0 && (
                  <span className="text-[14px] font-medium text-[#F6CB72] tabular-nums">
                    ({formatINR(Math.abs(safeToSpendToday))} over guide)
                  </span>
                )}
              </div>

              <p className="mt-3 text-[14.5px] text-[#DCEEE5] leading-relaxed max-w-md">
                You can spend this amount while staying within your current budget.
              </p>
            </div>

            {/* Subtle daily pacing ring */}
            <div className="hidden sm:flex relative h-[112px] w-[112px] shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="8"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke={confidence.dot}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-[19px] font-bold tabular-nums text-white leading-none">
                  {safeRemainingPct}%
                </span>
                <span className="mt-1 text-[11px] text-[#B8DFCE]">left today</span>
              </div>
            </div>
          </div>

          {/* Mobile-visible subtle progress bar + How is this calculated? */}
          <div className="space-y-4">
            <ProgressBar
              value={Math.max(0, safeToSpendToday)}
              max={profile.dailyBaseAllowance}
              tone="onDark"
              heightClass="h-2"
              label="Safe to Spend remaining today"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[13px]">
              <button
                type="button"
                onClick={() => setShowCalcModal(true)}
                className="inline-flex items-center gap-1.5 font-medium text-[#D2EDE1] hover:text-white underline underline-offset-4 decoration-white/35 transition-colors"
              >
                <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                How is this calculated?
              </button>
              <span className="text-[#B8DFCE] tabular-nums">
                Budget estimate · Spent today: {formatINR(todaySpent)}
              </span>
            </div>
          </div>
        </section>

        {/* Speak to Track Expense + Quick Manual Log Card */}
        <SurfaceCard className="lg:col-span-4 p-6 flex flex-col justify-between gap-5">
          <div>
            <p className="text-[12px] font-semibold text-[#16A36A]">Quick tracking</p>
            <h2 className="mt-1 font-display text-[19px] font-bold text-[#123D32] tracking-tight">
              Track in seconds
            </h2>
            <p className="mt-1.5 text-[13.5px] text-[#52605A] leading-relaxed">
              Say something like <span className="font-medium text-[#202B27]">“I spent 150 rupees on lunch.”</span> Review and edit before saving.
            </p>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onOpenVoiceTracker}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#16A36A] px-4 py-3 text-[14px] font-semibold text-white hover:bg-[#117D51] transition-colors whitespace-nowrap"
            >
              <Mic className="h-[18px] w-[18px] shrink-0" />
              Speak to Track Expense
            </button>
            <button
              type="button"
              onClick={onOpenQuickLog}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE3DE] bg-white px-4 py-2.5 text-[14px] font-medium text-[#123D32] hover:bg-[#F3F6F4] transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4 shrink-0" />
              Log manually
            </button>
          </div>
        </SurfaceCard>
      </div>

      {/* Monthly Money Overview */}
      <SurfaceCard className="p-6">
        <SectionHeader
          title="Monthly Money Overview"
          meta={
            isDemoMode
              ? 'Sample monthly plan · clear breakdown of where your money goes'
              : 'Based on the profile details you entered'
          }
          action={
            <span className="text-[13px] font-semibold tabular-nums text-[#16A36A]">
              {profile.monthlyIncome > 0
                ? `${clampPercent(remainingFlexibleBudget, flexibleBudgetTotal)}% flexible left`
                : 'Add income in profile'}
            </span>
          }
        />

        <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <p className="text-[12px] font-medium text-[#52605A]">Monthly Income</p>
            <p className="mt-1 font-display text-[22px] sm:text-[24px] font-bold tracking-tight tabular-nums text-[#202B27]">
              {formatINR(profile.monthlyIncome)}
            </p>
          </div>
          <div className="lg:border-l lg:border-[#ECF0ED] lg:pl-5">
            <p className="text-[12px] font-medium text-[#52605A]">Fixed Expenses</p>
            <p className="mt-1 font-display text-[22px] sm:text-[24px] font-bold tracking-tight tabular-nums text-[#202B27]">
              {formatINR(profile.fixedExpenses)}
            </p>
          </div>
          <div className="lg:border-l lg:border-[#ECF0ED] lg:pl-5">
            <p className="text-[12px] font-medium text-[#52605A]">Flexible Budget</p>
            <p className="mt-1 font-display text-[22px] sm:text-[24px] font-bold tracking-tight tabular-nums text-[#16A36A]">
              {formatINR(remainingFlexibleBudget)}
            </p>
            {flexibleSpentThisMonth > 0 && (
              <p className="mt-0.5 text-[11.5px] text-[#52605A] tabular-nums">
                of {formatINR(flexibleBudgetTotal)}
              </p>
            )}
          </div>
          <div className="lg:border-l lg:border-[#ECF0ED] lg:pl-5">
            <p className="text-[12px] font-medium text-[#52605A]">Savings Goal</p>
            <p className="mt-1 font-display text-[22px] sm:text-[24px] font-bold tracking-tight tabular-nums text-[#123D32]">
              {formatINR(profile.monthlySavingsGoal)}
            </p>
          </div>
        </div>

        {/* Clean stacked progress bar */}
        <div className="mt-5">
          <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#EAF0EC]">
            <div
              className="h-full bg-[#123D32] transition-all duration-300"
              style={{ width: `${clampPercent(profile.fixedExpenses, profile.monthlyIncome)}%` }}
              title={`Fixed Expenses: ${formatINR(profile.fixedExpenses)}`}
            />
            <div
              className="h-full bg-[#16A36A] transition-all duration-300"
              style={{ width: `${clampPercent(profile.monthlySavingsGoal, profile.monthlyIncome)}%` }}
              title={`Savings Goal: ${formatINR(profile.monthlySavingsGoal)}`}
            />
            <div
              className="h-full bg-[#F2B84B] transition-all duration-300"
              style={{ width: `${clampPercent(flexibleSpentThisMonth, profile.monthlyIncome)}%` }}
              title={`New flexible spend: ${formatINR(flexibleSpentThisMonth)}`}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-[#52605A]">
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#123D32]" aria-hidden="true" />
              Fixed ({clampPercent(profile.fixedExpenses, profile.monthlyIncome)}%)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#16A36A]" aria-hidden="true" />
              Savings goal ({clampPercent(profile.monthlySavingsGoal, profile.monthlyIncome)}%)
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#9BD9BD]" aria-hidden="true" />
              Everyday spend buffer
            </span>
          </div>
        </div>
      </SurfaceCard>

      {/* Secondary Grid: Savings Goal + Upcoming Bills + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Savings Goal Card (Emergency Fund) + Upcoming Bills */}
        <div className="lg:col-span-5 space-y-5">
          {/* Emergency Fund Card */}
          <SurfaceCard className="p-6 bg-[#E8F5EE] border-[#CFE6D8]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-semibold text-[#123D32]">Active Savings Goal</p>
                <h2 className="mt-1 font-display text-[20px] font-bold text-[#123D32] tracking-tight">
                  {primaryGoal.title}
                </h2>
              </div>
              <ShieldCheck className="h-5 w-5 text-[#16A36A] shrink-0" aria-hidden="true" />
            </div>

            <div className="mt-4 flex items-baseline gap-2 flex-wrap">
              <span className="font-display text-[30px] font-bold tracking-tight tabular-nums text-[#123D32]">
                {formatINR(primaryGoal.saved)}
              </span>
              <span className="text-[14px] text-[#355A4D] tabular-nums">
                of {formatINR(primaryGoal.target)}
              </span>
            </div>

            <div className="mt-3">
              <ProgressBar
                value={primaryGoal.saved}
                max={primaryGoal.target}
                tone="emerald"
                heightClass="h-2.5"
                label="Emergency Fund progress"
              />
              <div className="mt-2 flex items-center justify-between text-[12.5px] text-[#355A4D] tabular-nums">
                <span className="font-semibold">{goalPct}% saved</span>
                <span>{formatINR(goalRemaining)} remaining</span>
              </div>
            </div>

            <p className="mt-3.5 text-[13px] font-medium text-[#123D32]">
              Every rupee brings you closer.
            </p>

            <button
              type="button"
              onClick={() => setShowGoalModal(true)}
              className="mt-4 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-white border border-[#CFE6D8] px-4 py-2.5 text-[14px] font-semibold text-[#123D32] hover:bg-[#F5FBF7] transition-colors"
            >
              View Goal
              <ArrowRight className="h-4 w-4" />
            </button>
          </SurfaceCard>

          {/* Upcoming Bills Compact Preview */}
          <SurfaceCard className="p-6">
            <SectionHeader
              title="Upcoming Bills"
              meta={isDemoMode ? 'Sample due dates' : 'Bills & EMIs from your profile'}
              action={
                <button
                  type="button"
                  onClick={() => setShowBillsModal(true)}
                  className="text-[13px] font-semibold text-[#123D32] hover:text-[#16A36A] transition-colors whitespace-nowrap"
                >
                  View All
                </button>
              }
            />
            <div className="mt-3 divide-y divide-[#ECF0ED]">
              {previewBills.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-[#52605A]">
                  No upcoming bills added yet. Add expenses or EMIs in your profile to track due
                  dates.
                </p>
              ) : (
                previewBills.map((bill) => {
                const statusLabel = bill.paid
                  ? 'Paid'
                  : bill.daysUntil <= 4
                    ? 'Due soon'
                    : bill.autopay
                      ? 'AutoPay'
                      : 'Upcoming';
                const statusTone = bill.paid
                  ? 'text-[#16A36A]'
                  : bill.daysUntil <= 4
                    ? 'text-[#7C5208]'
                    : 'text-[#52605A]';
                return (
                  <div
                    key={bill.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-[14px] font-medium truncate ${
                          bill.paid ? 'line-through text-[#7B8781]' : 'text-[#202B27]'
                        }`}
                      >
                        {bill.title}
                      </p>
                      <p className="mt-0.5 text-[12px] text-[#52605A]">
                        {bill.dueLabel}
                        <span aria-hidden="true"> · </span>
                        <span className={`font-semibold ${statusTone}`}>{statusLabel}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleBillPaid(bill.id)}
                      className="flex items-center gap-2 shrink-0 group"
                      title={bill.paid ? 'Mark unpaid' : 'Mark paid'}
                    >
                      <span className="font-display text-[15px] font-semibold tabular-nums text-[#202B27]">
                        {formatINR(bill.amount)}
                      </span>
                      {bill.paid && (
                        <CheckCircle2
                          className="h-4 w-4 text-[#16A36A]"
                          aria-label="Marked paid"
                        />
                      )}
                    </button>
                  </div>
                );
              })
              )}
            </div>
          </SurfaceCard>
        </div>

        {/* Right: Recent Transactions */}
        <div className="lg:col-span-7">
          <SurfaceCard className="p-6">
            <SectionHeader
              title="Recent Transactions"
              meta={
                isDemoMode
                  ? 'Latest sample and logged expenses'
                  : 'Expenses you log appear here'
              }
              action={
                <button
                  type="button"
                  onClick={() => setShowAllTxModal(true)}
                  className="text-[13px] font-semibold text-[#123D32] hover:text-[#16A36A] transition-colors whitespace-nowrap"
                >
                  See All Transactions
                </button>
              }
            />

            <div className="mt-3 divide-y divide-[#ECF0ED]">
              {recentEntries.length === 0 ? (
                <p className="py-8 text-center text-[13.5px] text-[#52605A]">
                  No expenses logged yet. Tap <strong className="font-semibold text-[#123D32]">Log manually</strong> or use the mic button to add your first entry.
                </p>
              ) : (
                recentEntries.map((tx) => {
                  const normCat = normalizeCategory(tx.category);
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setShowAllTxModal(true)}
                      className="w-full py-4 px-1 -mx-1 rounded-xl hover:bg-[#F8FAF7] transition-colors flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
                            tx.type === 'income'
                              ? 'bg-[#E8F5EE] text-[#16A36A]'
                              : 'bg-[#F3F6F4] text-[#123D32]'
                          }`}
                        >
                          <CategoryIcon category={normCat} className="h-[18px] w-[18px]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14.5px] font-medium text-[#202B27] truncate">
                            {tx.title}
                          </p>
                          <p className="mt-0.5 text-[12.5px] text-[#52605A] truncate">
                            {tx.type === 'income' ? tx.incomeSource || 'Income' : normCat}
                            <span aria-hidden="true"> · </span>
                            {tx.paymentMethod}
                            <span aria-hidden="true"> · </span>
                            {tx.dateLabel}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-display text-[16px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                          tx.type === 'income' ? 'text-[#16A36A]' : 'text-[#202B27]'
                        }`}
                      >
                        {formatINRSigned(tx.amount, tx.type)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {categoryBreakdown.length > 0 && (
              <div className="mt-5 pt-4 border-t border-[#ECF0ED] space-y-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-[#123D32]">Category Breakdown</span>
                  <span className="text-[#52605A] tabular-nums">
                    {formatINR(totalMonthlyTrackedExpenses)} this month
                  </span>
                </div>
                <div className="space-y-2.5">
                  {categoryBreakdown.slice(0, 4).map((item) => (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="text-[#202B27] font-medium">{item.category}</span>
                        <span className="text-[#52605A] tabular-nums">
                          {formatINR(item.amount)} · {clampPercent(item.amount, totalMonthlyTrackedExpenses)}%
                        </span>
                      </div>
                      <ProgressBar
                        value={item.amount}
                        max={totalMonthlyTrackedExpenses}
                        tone="forest"
                        heightClass="h-1.5"
                        label={`${item.category} spending`}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-[#ECF0ED] flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span className="text-[#52605A]">
                {isDemoMode
                  ? 'All figures shown are editable demo entries — no bank account linked.'
                  : 'All figures are saved locally in this browser — no bank account linked.'}
              </span>
              <button
                type="button"
                onClick={() => setShowAllTxModal(true)}
                className="font-semibold text-[#123D32] hover:text-[#16A36A] inline-flex items-center gap-1 whitespace-nowrap"
              >
                Full history
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </SurfaceCard>
        </div>
      </div>

      {/* Live Spending Insights & Transparent Financial Health Summary */}
      <SurfaceCard className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-3">
            <SectionHeader
              title="Spending Insights"
              meta={`Daily avg: ${formatINR(spendingInsights.dailyAverage)} · updates live`}
            />
            <ul className="space-y-2 text-[13.5px] text-[#202B27] leading-relaxed">
              {spendingInsights.insights.map((line, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-2 h-1.5 w-1.5 rounded-full bg-[#16A36A] shrink-0" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-6 lg:border-l lg:border-[#ECF0ED] lg:pl-6 space-y-3">
            <SectionHeader
              title="Financial Health Check"
              meta={
                healthSummary.educationalScore !== null
                  ? `Educational indicator: ${healthSummary.educationalScore}/100`
                  : 'Add income to unlock'
              }
            />
            {healthSummary.breakdown.length > 0 ? (
              <div className="space-y-2.5">
                {healthSummary.breakdown.map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="text-[#202B27] font-medium">{item.label}</span>
                      <span className="text-[#52605A] tabular-nums">
                        {item.valueLabel} ({item.points}/{item.maxPoints} pts)
                      </span>
                    </div>
                    <ProgressBar
                      value={item.points}
                      max={item.maxPoints}
                      tone="emerald"
                      heightClass="h-1.5"
                      label={item.label}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[13px] text-[#52605A]">
                Add your monthly income in your profile to calculate transparent budget ratios.
              </p>
            )}
            <p className="pt-1 text-[11.5px] text-[#7B8781] leading-relaxed">
              {healthSummary.disclaimer}
            </p>
          </div>
        </div>
      </SurfaceCard>

      {/* Interactive Today Modals */}
      <SafeToSpendModal
        open={showCalcModal}
        onClose={() => setShowCalcModal(false)}
        profile={profile}
        todaySpent={todaySpent}
        safeToSpendToday={safeToSpendToday}
        isDemoMode={isDemoMode}
      />

      <GoalDetailModal
        open={showGoalModal}
        onClose={() => setShowGoalModal(false)}
        goal={primaryGoal}
        onAddContribution={onAddGoalContribution}
        onOpenVault={() => onNavigate('vault')}
      />

      <AllBillsModal
        open={showBillsModal}
        onClose={() => setShowBillsModal(false)}
        bills={bills}
        onToggleBillPaid={onToggleBillPaid}
      />

      <TransactionHistoryModal
        open={showAllTxModal}
        onClose={() => setShowAllTxModal(false)}
        transactions={transactions}
        onOpenQuickLog={onOpenQuickLog}
        onUpdateTransaction={onUpdateTransaction}
        onDeleteTransaction={onDeleteTransaction}
      />
    </div>
  );
};
