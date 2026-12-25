import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExpenseCategory,
  IncomeSource,
  PaymentMethod,
  Transaction,
} from '../types/finance';
import { formatINR, formatINRSigned } from '../utils/format';
import {
  CANONICAL_EXPENSE_CATEGORIES,
  formatDateLabelFromIso,
  getIsoToday,
  INCOME_SOURCES,
  isTransactionInPeriod,
  normalizeCategory,
} from '../utils/expenseEngine';
import { CategoryIcon, EmptyState } from './ui/Primitives';

interface TransactionHistoryModalProps {
  open: boolean;
  onClose: () => void;
  transactions: Transaction[];
  onOpenQuickLog: () => void;
  onUpdateTransaction?: (tx: Transaction) => void;
  onDeleteTransaction?: (id: string) => void;
}

export const TransactionHistoryModal: React.FC<TransactionHistoryModalProps> = ({
  open,
  onClose,
  transactions,
  onOpenQuickLog,
  onUpdateTransaction,
  onDeleteTransaction,
}) => {
  const [search, setSearch] = useState('');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'saving'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');

  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Edit state
  const [editTitle, setEditTitle] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState<ExpenseCategory>('Food & Dining');
  const [editIncomeSource, setEditIncomeSource] = useState<IncomeSource>('Other income');
  const [editMethod, setEditMethod] = useState<PaymentMethod>('UPI');
  const [editDate, setEditDate] = useState(getIsoToday());
  const [editNote, setEditNote] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (!isTransactionInPeriod(tx, periodFilter)) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      const normCat = normalizeCategory(tx.category);
      if (categoryFilter !== 'all' && normCat !== categoryFilter) return false;
      if (!q) return true;
      return (
        tx.title.toLowerCase().includes(q) ||
        normCat.toLowerCase().includes(q) ||
        tx.paymentMethod.toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, search, periodFilter, typeFilter, categoryFilter]);

  const totalExpenses = filtered
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalIncome = filtered
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);

  if (!open) return null;

  const openDetails = (tx: Transaction) => {
    setSelectedTx(tx);
    setEditTitle(tx.title);
    setEditAmount(String(tx.amount));
    setEditCategory(normalizeCategory(tx.category));
    setEditIncomeSource(tx.incomeSource || 'Other income');
    setEditMethod(tx.paymentMethod);
    setEditDate(tx.isoDate || getIsoToday());
    setEditNote(tx.note || '');
    setIsEditing(false);
    setConfirmDelete(false);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx || !onUpdateTransaction) return;
    const numeric = Math.round(Number(editAmount));
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    const updated: Transaction = {
      ...selectedTx,
      title: editTitle.trim() || selectedTx.title,
      amount: numeric,
      category: selectedTx.type === 'income' ? 'Other' : editCategory,
      incomeSource: selectedTx.type === 'income' ? editIncomeSource : undefined,
      paymentMethod: editMethod,
      isoDate: editDate,
      dateLabel: formatDateLabelFromIso(editDate),
      note: editNote.trim() || undefined,
    };
    onUpdateTransaction(updated);
    setSelectedTx(updated);
    setIsEditing(false);
  };

  const handleConfirmDelete = () => {
    if (!selectedTx || !onDeleteTransaction) return;
    onDeleteTransaction(selectedTx.id);
    setConfirmDelete(false);
    setSelectedTx(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-history-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />

        {/* Detail / Edit / Delete Sub-view */}
        {selectedTx ? (
          <div className="space-y-4 overflow-y-auto">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedTx(null);
                  setIsEditing(false);
                  setConfirmDelete(false);
                }}
                className="min-h-[38px] px-2 -ml-2 rounded-xl inline-flex items-center gap-1 text-[13.5px] font-medium text-[#123D32] hover:bg-[#E8F5EE]"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to history
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="h-9 w-9 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmDelete ? (
              <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-5 space-y-4">
                <div>
                  <h3 className="font-display text-[18px] font-bold text-[#9A3412]">
                    Delete this transaction?
                  </h3>
                  <p className="mt-1 text-[13.5px] text-[#7F1D1D] leading-relaxed">
                    Removing <strong>{selectedTx.title}</strong> ({formatINR(selectedTx.amount)})
                    will recalculate your monthly spending and Safe-to-Spend guide.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] flex-1 rounded-xl border border-[#DCE3DE] bg-white text-[14px] font-medium text-[#202B27]"
                  >
                    Keep Transaction
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    className="min-h-[44px] flex-1 rounded-xl bg-[#A63A31] text-white text-[14px] font-semibold hover:bg-[#8E2F27]"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ) : isEditing ? (
              <form onSubmit={handleSaveEdit} className="space-y-3.5">
                <h3 className="font-display text-[19px] font-bold text-[#123D32]">
                  Edit Transaction
                </h3>
                <div>
                  <label htmlFor="ed-amt" className="block text-[12.5px] font-medium text-[#202B27]">
                    Amount (₹)
                  </label>
                  <input
                    id="ed-amt"
                    type="number"
                    min={1}
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-3.5 text-[18px] font-bold tabular-nums text-[#123D32]"
                  />
                </div>
                <div>
                  <label htmlFor="ed-title" className="block text-[12.5px] font-medium text-[#202B27]">
                    Description
                  </label>
                  <input
                    id="ed-title"
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ed-cat" className="block text-[12.5px] font-medium text-[#202B27]">
                      {selectedTx.type === 'income' ? 'Source' : 'Category'}
                    </label>
                    {selectedTx.type === 'income' ? (
                      <select
                        id="ed-cat"
                        value={editIncomeSource}
                        onChange={(e) => setEditIncomeSource(e.target.value as IncomeSource)}
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13px]"
                      >
                        {INCOME_SOURCES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        id="ed-cat"
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as ExpenseCategory)}
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13px]"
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
                    <label htmlFor="ed-pay" className="block text-[12.5px] font-medium text-[#202B27]">
                      Method
                    </label>
                    <select
                      id="ed-pay"
                      value={editMethod}
                      onChange={(e) => setEditMethod(e.target.value as PaymentMethod)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13px]"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank">Bank</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ed-date" className="block text-[12.5px] font-medium text-[#202B27]">
                      Date
                    </label>
                    <input
                      id="ed-date"
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] px-2.5 text-[13px]"
                    />
                  </div>
                  <div>
                    <label htmlFor="ed-note" className="block text-[12.5px] font-medium text-[#202B27]">
                      Note
                    </label>
                    <input
                      id="ed-note"
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] px-3 text-[13px]"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#52605A]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] flex-1 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#F8FAF7] border border-[#E2E8E3] p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[12px] font-semibold text-[#16A36A] capitalize">
                        {selectedTx.type}
                        {selectedTx.source ? ` · ${selectedTx.source}` : ''}
                      </p>
                      <h3 className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]">
                        {selectedTx.title}
                      </h3>
                    </div>
                    <span
                      className={`font-display text-[26px] font-bold tabular-nums ${
                        selectedTx.type === 'income' ? 'text-[#16A36A]' : 'text-[#123D32]'
                      }`}
                    >
                      {formatINRSigned(selectedTx.amount, selectedTx.type)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#E6ECE8] text-[13px]">
                    <div>
                      <span className="text-[#52605A]">
                        {selectedTx.type === 'income' ? 'Source' : 'Category'}
                      </span>
                      <p className="font-semibold text-[#202B27]">
                        {selectedTx.type === 'income'
                          ? selectedTx.incomeSource || 'Income'
                          : normalizeCategory(selectedTx.category)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#52605A]">Payment Method</span>
                      <p className="font-semibold text-[#202B27]">{selectedTx.paymentMethod}</p>
                    </div>
                    <div>
                      <span className="text-[#52605A]">Date</span>
                      <p className="font-semibold text-[#202B27]">
                        {selectedTx.dateLabel} · {selectedTx.timeLabel}
                      </p>
                    </div>
                    {selectedTx.note && (
                      <div className="col-span-2">
                        <span className="text-[#52605A]">Note</span>
                        <p className="font-medium text-[#202B27]">{selectedTx.note}</p>
                      </div>
                    )}
                  </div>
                </div>

                {(onUpdateTransaction || onDeleteTransaction) && (
                  <div className="flex items-center gap-2.5">
                    {onUpdateTransaction && (
                      <button
                        type="button"
                        onClick={() => setIsEditing(true)}
                        className="min-h-[44px] flex-1 rounded-xl border border-[#DCE3DE] bg-white text-[14px] font-semibold text-[#123D32] hover:bg-[#F3F6F4] inline-flex items-center justify-center gap-2"
                      >
                        <Pencil className="h-4 w-4" />
                        Edit
                      </button>
                    )}
                    {onDeleteTransaction && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="min-h-[44px] flex-1 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[14px] font-semibold text-[#A63A31] hover:bg-[#FEE2E2] inline-flex items-center justify-center gap-2"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* List View */
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="tx-history-title"
                  className="font-display text-[20px] font-bold text-[#123D32]"
                >
                  Transaction History
                </h2>
                <p className="mt-0.5 text-[12.5px] text-[#52605A] tabular-nums">
                  {filtered.length} entries · Spent {formatINR(totalExpenses)}
                  {totalIncome > 0 && ` · Received ${formatINR(totalIncome)}`}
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

            <div className="mt-4 space-y-2.5">
              {/* Search */}
              <div className="relative">
                <Search
                  className="h-4 w-4 text-[#7B8781] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search lunch, UPI, stipend, groceries..."
                  className="w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] pl-10 pr-3.5 text-[13.5px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
                />
              </div>

              {/* Period filter */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDF1EE] overflow-x-auto">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'today', label: 'Today' },
                    { id: 'week', label: 'This week' },
                    { id: 'month', label: 'This month' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriodFilter(opt.id)}
                    className={`flex-1 min-w-[70px] px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors whitespace-nowrap ${
                      periodFilter === opt.id
                        ? 'bg-white text-[#123D32] shadow-xs'
                        : 'text-[#52605A] hover:text-[#202B27]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Type + Category */}
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter by type"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'all' | 'expense' | 'income' | 'saving')
                  }
                  className="flex-1 min-h-[38px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[12.5px] font-medium text-[#202B27]"
                >
                  <option value="all">All types</option>
                  <option value="expense">Expenses only</option>
                  <option value="income">Income only</option>
                  <option value="saving">Savings only</option>
                </select>

                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as 'all' | ExpenseCategory)}
                  className="flex-1 min-h-[38px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[12.5px] font-medium text-[#202B27]"
                >
                  <option value="all">All categories</option>
                  {CANONICAL_EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3 divide-y divide-[#ECF0ED] overflow-y-auto flex-1">
              {filtered.length === 0 ? (
                <EmptyState
                  title="No matching transactions"
                  description="Try clearing filters or record your first expense or income entry."
                  actionLabel="Add entry"
                  onAction={() => {
                    onClose();
                    onOpenQuickLog();
                  }}
                />
              ) : (
                filtered.map((tx) => {
                  const normCat = normalizeCategory(tx.category);
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => openDetails(tx)}
                      className="w-full py-3.5 px-1 -mx-1 rounded-xl hover:bg-[#F8FAF7] transition-colors flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                            tx.type === 'income' || tx.type === 'saving'
                              ? 'bg-[#E8F5EE] text-[#16A36A]'
                              : 'bg-[#F3F6F4] text-[#123D32]'
                          }`}
                        >
                          <CategoryIcon category={normCat} className="h-[18px] w-[18px]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-[#202B27] truncate">
                            {tx.title}
                          </p>
                          <p className="text-[12px] text-[#52605A] truncate">
                            {tx.type === 'income'
                              ? tx.incomeSource || 'Income'
                              : normCat}
                            <span aria-hidden="true"> · </span>
                            {tx.dateLabel}
                            <span aria-hidden="true"> · </span>
                            {tx.paymentMethod}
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
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
