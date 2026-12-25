import React, { useState } from 'react';
import {
  Check,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppLanguageCode,
  computeEmiMonthlyTotal,
  computeExpenseMonthlyTotal,
  computeSubscriptionMonthlyTotal,
  computeTotalOutstandingDebt,
  FrequencyType,
  IncomeType,
  LANGUAGE_OPTIONS,
  OnboardingData,
  OnboardingEmiItem,
  OnboardingExpenseItem,
  OnboardingGoalItem,
  OnboardingScreen,
  OnboardingSubscriptionItem,
  SavingsStyle,
} from '../../types/onboarding';
import { formatINR } from '../../utils/format';

/* ---------- Step 1: Preferred Language Selection ---------- */
export const LanguageStep: React.FC<{
  value: AppLanguageCode;
  onChange: (code: AppLanguageCode) => void;
}> = ({ value, onChange }) => (
  <div className="space-y-5">
    <div>
      <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
        Choose your preferred language
      </h1>
      <p className="mt-1.5 text-[14px] text-[#52605A] leading-relaxed">
        Used for PennyWise conversations and the planned Sarvam voice assistant. You can change
        this anytime in Settings.
      </p>
    </div>

    <div className="space-y-2.5">
      {LANGUAGE_OPTIONS.map((opt) => {
        const selected = value === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => onChange(opt.code)}
            className={`w-full rounded-2xl border p-4 text-left transition-colors flex items-start justify-between gap-3 ${
              selected
                ? 'bg-[#E8F5EE] border-[#16A36A]'
                : 'bg-white border-[#E2E8E3] hover:bg-[#F8FAF7]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="font-display text-[15.5px] font-bold text-[#123D32]">
                  {opt.label}
                </span>
                <span className="text-[13px] text-[#355A4D]">{opt.nativeLabel}</span>
              </div>
              <p className="mt-1 text-[13px] text-[#52605A]">{opt.example}</p>
              {opt.note && (
                <p className="mt-1 text-[11.5px] text-[#7B8781]">{opt.note}</p>
              )}
            </div>
            <span
              className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                selected
                  ? 'bg-[#123D32] border-[#123D32] text-white'
                  : 'border-[#C5CFC8]'
              }`}
            >
              {selected && <Check className="h-3 w-3" />}
            </span>
          </button>
        );
      })}
    </div>
  </div>
);

