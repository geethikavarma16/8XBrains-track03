import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import {
  ExpenseCategory,
  IncomeSource,
  PaymentMethod,
  Transaction,
} from '../types/finance';
import { currentTimeLabel, formatINR } from '../utils/format';
import {
  CANONICAL_EXPENSE_CATEGORIES,
  findDuplicateTransaction,
  formatDateLabelFromIso,
  getIsoToday,
  INCOME_SOURCES,
} from '../utils/expenseEngine';

interface QuickExpenseModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (tx: Transaction) => void;
  safeToSpendToday: number;
  existingTransactions?: Transaction[];
}

const EXPENSE_PRESETS: { title: string; amount: number; category: ExpenseCategory }[] = [
  { title: 'Chai & snack', amount: 30, category: 'Food & Dining' },
  { title: 'Auto ride', amount: 80, category: 'Transport' },
  { title: 'Lunch', amount: 150, category: 'Food & Dining' },
  { title: 'Groceries', amount: 250, category: 'Groceries' },
];

export const QuickExpenseModal: React.FC<QuickExpenseModalProps> = ({
  open,
  onClose,
  onSave,
  safeToSpendToday,
  existingTransactions = [],
}) => {
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food & Dining');
  const [incomeSource, setIncomeSource] = useState<IncomeSource>('Internship stipend');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [isoDate, setIsoDate] = useState<string>(getIsoToday());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [duplicateMatch, setDuplicateMatch] = useState<Transaction | null>(null);
  const [pendingTx, setPendingTx] = useState<Transaction | null>(null);

  if (!open) return null;

  const parsedAmount = Number(amount);
  const projectedLeft =
    txType === 'expense' && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? safeToSpendToday - Math.round(parsedAmount)
      : safeToSpendToday;

  const resetForm = () => {
    setTitle('');
    setAmount('');
    setCategory('Food & Dining');
    setIncomeSource('Internship stipend');
    setPaymentMethod('UPI');
    setIsoDate(getIsoToday());
    setNote('');
    setError('');
    setDuplicateMatch(null);
    setPendingTx(null);
  };

  const commitSave = (tx: Transaction) => {
    onSave(tx);
    resetForm();
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid rupee amount greater than ₹0.');
      return;
    }

    const cleanTitle =
      title.trim() || (txType === 'income' ? incomeSource : `${category} expense`);
    const dateLabel = formatDateLabelFromIso(isoDate);

    const newTx: Transaction = {
      id: `tx-m-${Date.now()}`,
      title: cleanTitle,
      category: txType === 'income' ? 'Other' : category,
      amount: numericAmount,
      type: txType,
      paymentMethod,
      dateLabel,
      timeLabel: currentTimeLabel(),
      isoDate,
      note: note.trim() || undefined,
      source: 'manual',
      status: 'confirmed',
      incomeSource: txType === 'income' ? incomeSource : undefined,
      createdAtMs: Date.now(),
    };

    const dup = findDuplicateTransaction(
      {
        type: txType,
        amount: numericAmount,
        title: cleanTitle,
        category: newTx.category,
        dateLabel,
        isoDate,
      },
      existingTransactions
    );

    if (dup) {
      setDuplicateMatch(dup);
      setPendingTx(newTx);
      return;
    }

    commitSave(newTx);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-log-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="quick-log-title"
              className="font-display text-[20px] font-bold text-[#123D32] tracking-tight"
            >
              {txType === 'income' ? 'Record Income' : 'Add Expense'}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#52605A]">
              {txType === 'income'
                ? 'Track salary, internship stipend, allowance, or freelance pay.'
                : 'Keep cash, UPI, and card spends accurately organized.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Duplicate confirmation view */}
        {duplicateMatch && pendingTx ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl bg-[#FEF7E7] border border-[#F3D79B] p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-[#7C5208] shrink-0 mt-0.5" />
              <div>
                <p className="font-display text-[15.5px] font-bold text-[#4E3303]">
                  Similar entry already recorded
                </p>
                <p className="mt-1 text-[13px] text-[#7C5208] leading-relaxed">
                  This looks similar to an expense you already recorded. Is this a new transaction?
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-3.5 text-[13px] tabular-nums">
              <span className="text-[#52605A]">Existing: </span>
              <strong className="font-semibold text-[#202B27]">
                {duplicateMatch.title} · {formatINR(duplicateMatch.amount)} ·{' '}
                {duplicateMatch.dateLabel}
              </strong>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => commitSave(pendingTx)}
                className="w-full min-h-[46px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
              >
                Yes, Save New {txType === 'income' ? 'Income' : 'Expense'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateMatch(null);
                  setPendingTx(null);
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
              >
                No, Keep Existing Transaction
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Expense vs Income switch */}
            <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EDF1EE]">
              {(['expense', 'income'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setTxType(mode);
                    setError('');
                  }}
                  className={`min-h-[38px] rounded-lg text-[13.5px] font-semibold transition-colors ${
                    txType === mode
                      ? mode === 'income'
                        ? 'bg-white text-[#16A36A] shadow-xs'
                        : 'bg-white text-[#123D32] shadow-xs'
                      : 'text-[#52605A] hover:text-[#202B27]'
                  }`}
                >
                  {mode === 'expense' ? 'Expense' : 'Income'}
                </button>
              ))}
            </div>

            {txType === 'expense' && (
              <div className="mt-3 flex flex-wrap gap-2">
                {EXPENSE_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => {
                      setTitle(preset.title);
                      setAmount(String(preset.amount));
                      setCategory(preset.category);
                      setError('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#F3F6F4] hover:bg-[#E8F5EE] text-[12px] font-medium text-[#123D32] transition-colors tabular-nums"
                  >
                    {preset.title} · ₹{preset.amount}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="ql-amount" className="block text-[13px] font-semibold text-[#202B27]">
                  Amount (₹)
                </label>
                <div className="mt-1.5 relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] font-semibold text-[#52605A]">
                    ₹
                  </span>
                  <input
                    id="ql-amount"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    placeholder="0"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setError('');
                    }}
                    className="w-full min-h-[48px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] pl-9 pr-4 text-[20px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] focus:bg-white outline-none"
                    autoFocus
                  />
                </div>
                {txType === 'expense' && (
                  <p className="mt-1.5 text-[12px] text-[#52605A] tabular-nums">
                    Safe-to-Spend after this:{' '}
                    <span
                      className={`font-semibold ${
                        projectedLeft < 0 ? 'text-[#7C5208]' : 'text-[#16A36A]'
                      }`}
                    >
                      {formatINR(projectedLeft)}
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="ql-title" className="block text-[13px] font-semibold text-[#202B27]">
                  {txType === 'income' ? 'Description' : 'Expense description'}
                </label>
                <input
                  id="ql-title"
                  type="text"
                  placeholder={
                    txType === 'income'
                      ? 'e.g., May internship stipend, Freelance logo'
                      : 'e.g., Lunch, Metro ticket, Textbooks'
                  }
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[14px] text-[#202B27] focus:border-[#16A36A] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ql-cat" className="block text-[13px] font-semibold text-[#202B27]">
                    {txType === 'income' ? 'Income source' : 'Category'}
                  </label>
                  {txType === 'income' ? (
                    <select
                      id="ql-cat"
                      value={incomeSource}
                      onChange={(e) => setIncomeSource(e.target.value as IncomeSource)}
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13.5px] text-[#202B27] focus:border-[#16A36A] outline-none"
                    >
                      {INCOME_SOURCES.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      id="ql-cat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                      className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13.5px] text-[#202B27] focus:border-[#16A36A] outline-none"
                    >
                      {CANONICAL_EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label htmlFor="ql-date" className="block text-[13px] font-semibold text-[#202B27]">
                    Date
                  </label>
                  <input
                    id="ql-date"
                    type="date"
                    value={isoDate}
                    onChange={(e) => setIsoDate(e.target.value)}
                    className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13.5px] text-[#202B27] focus:border-[#16A36A] outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="block text-[13px] font-semibold text-[#202B27]">
                  Payment method
                </span>
                <div className="mt-1.5 grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F1F5F2] min-h-[42px]">
                  {(['UPI', 'Cash', 'Card', 'Bank'] as PaymentMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`rounded-lg text-[12.5px] font-medium transition-colors ${
                        paymentMethod === method
                          ? 'bg-white text-[#123D32] shadow-xs'
                          : 'text-[#52605A] hover:text-[#202B27]'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="ql-note" className="block text-[13px] font-semibold text-[#202B27]">
                  Notes <span className="font-normal text-[#7B8781]">(optional)</span>
                </label>
                <input
                  id="ql-note"
                  type="text"
                  placeholder="Any helpful context..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1.5 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[13.5px] text-[#202B27] focus:border-[#16A36A] outline-none"
                />
              </div>

              {error && (
                <p className="text-[13px] text-[#A63A31]" role="alert">
                  {error}
                </p>
              )}

              <div className="pt-1 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[46px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`min-h-[46px] flex-1 px-6 rounded-xl text-[14px] font-semibold text-white transition-colors ${
                    txType === 'income'
                      ? 'bg-[#16A36A] hover:bg-[#117D51]'
                      : 'bg-[#123D32] hover:bg-[#0C2B23]'
                  }`}
                >
                  {txType === 'income' ? 'Save Income' : 'Save Expense'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
