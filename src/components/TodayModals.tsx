import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  LogOut,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react';
import {
  FinanceProfile,
  RecurringLeak,
  SavingsGoal,
  Transaction,
  UpcomingBill,
} from '../types/finance';
import { clampPercent, formatINR, formatINRSigned } from '../utils/format';
import { CategoryIcon, EmptyState, ProgressBar } from './ui/Primitives';

/* ---------- 1. Safe-to-Spend Calculation Modal ---------- */
export const SafeToSpendModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: FinanceProfile;
  todaySpent: number;
  safeToSpendToday: number;
  isDemoMode?: boolean;
}> = ({ open, onClose, profile, todaySpent, safeToSpendToday, isDemoMode = true }) => {
  if (!open) return null;

  const afterFixed = profile.monthlyIncome - profile.fixedExpenses;
  const flexibleBudgetAfterSavings = Math.max(0, afterFixed - profile.monthlySavingsGoal);
  const dailyEstimate = Math.round(
    flexibleBudgetAfterSavings / Math.max(1, profile.daysLeftInMonth)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sts-explain-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-medium text-[#52605A]">
              Budget breakdown · {isDemoMode ? 'Demo data' : 'Personal profile'}
            </p>
            <h2
              id="sts-explain-title"
              className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]"
            >
              How Safe to Spend is calculated
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close explanation"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-[13.5px] text-[#52605A] leading-relaxed">
          This is a simple daily budget guide — <strong className="font-semibold text-[#202B27]">not your bank balance</strong> or guaranteed available cash.
        </p>

        <div className="mt-4 divide-y divide-[#ECF0ED] rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] px-4 py-1 text-[13.5px]">
          <div className="py-3 flex items-center justify-between">
            <span className="text-[#52605A]">Monthly income</span>
            <span className="font-semibold tabular-nums text-[#202B27]">
              {formatINR(profile.monthlyIncome)}
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <span className="text-[#52605A]">Minus fixed expenses</span>
            <span className="font-semibold tabular-nums text-[#202B27]">
              −{formatINR(Math.max(0, profile.fixedExpenses - (profile.emiTotal || 0)))}
            </span>
          </div>
          {(profile.emiTotal || 0) > 0 && (
            <div className="py-3 flex items-center justify-between">
              <span className="text-[#52605A]">Minus EMI payments</span>
              <span className="font-semibold tabular-nums text-[#202B27]">
                −{formatINR(profile.emiTotal || 0)}
              </span>
            </div>
          )}
          <div className="py-3 flex items-center justify-between">
            <span className="text-[#52605A]">Set aside for savings goal</span>
            <span className="font-semibold tabular-nums text-[#16A36A]">
              −{formatINR(profile.monthlySavingsGoal)}
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <span className="font-medium text-[#123D32]">Flexible monthly budget</span>
            <span className="font-bold tabular-nums text-[#123D32]">
              {formatINR(flexibleBudgetAfterSavings)}
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <span className="text-[#52605A]">
              Spread across {profile.daysLeftInMonth} remaining days
            </span>
            <span className="font-semibold tabular-nums text-[#202B27]">
              ≈ {formatINR(dailyEstimate)}/day
            </span>
          </div>
          <div className="py-3 flex items-center justify-between">
            <span className="text-[#52605A]">Spent today</span>
            <span className="font-semibold tabular-nums text-[#7C5208]">
              −{formatINR(todaySpent)}
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between">
            <span className="font-semibold text-[#123D32]">Safe to Spend Today</span>
            <span className="font-display text-[19px] font-bold tabular-nums text-[#123D32]">
              {formatINR(Math.max(0, safeToSpendToday))}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-[#123D32] text-[14px] font-medium text-white hover:bg-[#0C2B23] transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
};

/* ---------- 2. Savings Goal Detail Modal ---------- */
export const GoalDetailModal: React.FC<{
  open: boolean;
  onClose: () => void;
  goal: SavingsGoal;
  onAddContribution: (goalId: string, amount: number) => void;
  onOpenVault: () => void;
}> = ({ open, onClose, goal, onAddContribution, onOpenVault }) => {
  const [amount, setAmount] = useState('500');

  if (!open) return null;

  const pct = clampPercent(goal.saved, goal.target);
  const remaining = Math.max(0, goal.target - goal.saved);
  const monthsEstimate =
    goal.monthlyContribution > 0 ? Math.ceil(remaining / goal.monthlyContribution) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.round(Number(amount));
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    onAddContribution(goal.id, numeric);
    setAmount('500');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="goal-detail-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[12px] font-medium text-[#52605A]">{goal.tier}</p>
              <h2
                id="goal-detail-title"
                className="font-display text-[20px] font-bold text-[#123D32]"
              >
                {goal.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close goal details"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] p-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-display text-[28px] font-bold tabular-nums text-[#123D32]">
              {formatINR(goal.saved)}
            </span>
            <span className="text-[13px] text-[#355A4D] tabular-nums">
              of {formatINR(goal.target)}
            </span>
          </div>
          <div className="mt-2.5">
            <ProgressBar
              value={goal.saved}
              max={goal.target}
              tone="emerald"
              heightClass="h-2.5"
              label="Emergency Fund progress"
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[12.5px] text-[#355A4D] tabular-nums">
            <span>{pct}% complete</span>
            <span>{formatINR(remaining)} remaining</span>
          </div>
        </div>

        <p className="mt-3.5 text-[13.5px] text-[#52605A] leading-relaxed">
          {goal.description}{' '}
          {remaining > 0 && monthsEstimate > 0 && (
            <span className="text-[#202B27] font-medium">
              At {formatINR(goal.monthlyContribution)}/month, you could reach this goal in about{' '}
              {monthsEstimate} months.
            </span>
          )}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 pt-4 border-t border-[#ECF0ED] space-y-3">
          <p className="text-[13px] font-semibold text-[#123D32]">Add a quick contribution (demo)</p>
          <div className="flex gap-2">
            {['500', '1000', '2000'].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(val)}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium tabular-nums transition-colors ${
                  amount === val
                    ? 'bg-[#123D32] text-white'
                    : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
                }`}
              >
                ₹{Number(val).toLocaleString('en-IN')}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Contribution amount in rupees"
              className="flex-1 min-h-[44px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-3.5 text-[16px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] focus:bg-white outline-none"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-xl bg-[#123D32] text-white text-[14px] font-medium hover:bg-[#0C2B23] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>
          </div>
        </form>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenVault();
            }}
            className="text-[13.5px] font-semibold text-[#123D32] hover:text-[#16A36A] inline-flex items-center gap-1"
          >
            Open PennyVault
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-[#DCE3DE] text-[13.5px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- 3. All Upcoming Bills Modal ---------- */
export const AllBillsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  bills: UpcomingBill[];
  onToggleBillPaid: (id: string) => void;
}> = ({ open, onClose, bills, onToggleBillPaid }) => {
  if (!open) return null;

  const pending = bills.filter((b) => !b.paid);
  const pendingTotal = pending.reduce((sum, b) => sum + b.amount, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-bills-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECF0ED]">
          <div>
            <h2
              id="all-bills-title"
              className="font-display text-[20px] font-bold text-[#123D32]"
            >
              All upcoming bills
            </h2>
            <p className="mt-0.5 text-[13px] text-[#52605A] tabular-nums">
              {pending.length} unpaid · {formatINR(pendingTotal)} total pending (demo)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bills list"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="divide-y divide-[#ECF0ED] overflow-y-auto flex-1 py-1">
          {bills.map((bill) => {
            const statusText = bill.paid
              ? 'Paid'
              : bill.daysUntil <= 4
                ? 'Due soon'
                : bill.autopay
                  ? 'AutoPay scheduled'
                  : 'Upcoming';
            const statusColor = bill.paid
              ? 'text-[#16A36A]'
              : bill.daysUntil <= 4
                ? 'text-[#7C5208]'
                : 'text-[#52605A]';

            return (
              <div key={bill.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p
                    className={`text-[14.5px] font-medium truncate ${
                      bill.paid ? 'line-through text-[#7B8781]' : 'text-[#202B27]'
                    }`}
                  >
                    {bill.title}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[#52605A]">
                    {bill.dueLabel}
                    <span aria-hidden="true"> · </span>
                    <span className={`font-semibold ${statusColor}`}>{statusText}</span>
                    <span aria-hidden="true"> · </span>
                    {bill.kind}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-display text-[15px] font-semibold tabular-nums text-[#202B27]">
                    {formatINR(bill.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleBillPaid(bill.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                      bill.paid
                        ? 'bg-[#E8F5EE] text-[#123D32]'
                        : 'border border-[#DCE3DE] text-[#202B27] hover:bg-[#F3F6F4]'
                    }`}
                  >
                    {bill.paid ? (
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A36A]" />
                        Paid
                      </span>
                    ) : (
                      'Mark paid'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <p className="pt-3 border-t border-[#ECF0ED] text-[12px] text-[#7B8781]">
          Demo reminders only — marking paid updates your checklist here without touching any bank account.
        </p>
      </div>
    </div>
  );
};

/* ---------- 4. Full Transaction History Modal ---------- */
export const AllTransactionsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  transactions: Transaction[];
  onOpenQuickLog: () => void;
}> = ({ open, onClose, transactions, onOpenQuickLog }) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'saving' | 'income'>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      const matchType = typeFilter === 'all' || tx.type === typeFilter;
      const matchSearch =
        !q ||
        tx.title.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q);
      return matchType && matchSearch;
    });
  }, [transactions, search, typeFilter]);

  const totalOutflow = filtered
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="all-tx-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="all-tx-title"
              className="font-display text-[20px] font-bold text-[#123D32]"
            >
              Transaction history
            </h2>
            <p className="mt-0.5 text-[13px] text-[#52605A] tabular-nums">
              {filtered.length} entries · {formatINR(totalOutflow)} in expenses (demo)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close transaction history"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="relative">
            <Search
              className="h-4 w-4 text-[#7B8781] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search grocery, food, UPI, cash..."
              className="w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] pl-10 pr-3.5 text-[13.5px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDF1EE] w-fit">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'expense', label: 'Spent' },
                { id: 'saving', label: 'Saved' },
                { id: 'income', label: 'Income' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                  typeFilter === opt.id
                    ? 'bg-white text-[#123D32] shadow-xs'
                    : 'text-[#52605A] hover:text-[#202B27]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 divide-y divide-[#ECF0ED] overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <EmptyState
              title="No matching transactions"
              description="Try another search term or log a new cash/UPI expense."
              actionLabel="Log expense"
              onAction={() => {
                onClose();
                onOpenQuickLog();
              }}
            />
          ) : (
            filtered.map((tx) => (
              <div key={tx.id} className="py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                      tx.type === 'income' || tx.type === 'saving'
                        ? 'bg-[#E8F5EE] text-[#16A36A]'
                        : 'bg-[#F3F6F4] text-[#123D32]'
                    }`}
                  >
                    <CategoryIcon category={tx.category} className="h-[18px] w-[18px]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[#202B27] truncate">{tx.title}</p>
                    <p className="text-[12px] text-[#52605A] truncate">
                      {tx.category}
                      <span aria-hidden="true"> · </span>
                      {tx.paymentMethod}
                      <span aria-hidden="true"> · </span>
                      {tx.dateLabel}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-display text-[15px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                    tx.type === 'income'
                      ? 'text-[#16A36A]'
                      : tx.type === 'saving'
                        ? 'text-[#123D32]'
                        : 'text-[#202B27]'
                  }`}
                >
                  {formatINRSigned(tx.amount, tx.type)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 5. Notifications Drawer ---------- */
export const NotificationsModal: React.FC<{
  open: boolean;
  onClose: () => void;
  bills: UpcomingBill[];
  unusedLeaks: RecurringLeak[];
  onNavigateLeaks: () => void;
  onOpenBills: () => void;
}> = ({ open, onClose, bills, unusedLeaks, onNavigateLeaks, onOpenBills }) => {
  if (!open) return null;

  const urgentBills = bills.filter((b) => !b.paid && b.daysUntil <= 4);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notif-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#ECF0ED]">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#123D32]" />
            <h2 id="notif-title" className="font-display text-[18px] font-bold text-[#123D32]">
              Reminders
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminders"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 divide-y divide-[#ECF0ED]">
          {urgentBills.map((bill) => (
            <div key={bill.id} className="py-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-[14px] font-semibold text-[#202B27]">
                  {bill.title} due soon
                </p>
                <p className="mt-0.5 text-[12.5px] text-[#52605A] tabular-nums">
                  {formatINR(bill.amount)} · {bill.dueLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBills();
                }}
                className="text-[12.5px] font-semibold text-[#123D32] hover:text-[#16A36A] whitespace-nowrap"
              >
                Review
              </button>
            </div>
          ))}

          {unusedLeaks.slice(0, 2).map((leak) => (
            <div key={leak.id} className="py-3 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-[#7C5208] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[14px] font-semibold text-[#202B27]">
                    {leak.name} — unused check
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-[#52605A] tabular-nums">
                    {formatINR(leak.amount)}/mo · {leak.lastUsedLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateLeaks();
                }}
                className="text-[12.5px] font-semibold text-[#123D32] hover:text-[#16A36A] whitespace-nowrap"
              >
                View
              </button>
            </div>
          ))}

          {urgentBills.length === 0 && unusedLeaks.length === 0 && (
            <p className="py-6 text-center text-[13.5px] text-[#52605A]">
              You are all caught up. No urgent reminders right now.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------- 6. Profile & Settings Modal ---------- */
export const ProfileModal: React.FC<{
  open: boolean;
  onClose: () => void;
  profile: FinanceProfile;
  onResetDemoData: () => void;
  onEditProfile?: () => void;
  onLogout?: () => void;
  isDemoMode?: boolean;
}> = ({
  open,
  onClose,
  profile,
  onResetDemoData,
  onEditProfile,
  onLogout,
  isDemoMode = true,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-12 w-12 rounded-full bg-[#123D32] text-white font-display text-[17px] font-bold flex items-center justify-center shrink-0">
              {(profile.userName || 'P').slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2
                id="profile-modal-title"
                className="font-display text-[18px] font-bold text-[#123D32] truncate"
              >
                {profile.userName || 'PennyWise User'}
              </h2>
              <p className="text-[12.5px] text-[#52605A] truncate">
                {isDemoMode ? `${profile.city} · Demo workspace` : 'Personal profile · Saved on device'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4 space-y-2 text-[13px]">
          <div className="flex justify-between">
            <span className="text-[#52605A]">
              {isDemoMode ? 'Monthly income (demo)' : 'Monthly income'}
            </span>
            <span className="font-semibold tabular-nums text-[#202B27]">
              {profile.monthlyIncome > 0 ? formatINR(profile.monthlyIncome) : 'Not set'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#52605A]">Savings target</span>
            <span className="font-semibold tabular-nums text-[#16A36A]">
              {formatINR(profile.monthlySavingsGoal)}/mo
            </span>
          </div>
          <p className="pt-2 border-t border-[#E2E8E3] text-[12px] text-[#7B8781] leading-relaxed">
            {isDemoMode
              ? 'No bank account is linked. All balances, bills, and transactions shown are editable sample data saved only in this browser.'
              : 'No bank account is linked. Your profile, bills, goals, and entries are saved only in this browser.'}
          </p>
        </div>

        <div className="mt-4 space-y-2.5">
          {onEditProfile && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditProfile();
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E8F5EE] border border-[#CFE6D8] text-[13.5px] font-semibold text-[#123D32] hover:bg-[#DCEFE4] transition-colors"
            >
              <UserCog className="h-4 w-4" />
              {isDemoMode ? 'Set up my own profile' : 'Edit financial profile'}
            </button>
          )}

          <div className="flex items-center gap-2.5">
            {isDemoMode ? (
              <button
                type="button"
                onClick={() => {
                  onResetDemoData();
                  onClose();
                }}
                className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE3DE] text-[13px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset demo data
              </button>
            ) : (
              onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLogout();
                  }}
                  className="min-h-[42px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE3DE] text-[13px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Log out
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-5 rounded-xl bg-[#123D32] text-[13px] font-medium text-white hover:bg-[#0C2B23]"
            >
              Done
            </button>
          </div>

          {isDemoMode && onLogout && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl text-[12.5px] font-medium text-[#52605A] hover:text-[#123D32] hover:bg-[#F3F6F4]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Back to Welcome / Login
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