/* ---------- Step 2: Monthly Income Setup ---------- */
export const IncomeStep: React.FC<{
  data: OnboardingData;
  error?: string;
  onUpdate: (patch: Partial<OnboardingData>) => void;
}> = ({ data, error, onUpdate }) => {
  const incomeTypes: IncomeType[] = ['Salary', 'Freelance', 'Business', 'Allowance', 'Other'];
  const freqs: FrequencyType[] = ['Monthly', 'Bi-weekly', 'Weekly', 'Irregular'];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          How much do you earn every month?
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A] leading-relaxed">
          Whether it is a salary, stipend, allowance, or freelance work — an estimate helps us pace
          your Safe-to-Spend guide.
        </p>
      </div>

      <div>
        <label htmlFor="ob-income" className="block text-[13px] font-semibold text-[#202B27]">
          Monthly amount (₹)
        </label>
        <div className="mt-1.5 relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[20px] font-bold text-[#52605A]">
            ₹
          </span>
          <input
            id="ob-income"
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="e.g. 35000"
            value={data.monthlyIncome === null ? '' : data.monthlyIncome}
            onChange={(e) =>
              onUpdate({
                monthlyIncome: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                incomeSkipped: false,
              })
            }
            className="w-full min-h-[54px] rounded-2xl border border-[#DCE3DE] bg-white pl-10 pr-4 text-[24px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] outline-none"
          />
        </div>
        {error && (
          <p className="mt-1.5 text-[12.5px] text-[#A63A31]" role="alert">
            {error}
          </p>
        )}
      </div>

      <div>
        <span className="block text-[13px] font-semibold text-[#202B27] mb-2">Income type</span>
        <div className="flex flex-wrap gap-2">
          {incomeTypes.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onUpdate({ incomeType: t })}
              className={`min-h-[42px] px-4 rounded-xl text-[13.5px] font-medium border transition-colors ${
                data.incomeType === t
                  ? 'bg-[#123D32] border-[#123D32] text-white'
                  : 'bg-white border-[#DCE3DE] text-[#202B27] hover:bg-[#F3F6F4]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label htmlFor="ob-income-freq" className="block text-[13px] font-semibold text-[#202B27]">
          Frequency (optional)
        </label>
        <select
          id="ob-income-freq"
          value={data.incomeFrequency}
          onChange={(e) => onUpdate({ incomeFrequency: e.target.value as FrequencyType })}
          className="mt-1.5 w-full min-h-[48px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[14px] text-[#202B27] outline-none"
        >
          {freqs.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      <p className="rounded-xl bg-[#FEF7E7] border border-[#F3D79B] px-3.5 py-2.5 text-[12.5px] text-[#7C5208] leading-relaxed">
        You can skip this step for now, though Safe-to-Spend calculations will be less accurate
        until income is added.
      </p>
    </div>
  );
};

/* ---------- Step 3: Fixed Expenses Setup ---------- */
const EXPENSE_PRESETS = [
  'Rent',
  'Groceries',
  'Electricity',
  'Internet and mobile',
  'Transport',
  'Education',
  'Family support',
  'Other',
];

export const ExpensesStep: React.FC<{
  items: OnboardingExpenseItem[];
  onAdd: (item: OnboardingExpenseItem) => void;
  onRemove: (id: string) => void;
}> = ({ items, onAdd, onRemove }) => {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<OnboardingExpenseItem['frequency']>('Monthly');
  const [dueDate, setDueDate] = useState('');
  const [err, setErr] = useState('');

  const monthlyTotal = computeExpenseMonthlyTotal(items);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(amount));
    if (!name.trim()) {
      setErr('Enter or tap an expense name.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setErr('Enter a valid rupee amount.');
      return;
    }
    onAdd({
      id: `exp-${Date.now()}`,
      name: name.trim(),
      amount: amt,
      frequency,
      dueDate: dueDate || undefined,
    });
    setName('');
    setAmount('');
    setDueDate('');
    setErr('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          What are your regular monthly expenses?
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A]">
          Tap a common category or add your own custom expense.
        </p>
      </div>

      <div className="rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] px-4 py-3.5 flex items-center justify-between">
        <span className="text-[13px] font-medium text-[#123D32]">Total fixed expenses / month</span>
        <span className="font-display text-[22px] font-bold tabular-nums text-[#123D32]">
          {formatINR(monthlyTotal)}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {EXPENSE_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setName(preset === 'Other' ? '' : preset);
              setErr('');
            }}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors ${
              name === preset
                ? 'bg-[#123D32] text-white'
                : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#E2E8E3] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Expense name (e.g., PG Rent)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] focus:border-[#16A36A] outline-none"
          />
          <input
            type="number"
            inputMode="numeric"
            min={1}
            placeholder="Amount (₹)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[15px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] outline-none"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as OnboardingExpenseItem['frequency'])}
            aria-label="Expense frequency"
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[13.5px] outline-none"
          >
            <option value="Monthly">Monthly</option>
            <option value="Quarterly">Quarterly</option>
            <option value="Yearly">Yearly</option>
          </select>
          <input
            type="text"
            placeholder="Due date (optional, e.g. 5th)"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] px-3 text-[13px] outline-none"
          />
        </div>
        {err && <p className="text-[12.5px] text-[#A63A31]">{err}</p>}
        <button
          type="submit"
          className="w-full min-h-[42px] rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Add expense
        </button>
      </form>

      {items.length > 0 && (
        <div className="divide-y divide-[#ECF0ED] rounded-2xl bg-white border border-[#E2E8E3] px-4">
          {items.map((item) => (
            <div key={item.id} className="py-3 flex items-center justify-between gap-3 text-[13.5px]">
              <div className="min-w-0">
                <p className="font-medium text-[#202B27] truncate">{item.name}</p>
                <p className="text-[12px] text-[#52605A]">
                  {item.frequency}
                  {item.dueDate ? ` · Due ${item.dueDate}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-display font-bold tabular-nums text-[#123D32]">
                  {formatINR(item.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7B8781] hover:text-[#A63A31] hover:bg-[#FDEEEC]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- Step 4: EMI and Debt Setup ---------- */
const EMI_PRESETS = [
  'Personal loan EMI',
  'Education loan EMI',
  'Vehicle EMI',
  'Credit card payment due',
  'BNPL installments',
  'Other',
];

export const EmisStep: React.FC<{
  items: OnboardingEmiItem[];
  onAdd: (item: OnboardingEmiItem) => void;
  onRemove: (id: string) => void;
}> = ({ items, onAdd, onRemove }) => {
  const [name, setName] = useState('');
  const [installment, setInstallment] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [remainingBalance, setRemainingBalance] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [err, setErr] = useState('');

  const monthlyEmiTotal = computeEmiMonthlyTotal(items);
  const outstandingTotal = computeTotalOutstandingDebt(items);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const monthly = Math.round(Number(installment));
    if (!name.trim()) {
      setErr('Enter or select a payment name.');
      return;
    }
    if (!Number.isFinite(monthly) || monthly <= 0) {
      setErr('Enter a valid monthly installment.');
      return;
    }
    onAdd({
      id: `emi-${Date.now()}`,
      name: name.trim(),
      monthlyInstallment: monthly,
      dueDate: dueDate || undefined,
      remainingBalance: remainingBalance ? Math.round(Number(remainingBalance)) : null,
      interestRate: interestRate ? Number(interestRate) : null,
    });
    setName('');
    setInstallment('');
    setDueDate('');
    setRemainingBalance('');
    setInterestRate('');
    setErr('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          Do you have any EMIs or regular debt payments?
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A] leading-relaxed">
          Lots of students and young earners have EMIs or loans — tracking them simply helps keep
          your budget stress-free. Skip if none apply.
        </p>
      </div>

      {/* Clearly distinguish Monthly Obligation vs Total Outstanding Debt */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] p-3.5">
          <p className="text-[11.5px] font-medium text-[#355A4D]">Monthly EMI obligation</p>
          <p className="mt-1 font-display text-[20px] font-bold tabular-nums text-[#123D32]">
            {formatINR(monthlyEmiTotal)}
          </p>
        </div>
        <div className="rounded-2xl bg-[#F8FAF7] border border-[#E2E8E3] p-3.5">
          <p className="text-[11.5px] font-medium text-[#52605A]">Total outstanding debt</p>
          <p className="mt-1 font-display text-[20px] font-bold tabular-nums text-[#202B27]">
            {outstandingTotal > 0 ? formatINR(outstandingTotal) : 'Optional'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {EMI_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setName(preset === 'Other' ? '' : preset);
              setErr('');
            }}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
              name === preset
                ? 'bg-[#123D32] text-white'
                : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#E2E8E3] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Payment name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] outline-none focus:border-[#16A36A]"
          />
          <input
            type="number"
            inputMode="numeric"
            min={1}
            placeholder="Monthly installment (₹)"
            value={installment}
            onChange={(e) => setInstallment(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[15px] font-bold tabular-nums text-[#123D32] outline-none focus:border-[#16A36A]"
          />
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          <input
            type="text"
            placeholder="Due date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] px-2.5 text-[12.5px] outline-none"
          />
          <input
            type="number"
            inputMode="numeric"
            placeholder="Balance (₹)"
            value={remainingBalance}
            onChange={(e) => setRemainingBalance(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] px-2.5 text-[12.5px] tabular-nums outline-none"
          />
          <input
            type="number"
            step="0.1"
            placeholder="Rate % (opt)"
            value={interestRate}
            onChange={(e) => setInterestRate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] px-2.5 text-[12.5px] tabular-nums outline-none"
          />
        </div>
        {err && <p className="text-[12.5px] text-[#A63A31]">{err}</p>}
        <button
          type="submit"
          className="w-full min-h-[42px] rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Add EMI / payment
        </button>
      </form>

      {items.length > 0 && (
        <div className="divide-y divide-[#ECF0ED] rounded-2xl bg-white border border-[#E2E8E3] px-4">
          {items.map((item) => (
            <div key={item.id} className="py-3 flex items-center justify-between gap-3 text-[13.5px]">
              <div className="min-w-0">
                <p className="font-medium text-[#202B27] truncate">{item.name}</p>
                <p className="text-[12px] text-[#52605A] tabular-nums">
                  {item.dueDate ? `Due ${item.dueDate}` : 'Monthly obligation'}
                  {item.remainingBalance ? ` · Balance ${formatINR(item.remainingBalance)}` : ''}
                  {item.interestRate ? ` · ${item.interestRate}%` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-display font-bold tabular-nums text-[#123D32]">
                  {formatINR(item.monthlyInstallment)}/mo
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7B8781] hover:text-[#A63A31] hover:bg-[#FDEEEC]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- Step 5: Savings Goals Setup ---------- */
const GOAL_PRESETS = [
  'Emergency Fund',
  'Higher Education',
  'New Laptop',
  'Travel',
  'Vehicle',
  'Personal Goal',
];

export const GoalsSetupStep: React.FC<{
  items: OnboardingGoalItem[];
  onAdd: (item: OnboardingGoalItem) => void;
  onRemove: (id: string) => void;
}> = ({ items, onAdd, onRemove }) => {
  const [name, setName] = useState('Emergency Fund');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [err, setErr] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const t = Math.round(Number(target));
    const s = saved ? Math.max(0, Math.round(Number(saved))) : 0;
    if (!name.trim()) {
      setErr('Choose or enter a goal name.');
      return;
    }
    if (!Number.isFinite(t) || t <= 0) {
      setErr('Enter a target amount in rupees.');
      return;
    }
    onAdd({
      id: `og-${Date.now()}`,
      name: name.trim(),
      targetAmount: t,
      currentSaved: s,
      targetDate: targetDate || undefined,
    });
    setName('');
    setTarget('');
    setSaved('');
    setTargetDate('');
    setErr('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          What are you saving for?
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A]">
          Every small step brings you closer to your goal. You can add more than one.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {GOAL_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setName(preset);
              setErr('');
            }}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors ${
              name === preset
                ? 'bg-[#123D32] text-white'
                : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#E2E8E3] p-4 space-y-3">
        <input
          type="text"
          placeholder="Goal name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] outline-none focus:border-[#16A36A]"
        />
        <div className="grid grid-cols-2 gap-3">
          <input
            type="number"
            inputMode="numeric"
            min={1}
            placeholder="Target amount (₹)"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3 text-[14.5px] font-bold tabular-nums text-[#123D32] outline-none focus:border-[#16A36A]"
          />
          <input
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="Already saved (₹)"
            value={saved}
            onChange={(e) => setSaved(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3 text-[14.5px] tabular-nums outline-none focus:border-[#16A36A]"
          />
        </div>
        <input
          type="date"
          value={targetDate}
          onChange={(e) => setTargetDate(e.target.value)}
          aria-label="Target date (optional)"
          className="w-full min-h-[42px] rounded-xl border border-[#DCE3DE] px-3 text-[13.5px] text-[#52605A] outline-none"
        />
        {err && <p className="text-[12.5px] text-[#A63A31]">{err}</p>}
        <button
          type="submit"
          className="w-full min-h-[42px] rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Add savings goal
        </button>
      </form>

      {items.length > 0 && (
        <div className="divide-y divide-[#ECF0ED] rounded-2xl bg-white border border-[#E2E8E3] px-4">
          {items.map((g) => (
            <div key={g.id} className="py-3 flex items-center justify-between gap-3 text-[13.5px]">
              <div className="min-w-0">
                <p className="font-semibold text-[#123D32] truncate">{g.name}</p>
                <p className="text-[12px] text-[#52605A] tabular-nums">
                  Saved {formatINR(g.currentSaved)} of {formatINR(g.targetAmount)}
                  {g.targetDate ? ` · By ${g.targetDate}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(g.id)}
                aria-label={`Remove ${g.name}`}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7B8781] hover:text-[#A63A31]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- Step 6: Existing Subscriptions Setup ---------- */
const SUB_PRESETS = [
  'Entertainment',
  'Music',
  'Shopping memberships',
  'Cloud storage',
  'Software',
  'Gym memberships',
  'Other',
];

export const SubscriptionsStep: React.FC<{
  items: OnboardingSubscriptionItem[];
  onAdd: (item: OnboardingSubscriptionItem) => void;
  onRemove: (id: string) => void;
}> = ({ items, onAdd, onRemove }) => {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<'Monthly' | 'Annual'>('Monthly');
  const [nextDate, setNextDate] = useState('');
  const [err, setErr] = useState('');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(amount));
    if (!name.trim()) {
      setErr('Enter a subscription name.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setErr('Enter a valid amount.');
      return;
    }
    onAdd({
      id: `sub-${Date.now()}`,
      name: name.trim(),
      amount: amt,
      frequency,
      nextPaymentDate: nextDate || undefined,
    });
    setName('');
    setAmount('');
    setNextDate('');
    setErr('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          Do you have any recurring subscriptions or automatic payments?
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A] leading-relaxed">
          Add any subscriptions you know about. PennyWise does not auto-detect bank mandates during
          onboarding — you can also add them later under Leaks.
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SUB_PRESETS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setName(preset === 'Other' ? '' : preset);
              setErr('');
            }}
            className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors ${
              name === preset
                ? 'bg-[#123D32] text-white'
                : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
            }`}
          >
            {preset}
          </button>
        ))}
      </div>

      <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#E2E8E3] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            placeholder="Subscription name (e.g., Spotify)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] outline-none focus:border-[#16A36A]"
          />
          <input
            type="number"
            inputMode="numeric"
            min={1}
            placeholder="Amount (₹)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[15px] font-bold tabular-nums text-[#123D32] outline-none focus:border-[#16A36A]"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as 'Monthly' | 'Annual')}
            aria-label="Subscription billing frequency"
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[13.5px] outline-none"
          >
            <option value="Monthly">Monthly</option>
            <option value="Annual">Annual</option>
          </select>
          <input
            type="text"
            placeholder="Next payment date"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#DCE3DE] px-3 text-[13px] outline-none"
          />
        </div>
        {err && <p className="text-[12.5px] text-[#A63A31]">{err}</p>}
        <button
          type="submit"
          className="w-full min-h-[42px] rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          Add subscription
        </button>
      </form>

      {items.length > 0 && (
        <div className="divide-y divide-[#ECF0ED] rounded-2xl bg-white border border-[#E2E8E3] px-4">
          {items.map((sub) => (
            <div key={sub.id} className="py-3 flex items-center justify-between gap-3 text-[13.5px]">
              <div>
                <p className="font-medium text-[#202B27]">{sub.name}</p>
                <p className="text-[12px] text-[#52605A]">
                  {sub.frequency}
                  {sub.nextPaymentDate ? ` · Next ${sub.nextPaymentDate}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-display font-bold tabular-nums text-[#123D32]">
                  {formatINR(sub.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => onRemove(sub.id)}
                  aria-label={`Remove ${sub.name}`}
                  className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7B8781] hover:text-[#A63A31]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------- Step 7: Financial Preferences ---------- */
export const PreferencesStep: React.FC<{
  data: OnboardingData;
  onUpdate: (patch: Partial<OnboardingData>) => void;
}> = ({ data, onUpdate }) => {
  const styles: { id: SavingsStyle; title: string; desc: string }[] = [
    { id: 'gentle', title: 'Gentle reminders', desc: 'Calm nudges when a bill or big want comes up.' },
    { id: 'challenges', title: 'Regular challenges', desc: 'Weekly no-spend and savings mini-goals.' },
    { id: 'minimal', title: 'Minimal notifications', desc: 'Only important reminders — quiet by default.' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          Personalize your money style
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A]">
          Choose how PennyWise checks in with you.
        </p>
      </div>

      <div className="space-y-2.5">
        <p className="text-[13px] font-semibold text-[#202B27]">Preferred savings style</p>
        {styles.map((s) => {
          const active = data.savingsStyle === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onUpdate({ savingsStyle: s.id })}
              className={`w-full rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition-colors ${
                active ? 'bg-[#E8F5EE] border-[#16A36A]' : 'bg-white border-[#E2E8E3]'
              }`}
            >
              <div>
                <p className="font-display text-[14.5px] font-bold text-[#123D32]">{s.title}</p>
                <p className="text-[12.5px] text-[#52605A]">{s.desc}</p>
              </div>
              <span
                className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                  active ? 'bg-[#123D32] border-[#123D32] text-white' : 'border-[#C5CFC8]'
                }`}
              >
                {active && <Check className="h-3 w-3" />}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label htmlFor="pref-save-target" className="block text-[13px] font-semibold text-[#202B27]">
            Monthly savings target (₹)
          </label>
          <input
            id="pref-save-target"
            type="number"
            inputMode="numeric"
            min={0}
            value={data.monthlySavingsTarget}
            onChange={(e) =>
              onUpdate({ monthlySavingsTarget: Math.max(0, Number(e.target.value) || 0) })
            }
            className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[16px] font-bold tabular-nums text-[#123D32] outline-none focus:border-[#16A36A]"
          />
        </div>
        <div>
          <label htmlFor="pref-wants" className="block text-[13px] font-semibold text-[#202B27]">
            Wants budget (optional, ₹)
          </label>
          <input
            id="pref-wants"
            type="number"
            inputMode="numeric"
            min={0}
            placeholder="e.g. 3000"
            value={data.wantsBudget === null ? '' : data.wantsBudget}
            onChange={(e) =>
              onUpdate({
                wantsBudget: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
              })
            }
            className="mt-1.5 w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[16px] font-bold tabular-nums text-[#123D32] outline-none focus:border-[#16A36A]"
          />
        </div>
      </div>

      <div className="divide-y divide-[#ECF0ED] rounded-2xl bg-white border border-[#E2E8E3] px-4">
        <div className="py-3.5 flex items-center justify-between gap-4">
          <div>
            <p className="text-[14px] font-semibold text-[#202B27]">Weekly financial summary</p>
            <p className="text-[12px] text-[#52605A]">A simple weekly recap of your spending pace.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={data.weeklySummaryEnabled}
            onClick={() => onUpdate({ weeklySummaryEnabled: !data.weeklySummaryEnabled })}
            className={`relative h-7 w-12 rounded-full transition-colors shrink-0 ${
              data.weeklySummaryEnabled ? 'bg-[#16A36A]' : 'bg-[#CBD4CE]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                data.weeklySummaryEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="py-3.5 flex items-center justify-between gap-4">
          <div>
            <p className="text-[14px] font-semibold text-[#202B27]">Upcoming bill reminders</p>
            <p className="text-[12px] text-[#52605A]">Gentle alerts before regular due dates.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={data.billRemindersEnabled}
            onClick={() => onUpdate({ billRemindersEnabled: !data.billRemindersEnabled })}
            className={`relative h-7 w-12 rounded-full transition-colors shrink-0 ${
              data.billRemindersEnabled ? 'bg-[#16A36A]' : 'bg-[#CBD4CE]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                data.billRemindersEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- Step 8: Privacy and Consent Screen ---------- */
export const PrivacyStep: React.FC<{
  data: OnboardingData;
  error?: string;
  onUpdate: (patch: Partial<OnboardingData>) => void;
}> = ({ data, error, onUpdate }) => {
  const [policyDoc, setPolicyDoc] = useState<'privacy' | 'terms' | null>(null);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          Your privacy comes first
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A] leading-relaxed">
          Before finishing, here is exactly how this preview handles what you enter.
        </p>
      </div>

      <div className="rounded-2xl bg-white border border-[#E2E8E3] p-5 space-y-3 text-[13.5px] text-[#202B27] leading-relaxed">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[#16A36A] shrink-0 mt-0.5" />
          <p>
            <strong>Why we ask:</strong> Income, expenses, EMIs, and goals are used solely to
            calculate your budget estimates and personalize Pause and PennyVault guidance.
          </p>
        </div>
        <p>
          <strong>Where it is stored:</strong> In this preview build, your profile and entries are
          saved locally in your browser storage. No real bank account is connected and no bank
          credentials are requested.
        </p>
        <p>
          <strong>Voice &amp; optional integrations:</strong> Voice previews run only when you tap
          the microphone. Any future Sarvam AI speech or financial integration requires separate,
          explicit permission.
        </p>
        <p>
          <strong>Your control:</strong> You can review, edit, or reset your stored browser data
          anytime from your Profile menu.
        </p>
      </div>

      <div className="flex items-center gap-4 text-[13px] font-semibold text-[#123D32]">
        <button
          type="button"
          onClick={() => setPolicyDoc('privacy')}
          className="underline underline-offset-4 hover:text-[#16A36A]"
        >
          Privacy Policy
        </button>
        <button
          type="button"
          onClick={() => setPolicyDoc('terms')}
          className="underline underline-offset-4 hover:text-[#16A36A]"
        >
          Terms and Conditions
        </button>
      </div>

      <div className="space-y-3">
        <label className="flex items-start gap-3 rounded-xl bg-white border border-[#DCE3DE] p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={data.coreConsentAccepted}
            onChange={(e) => onUpdate({ coreConsentAccepted: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#123D32] shrink-0"
          />
          <span className="text-[13.5px] text-[#202B27] leading-snug">
            I agree to save my entered financial profile locally in this browser to use PennyWise.
          </span>
        </label>

        {/* Never preselected optional financial integration consent */}
        <label className="flex items-start gap-3 rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={data.optionalIntegrationsConsent}
            onChange={(e) => onUpdate({ optionalIntegrationsConsent: e.target.checked })}
            className="mt-1 h-4 w-4 accent-[#123D32] shrink-0"
          />
          <span className="text-[13px] text-[#52605A] leading-snug">
            Optional: Notify me when future verified integrations (such as live voice or account
            tools) become available. Separate consent will still be requested before any connection.
          </span>
        </label>
      </div>

      {error && (
        <p className="text-[13px] text-[#A63A31]" role="alert">
          {error}
        </p>
      )}

      {policyDoc && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPolicyDoc(null)}
        >
          <div
            className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#ECF0ED]">
              <h2 className="font-display text-[18px] font-bold text-[#123D32]">
                {policyDoc === 'privacy' ? 'Privacy Policy (Preview)' : 'Terms & Conditions (Preview)'}
              </h2>
              <button
                type="button"
                onClick={() => setPolicyDoc(null)}
                aria-label="Close document"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[#52605A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-[13.5px] text-[#52605A] leading-relaxed">
              {policyDoc === 'privacy'
                ? 'PennyWise is a personal finance companion prototype built for the Sarvam AI Hackathon. Profile inputs entered during onboarding stay in local browser storage in this build. PennyWise does not sell personal data or access bank accounts automatically.'
                : 'PennyWise provides budgeting calculations and educational content only. It does not offer real investments, loans, bank transfers, or SEBI-registered financial advice. Always verify important financial decisions independently.'}
            </p>
            <button
              type="button"
              onClick={() => setPolicyDoc(null)}
              className="mt-5 w-full min-h-[42px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------- Step 9: Financial Profile Summary ---------- */
export const SummaryStep: React.FC<{
  data: OnboardingData;
  onEditStep: (step: OnboardingScreen) => void;
}> = ({ data, onEditStep }) => {
  const fixedTotal = computeExpenseMonthlyTotal(data.fixedExpenses);
  const emiTotal = computeEmiMonthlyTotal(data.emis);
  const subTotal = computeSubscriptionMonthlyTotal(data.subscriptions);
  const income = data.incomeSkipped || data.monthlyIncome === null ? 0 : data.monthlyIncome;
  const remainingBeforeFlexAndSave = income > 0 ? income - fixedTotal - emiTotal : 0;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-[24px] font-bold text-[#123D32] tracking-tight">
          Review your financial profile
        </h1>
        <p className="mt-1.5 text-[14px] text-[#52605A]">
          Double-check your entries. Tap Edit on any row to adjust.
        </p>
      </div>

      {/* Main summary breakdown */}
      <div className="rounded-2xl bg-[#123D32] text-white p-5 space-y-3">
        <div className="flex items-center justify-between text-[13px] text-[#D2EDE1]">
          <span>Remaining before flexible spending &amp; savings</span>
        </div>
        <p className="font-display text-[36px] font-bold tracking-tight tabular-nums leading-none">
          {income > 0 ? formatINR(remainingBeforeFlexAndSave) : 'Income skipped'}
        </p>
        <p className="text-[12.5px] text-[#B8DFCE] leading-relaxed">
          This is not necessarily your final Safe-to-Spend amount. Upcoming bills, savings
          commitments, and other obligations must also be considered.
        </p>
      </div>

      <div className="divide-y divide-[#ECF0ED] rounded-2xl bg-white border border-[#E2E8E3] px-4">
        {[
          {
            label: 'Monthly income',
            value:
              data.incomeSkipped || data.monthlyIncome === null
                ? 'Skipped for now'
                : `${formatINR(data.monthlyIncome)} (${data.incomeType})`,
            step: 'income' as OnboardingScreen,
          },
          {
            label: 'Total fixed expenses',
            value: `${formatINR(fixedTotal)}/mo · ${data.fixedExpenses.length} items`,
            step: 'expenses' as OnboardingScreen,
          },
          {
            label: 'Total EMI payments',
            value: `${formatINR(emiTotal)}/mo · ${data.emis.length} entries`,
            step: 'emis' as OnboardingScreen,
          },
          {
            label: 'Savings goals',
            value:
              data.goals.length > 0
                ? `${data.goals.length} goals (${data.goals.map((g) => g.name).join(', ')})`
                : 'None added yet',
            step: 'goals' as OnboardingScreen,
          },
          {
            label: 'Monthly savings target',
            value: formatINR(data.monthlySavingsTarget),
            step: 'preferences' as OnboardingScreen,
          },
          {
            label: 'Active subscriptions',
            value: `${formatINR(subTotal)}/mo · ${data.subscriptions.length} items`,
            step: 'subscriptions' as OnboardingScreen,
          },
          {
            label: 'Preferred language',
            value: LANGUAGE_OPTIONS.find((l) => l.code === data.language)?.label || 'Tenglish',
            step: 'language' as OnboardingScreen,
          },
        ].map((row) => (
          <div key={row.label} className="py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] text-[#52605A]">{row.label}</p>
              <p className="text-[14px] font-semibold text-[#202B27] tabular-nums truncate">
                {row.value}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onEditStep(row.step)}
              className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DE] text-[12px] font-medium text-[#123D32] hover:bg-[#E8F5EE] inline-flex items-center gap-1 shrink-0"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
