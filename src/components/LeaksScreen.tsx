import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Info,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import { LeakKind, LeakStatus, RecurringLeak } from '../types/finance';
import { formatINR } from '../utils/format';
import { EmptyState, SurfaceCard } from './ui/Primitives';

interface LeaksScreenProps {
  leaks: RecurringLeak[];
  onTogglePausedByUser: (id: string) => void;
  onAddLeak?: (leak: Omit<RecurringLeak, 'id'>) => void;
  onUpdateLeak?: (leak: RecurringLeak) => void;
  onDeleteLeak?: (id: string) => void;
}

const monthlyEquivalent = (item: RecurringLeak): number =>
  item.cadence === 'Annual' ? Math.round(item.amount / 12) : item.amount;

const annualEquivalent = (item: RecurringLeak): number =>
  item.cadence === 'Annual' ? item.amount : item.amount * 12;

function buildDefaultCancelSteps(name: string, kind: LeakKind): string[] {
  if (kind === 'Credit Card') {
    return [
      `Pay the full statement amount for ${name} via UPI or NetBanking before the due date.`,
      'Check the itemized statement for any small annual or SMS charges.',
      'Avoid enabling Auto-Debit Minimum Due; choose Total Amount Due instead.',
    ];
  }
  return [
    `Open the ${name} app or website and sign in to your account.`,
    'Go to Account / Billing / Subscription settings and select Cancel or Pause.',
    'If paid via UPI AutoPay, open PhonePe, Google Pay, or Paytm > AutoPay to revoke the mandate.',
  ];
}

type FilterKey = 'all' | 'unused' | 'upi' | 'card';

const STATUS_DISPLAY: Record<
  RecurringLeak['status'],
  { label: string; colorClass: string }
> = {
  unused: { label: 'Unused warning', colorClass: 'text-[#7C5208]' },
  review: { label: 'Worth reviewing', colorClass: 'text-[#7C5208]' },
  active: { label: 'Active & used', colorClass: 'text-[#16A36A]' },
  paused_by_user: { label: 'Marked paused', colorClass: 'text-[#52605A]' },
};

export const LeaksScreen: React.FC<LeaksScreenProps> = ({
  leaks,
  onTogglePausedByUser,
  onAddLeak,
  onUpdateLeak,
  onDeleteLeak,
}) => {
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedLeak, setSelectedLeak] = useState<RecurringLeak | null>(null);
  const [editingLeak, setEditingLeak] = useState<RecurringLeak | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const [nameInput, setNameInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [cadenceInput, setCadenceInput] = useState<'Monthly' | 'Annual'>('Monthly');
  const [kindInput, setKindInput] = useState<LeakKind>('Subscription');
  const [nextDebitInput, setNextDebitInput] = useState('');
  const [providerInput, setProviderInput] = useState('');
  const [statusInput, setStatusInput] = useState<LeakStatus>('active');
  const [formError, setFormError] = useState('');

  const openCreateForm = () => {
    setEditingLeak(null);
    setNameInput('');
    setAmountInput('');
    setCadenceInput('Monthly');
    setKindInput('Subscription');
    setNextDebitInput('');
    setProviderInput('');
    setStatusInput('active');
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (item: RecurringLeak) => {
    setSelectedLeak(null);
    setEditingLeak(item);
    setNameInput(item.name);
    setAmountInput(String(item.amount));
    setCadenceInput(item.cadence);
    setKindInput(item.kind);
    setNextDebitInput(item.nextDebitLabel);
    setProviderInput(item.upiHandleOrProvider);
    setStatusInput(item.status);
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const parsedAmount = Math.round(Number(amountInput));
    if (!cleanName) {
      setFormError('Please enter a service or payment name.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid positive amount in ₹.');
      return;
    }

    if (editingLeak && onUpdateLeak) {
      onUpdateLeak({
        ...editingLeak,
        name: cleanName,
        amount: parsedAmount,
        cadence: cadenceInput,
        kind: kindInput,
        nextDebitLabel: nextDebitInput.trim() || 'Check provider app',
        upiHandleOrProvider: providerInput.trim() || 'Added manually',
        status: statusInput,
      });
    } else if (!editingLeak && onAddLeak) {
      onAddLeak({
        name: cleanName,
        amount: parsedAmount,
        cadence: cadenceInput,
        kind: kindInput,
        nextDebitLabel: nextDebitInput.trim() || 'Check provider app',
        lastUsedLabel: 'Added manually',
        status: statusInput,
        upiHandleOrProvider: providerInput.trim() || 'Added manually',
        cancelSteps: buildDefaultCancelSteps(cleanName, kindInput),
        note: 'Tracked manually — PennyWise does not auto-detect or auto-cancel mandates.',
      });
    }
    setFormOpen(false);
    setEditingLeak(null);
  };

  const recurringSubs = leaks.filter(
    (l) => l.kind !== 'Credit Card' && l.status !== 'paused_by_user'
  );
  const monthlyRecurringTotal = recurringSubs.reduce((sum, l) => sum + monthlyEquivalent(l), 0);
  const unusedItems = leaks.filter((l) => l.status === 'unused');
  const unusedMonthly = unusedItems.reduce((sum, l) => sum + monthlyEquivalent(l), 0);
  const pausedSavedMonthly = leaks
    .filter((l) => l.status === 'paused_by_user' && l.kind !== 'Credit Card')
    .reduce((sum, l) => sum + monthlyEquivalent(l), 0);

  const filtered = leaks.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'unused') return item.status === 'unused' || item.status === 'review';
    if (filter === 'upi') return item.kind === 'UPI AutoPay';
    if (filter === 'card') return item.kind === 'Credit Card';
    return true;
  });

  // Sort unused first, then review, then active, then paused
  const sorted = [...filtered].sort((a, b) => {
    const rank = { unused: 0, review: 1, active: 2, paused_by_user: 3 };
    return rank[a.status] - rank[b.status];
  });

  const activeGuideLeak = selectedLeak
    ? leaks.find((l) => l.id === selectedLeak.id) || selectedLeak
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-[13px] font-medium text-[#52605A]">
          Subscriptions, UPI AutoPay mandates &amp; card reminders
        </p>
        <h1 className="mt-1 font-display text-[26px] sm:text-[30px] font-bold tracking-tight text-[#123D32] leading-tight">
          Stop quiet money leaks
        </h1>
      </div>

      {/* Overview Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SurfaceCard className="p-5 bg-[#123D32] text-white border-[#123D32]">
          <p className="text-[12px] font-medium text-[#B8DFCE]">Active monthly recurring</p>
          <p className="mt-1.5 font-display text-[30px] font-bold tracking-tight tabular-nums leading-none">
            {formatINR(monthlyRecurringTotal)}
          </p>
          <p className="mt-2 text-[12px] text-[#D7EAE1] tabular-nums">
            {formatINR(monthlyRecurringTotal * 12)} per year across {recurringSubs.length} plans
          </p>
        </SurfaceCard>

        <SurfaceCard
          className={`p-5 ${
            unusedItems.length > 0 ? 'bg-[#FEF7E7] border-[#F3D79B]' : 'bg-[#E8F5EE] border-[#CFE6D8]'
          }`}
        >
          <p
            className={`text-[12px] font-medium ${
              unusedItems.length > 0 ? 'text-[#7C5208]' : 'text-[#123D32]'
            }`}
          >
            Unused subscriptions flagged
          </p>
          <p
            className={`mt-1.5 font-display text-[30px] font-bold tracking-tight tabular-nums leading-none ${
              unusedItems.length > 0 ? 'text-[#7C5208]' : 'text-[#123D32]'
            }`}
          >
            {formatINR(unusedMonthly)}/mo
          </p>
          <p
            className={`mt-2 text-[12px] tabular-nums ${
              unusedItems.length > 0 ? 'text-[#7C5208]/90' : 'text-[#355A4D]'
            }`}
          >
            {unusedItems.length > 0
              ? `${unusedItems.length} plans unused 5+ weeks · ${formatINR(unusedMonthly * 12)}/yr`
              : 'Great job — no unused subscriptions right now'}
          </p>
        </SurfaceCard>

        <SurfaceCard className="p-5">
          <p className="text-[12px] font-medium text-[#52605A]">Saved by pausing</p>
          <p className="mt-1.5 font-display text-[30px] font-bold tracking-tight tabular-nums leading-none text-[#16A36A]">
            {formatINR(pausedSavedMonthly)}/mo
          </p>
          <p className="mt-2 text-[12px] text-[#52605A] tabular-nums">
            {pausedSavedMonthly > 0
              ? `${formatINR(pausedSavedMonthly * 12)} redirected per year`
              : 'Mark any cancelled mandate to track savings'}
          </p>
        </SurfaceCard>
      </div>

      {/* Honest Transparency Notice */}
      <div className="rounded-xl bg-[#F3F6F4] border border-[#E2E8E3] px-4 py-3 flex items-start gap-3">
        <Info className="h-4 w-4 text-[#123D32] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-[13px] text-[#52605A] leading-relaxed">
          PennyWise never claims to cancel bank mandates automatically. Tap{' '}
          <strong className="font-semibold text-[#202B27]">Pause / Cancel Guide</strong> on any
          item for exact steps inside PhonePe, Google Pay, Paytm, or your bank app.
        </p>
      </div>

      {/* Interactive Filter Bar + Add */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#EDF1EE] w-fit"
          role="tablist"
          aria-label="Filter recurring payments"
        >
          {(
            [
              { id: 'all', label: `All (${leaks.length})` },
              {
                id: 'unused',
                label: `Needs review (${
                  leaks.filter((l) => l.status === 'unused' || l.status === 'review').length
                })`,
              },
              {
                id: 'upi',
                label: `UPI AutoPay (${leaks.filter((l) => l.kind === 'UPI AutoPay').length})`,
              },
              {
                id: 'card',
                label: `Credit Card (${leaks.filter((l) => l.kind === 'Credit Card').length})`,
              },
            ] as { id: FilterKey; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                filter === tab.id
                  ? 'bg-white text-[#123D32] shadow-xs'
                  : 'text-[#52605A] hover:text-[#202B27]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {onAddLeak && (
          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#123D32] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0C2B23] transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add recurring payment
          </button>
        )}
      </div>

      {/* Subscription & Mandate List */}
      <SurfaceCard className="overflow-hidden">
        {sorted.length === 0 ? (
          <EmptyState
            title="Nothing in this category"
            description="Switch back to All to monitor every active subscription, UPI AutoPay mandate, and card reminder."
            actionLabel="View all payments"
            onAction={() => setFilter('all')}
          />
        ) : (
          <div className="divide-y divide-[#ECF0ED]">
            {sorted.map((item) => {
              const statusMeta = STATUS_DISPLAY[item.status];
              const isPaused = item.status === 'paused_by_user';
              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAFBF9] transition-colors"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${
                        item.status === 'unused'
                          ? 'bg-[#FEF7E7] text-[#7C5208]'
                          : isPaused
                            ? 'bg-[#F1F5F2] text-[#7B8781]'
                            : 'bg-[#E8F5EE] text-[#123D32]'
                      }`}
                    >
                      {item.status === 'unused' ? (
                        <AlertTriangle className="h-5 w-5" />
                      ) : item.kind === 'Credit Card' ? (
                        <CreditCard className="h-5 w-5" />
                      ) : isPaused ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        <Repeat className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <h2
                          className={`font-display text-[16px] font-semibold ${
                            isPaused ? 'text-[#7B8781] line-through' : 'text-[#202B27]'
                          }`}
                        >
                          {item.name}
                        </h2>
                        <span className={`text-[12px] font-semibold ${statusMeta.colorClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-[#52605A]">
                        Next payment: <strong className="font-medium text-[#202B27]">{item.nextDebitLabel}</strong>
                        <span aria-hidden="true"> · </span>
                        {item.lastUsedLabel}
                      </p>
                      <p className="mt-1 text-[12px] text-[#7B8781]">
                        {item.kind}
                        <span aria-hidden="true"> · </span>
                        {item.upiHandleOrProvider}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-14 sm:pl-0">
                    <div className="sm:text-right">
                      <p
                        className={`font-display text-[18px] font-bold tabular-nums ${
                          isPaused ? 'text-[#7B8781]' : 'text-[#123D32]'
                        }`}
                      >
                        {formatINR(item.amount)}
                      </p>
                      <p className="text-[11px] text-[#52605A] tabular-nums">
                        {item.kind === 'Credit Card'
                          ? 'Statement due'
                          : item.cadence === 'Annual'
                            ? `${formatINR(monthlyEquivalent(item))}/mo eq.`
                            : `${formatINR(annualEquivalent(item))}/yr`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedLeak(item)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#DCE3DE] bg-white text-[13px] font-medium text-[#123D32] hover:bg-[#E8F5EE] hover:border-[#BFE3CE] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      {item.kind === 'Credit Card' ? 'Payment guide' : 'Pause / Cancel Guide'}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      {/* Pause / Cancellation Guide Modal */}
      {activeGuideLeak && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leak-guide-title"
          onClick={() => setSelectedLeak(null)}
        >
          <div
            className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold text-[#52605A]">
                  {activeGuideLeak.kind} · Step-by-step guide
                </p>
                <h2
                  id="leak-guide-title"
                  className="mt-1 font-display text-[21px] font-bold text-[#123D32]"
                >
                  {activeGuideLeak.name} — {formatINR(activeGuideLeak.amount)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeak(null)}
                aria-label="Close guide"
                className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-[13.5px] text-[#52605A] leading-relaxed">
              {activeGuideLeak.note}
            </p>

            <div className="mt-4 rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4">
              <p className="text-[12px] font-semibold text-[#123D32] mb-2.5">
                How to handle this directly in your app
              </p>
              <ol className="space-y-2.5 text-[13.5px] text-[#202B27] list-decimal list-inside leading-relaxed">
                {activeGuideLeak.cancelSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <p className="mt-3 text-[12px] text-[#7B8781]">
              Provider: {activeGuideLeak.upiHandleOrProvider}. You always remain in full control of
              your UPI mandates and cards.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                {onUpdateLeak && (
                  <button
                    type="button"
                    onClick={() => openEditForm(activeGuideLeak)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-[#DCE3DE] text-[13px] font-medium text-[#123D32] hover:bg-[#F3F6F4] inline-flex items-center gap-1.5"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                )}
                {onDeleteLeak && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteLeak(activeGuideLeak.id);
                      setSelectedLeak(null);
                    }}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-[#F3C8C5] text-[13px] font-medium text-[#9B2C2C] hover:bg-[#FDF2F2] inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedLeak(null)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onTogglePausedByUser(activeGuideLeak.id);
                    setSelectedLeak(null);
                  }}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#123D32] text-[14px] font-medium text-white hover:bg-[#0C2B23] transition-colors"
                >
                  {activeGuideLeak.status === 'paused_by_user'
                    ? 'Mark active again'
                    : activeGuideLeak.kind === 'Credit Card'
                      ? 'Mark bill handled'
                      : 'I paused this myself'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Recurring Payment Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leak-form-title"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="mx-auto mb-1 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-medium text-[#52605A]">Manual tracking</p>
                <h2
                  id="leak-form-title"
                  className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]"
                >
                  {editingLeak ? 'Edit recurring payment' : 'Add recurring payment'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close form"
                className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {formError && (
              <p className="rounded-xl bg-[#FDF2F2] border border-[#F3C8C5] px-3 py-2 text-[13px] text-[#9B2C2C]">
                {formError}
              </p>
            )}

            <div>
              <label htmlFor="leak-name" className="block text-[13px] font-medium text-[#202B27] mb-1">
                Service or card name
              </label>
              <input
                id="leak-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Spotify, Gym Pass, Cloud Storage"
                className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] text-[#202B27] focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="leak-amount" className="block text-[13px] font-medium text-[#202B27] mb-1">
                  Amount (₹)
                </label>
                <input
                  id="leak-amount"
                  type="number"
                  min={1}
                  step="1"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="499"
                  className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] text-[#202B27] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
                />
              </div>
              <div>
                <label htmlFor="leak-cadence" className="block text-[13px] font-medium text-[#202B27] mb-1">
                  Billing cycle
                </label>
                <select
                  id="leak-cadence"
                  value={cadenceInput}
                  onChange={(e) => setCadenceInput(e.target.value as 'Monthly' | 'Annual')}
                  className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[14px] text-[#202B27] focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Annual">Annual</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="leak-kind" className="block text-[13px] font-medium text-[#202B27] mb-1">
                  Type
                </label>
                <select
                  id="leak-kind"
                  value={kindInput}
                  onChange={(e) => setKindInput(e.target.value as LeakKind)}
                  className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[14px] text-[#202B27] focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
                >
                  <option value="Subscription">Subscription</option>
                  <option value="UPI AutoPay">UPI AutoPay</option>
                  <option value="Credit Card">Credit Card</option>
                </select>
              </div>
              <div>
                <label htmlFor="leak-status" className="block text-[13px] font-medium text-[#202B27] mb-1">
                  Status
                </label>
                <select
                  id="leak-status"
                  value={statusInput}
                  onChange={(e) => setStatusInput(e.target.value as LeakStatus)}
                  className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[14px] text-[#202B27] focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
                >
                  <option value="active">Active &amp; used</option>
                  <option value="review">Worth reviewing</option>
                  <option value="unused">Unused warning</option>
                  <option value="paused_by_user">Marked paused</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="leak-next-date" className="block text-[13px] font-medium text-[#202B27] mb-1">
                Next payment date (optional)
              </label>
              <input
                id="leak-next-date"
                type="text"
                value={nextDebitInput}
                onChange={(e) => setNextDebitInput(e.target.value)}
                placeholder="e.g., 15 Jan"
                className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] text-[#202B27] focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
              />
            </div>

            <div>
              <label htmlFor="leak-provider" className="block text-[13px] font-medium text-[#202B27] mb-1">
                App or payment source (optional)
              </label>
              <input
                id="leak-provider"
                type="text"
                value={providerInput}
                onChange={(e) => setProviderInput(e.target.value)}
                placeholder="e.g., PhonePe AutoPay, Debit Card"
                className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] text-[#202B27] focus:outline-none focus:ring-2 focus:ring-[#16A36A]/35 focus:border-[#16A36A]"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#123D32] text-[14px] font-semibold text-white hover:bg-[#0C2B23] transition-colors"
              >
                {editingLeak ? 'Save changes' : 'Add payment'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
