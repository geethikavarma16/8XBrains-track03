import React, { useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { SavingsGoal } from '../../types/finance';
import { clampPercent, formatINR } from '../../utils/format';
import { ConfirmDialog, ProgressBar, SurfaceCard } from '../ui/Primitives';

interface VaultGoalsViewProps {
  goals: SavingsGoal[];
  initialBucketFilter?: 'all' | SavingsGoal['tier'];
  onBack: () => void;
  onAddContribution: (goalId: string, amount: number) => void;
  onCreateGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (goalId: string) => void;
}

export const VaultGoalsView: React.FC<VaultGoalsViewProps> = ({
  goals,
  initialBucketFilter = 'all',
  onBack,
  onAddContribution,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
}) => {
  const [bucketFilter, setBucketFilter] = useState<'all' | SavingsGoal['tier']>(initialBucketFilter);
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [addMoneyGoal, setAddMoneyGoal] = useState<SavingsGoal | null>(null);
  const [deleteGoalTarget, setDeleteGoalTarget] = useState<SavingsGoal | null>(null);

  // Add money draft
  const [addAmount, setAddAmount] = useState('500');

  // Create/Edit goal draft
  const [name, setName] = useState('');
  const [tier, setTier] = useState<SavingsGoal['tier']>('3–5 Year Goals');
  const [targetAmt, setTargetAmt] = useState('');
  const [targetDate, setTargetDate] = useState('2027-12-01');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const visibleGoals =
    bucketFilter === 'all' ? goals : goals.filter((g) => g.tier === bucketFilter);

  const openCreateModal = () => {
    setEditingGoal(null);
    setName('');
    setTier(bucketFilter === 'all' ? '3–5 Year Goals' : bucketFilter);
    setTargetAmt('');
    setTargetDate('2027-12-01');
    setDescription('');
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (goal: SavingsGoal) => {
    setEditingGoal(goal);
    setName(goal.title);
    setTier(goal.tier);
    setTargetAmt(String(goal.target));
    setTargetDate(goal.targetDate || '2027-12-01');
    setDescription(goal.description || '');
    setFormError('');
    setFormOpen(true);
  };

  const handleSaveGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const numericTarget = Math.round(Number(targetAmt));
    if (!name.trim()) {
      setFormError('Please enter a goal name.');
      return;
    }
    if (!Number.isFinite(numericTarget) || numericTarget <= 0) {
      setFormError('Please enter a valid target amount.');
      return;
    }

    if (editingGoal) {
      onUpdateGoal({
        ...editingGoal,
        title: name.trim(),
        tier,
        target: numericTarget,
        targetDate,
        description: description.trim() || editingGoal.description,
      });
    } else {
      onCreateGoal({
        title: name.trim(),
        subtitle: description.trim() || 'Personal savings goal',
        tier,
        saved: 0,
        target: numericTarget,
        monthlyContribution: Math.max(500, Math.round(numericTarget / 12)),
        horizonLabel: targetDate ? `Target ${targetDate}` : 'Custom goal',
        targetDate,
        description: description.trim() || 'Manual tracked goal inside PennyVault.',
      });
    }
    setFormOpen(false);
  };

  const handleConfirmAddMoney = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.round(Number(addAmount));
    if (!addMoneyGoal || !Number.isFinite(num) || num <= 0) return;
    onAddContribution(addMoneyGoal.id, num);
    setAddMoneyGoal(null);
    setAddAmount('500');
  };

  return (
    <div className="space-y-5">
      {/* Sub-screen Header with Back Navigation */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to PennyVault"
            className="h-10 w-10 rounded-xl border border-[#DCE3DE] bg-white flex items-center justify-center text-[#123D32] hover:bg-[#E8F5EE] shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-[22px] font-bold text-[#123D32] truncate">
              Savings Goals
            </h1>
            <p className="text-[12.5px] text-[#52605A]">
              Tracked manually · no bank transfer happens here
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#123D32] text-white text-[13px] font-semibold hover:bg-[#0C2B23] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          New Goal
        </button>
      </div>

      {/* Bucket Filter Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EDF1EE] w-fit overflow-x-auto max-w-full">
        {(['all', 'Safety Cushion', '3–5 Year Goals'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setBucketFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-colors whitespace-nowrap ${
              bucketFilter === tab
                ? 'bg-white text-[#123D32] shadow-xs'
                : 'text-[#52605A] hover:text-[#202B27]'
            }`}
          >
            {tab === 'all' ? `All (${goals.length})` : tab}
          </button>
        ))}
      </div>

      {/* Goals Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleGoals.map((goal) => {
          const pct = clampPercent(goal.saved, goal.target);
          const remaining = Math.max(0, goal.target - goal.saved);
          return (
            <SurfaceCard key={goal.id} className="p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-semibold text-[#16A36A]">{goal.tier}</p>
                    <h2 className="mt-0.5 font-display text-[18px] font-bold text-[#123D32] truncate">
                      {goal.title}
                    </h2>
                    {goal.targetDate && (
                      <p className="text-[12px] text-[#7B8781] tabular-nums">
                        Target date: {goal.targetDate}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(goal)}
                      aria-label={`Edit ${goal.title}`}
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4] hover:text-[#123D32]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {goal.id !== 'goal-1' && (
                      <button
                        type="button"
                        onClick={() => setDeleteGoalTarget(goal)}
                        aria-label={`Delete ${goal.title}`}
                        className="h-9 w-9 rounded-lg flex items-center justify-center text-[#7B8781] hover:bg-[#FDEEEC] hover:text-[#A63A31]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {goal.description && (
                  <p className="mt-2 text-[13px] text-[#52605A] leading-relaxed">
                    {goal.description}
                  </p>
                )}

                <div className="mt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-display text-[24px] font-bold tabular-nums text-[#123D32]">
                      {formatINR(goal.saved)}
                    </span>
                    <span className="text-[13px] text-[#52605A] tabular-nums">
                      of {formatINR(goal.target)}
                    </span>
                  </div>
                  <div className="mt-2">
                    <ProgressBar
                      value={goal.saved}
                      max={goal.target}
                      tone="emerald"
                      heightClass="h-2.5"
                      label={`${goal.title} progress`}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[12px] text-[#52605A] tabular-nums">
                    <span className="font-semibold text-[#123D32]">{pct}% complete</span>
                    <span>{formatINR(remaining)} remaining</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setAddMoneyGoal(goal);
                  setAddAmount('500');
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="h-4 w-4" />
                Add Money
              </button>
            </SurfaceCard>
          );
        })}
      </div>

      {/* Create / Edit Goal Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setFormOpen(false)}
        >
          <div
            className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-display text-[20px] font-bold text-[#123D32]">
                {editingGoal ? 'Edit savings goal' : 'Create a savings goal'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Close goal form"
                className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGoal} className="mt-4 space-y-3.5">
              <div>
                <label htmlFor="goal-name" className="block text-[13px] font-medium text-[#202B27]">
                  Goal name
                </label>
                <input
                  id="goal-name"
                  type="text"
                  placeholder="e.g., New Laptop, Bike Downpayment"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] focus:border-[#16A36A] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="goal-target" className="block text-[13px] font-medium text-[#202B27]">
                    Target (₹)
                  </label>
                  <input
                    id="goal-target"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    placeholder="25000"
                    value={targetAmt}
                    onChange={(e) => setTargetAmt(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3 text-[15px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="goal-date" className="block text-[13px] font-medium text-[#202B27]">
                    Target date
                  </label>
                  <input
                    id="goal-date"
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-2.5 text-[13.5px] text-[#202B27] focus:border-[#16A36A] outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="goal-tier" className="block text-[13px] font-medium text-[#202B27]">
                  Bucket
                </label>
                <select
                  id="goal-tier"
                  value={tier}
                  onChange={(e) => setTier(e.target.value as SavingsGoal['tier'])}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[14px] outline-none"
                >
                  <option value="Safety Cushion">Safety Cushion (Emergency)</option>
                  <option value="3–5 Year Goals">3–5 Year Goals</option>
                </select>
              </div>

              <div>
                <label htmlFor="goal-desc" className="block text-[13px] font-medium text-[#202B27]">
                  Description (optional)
                </label>
                <textarea
                  id="goal-desc"
                  rows={2}
                  placeholder="Why this goal matters to you..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE3DE] px-3.5 py-2.5 text-[14px] focus:border-[#16A36A] outline-none resize-none"
                />
              </div>

              {formError && <p className="text-[13px] text-[#A63A31]">{formError}</p>}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
                >
                  {editingGoal ? 'Save changes' : 'Create goal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Add Money Modal */}
      {addMoneyGoal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAddMoneyGoal(null)}
        >
          <div
            className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold text-[#16A36A]">Manual savings log</p>
                <h2 className="mt-0.5 font-display text-[19px] font-bold text-[#123D32]">
                  Add to {addMoneyGoal.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddMoneyGoal(null)}
                aria-label="Close"
                className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAddMoney} className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                {['500', '1000', '2500', '5000'].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setAddAmount(val)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-medium tabular-nums ${
                      addAmount === val
                        ? 'bg-[#123D32] text-white'
                        : 'bg-[#F3F6F4] text-[#123D32]'
                    }`}
                  >
                    ₹{Number(val).toLocaleString('en-IN')}
                  </button>
                ))}
              </div>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                aria-label="Savings amount in rupees"
                className="w-full min-h-[48px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-4 text-[18px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] focus:bg-white outline-none"
              />
              <p className="text-[12px] text-[#52605A] leading-relaxed">
                This records progress in PennyVault only. No money is transferred into or out of any
                bank account.
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAddMoneyGoal(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
                >
                  Record savings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Goal Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteGoalTarget)}
        title={`Delete ${deleteGoalTarget?.title || 'goal'}?`}
        description="This removes the goal from your PennyVault demo tracker."
        confirmLabel="Delete"
        onConfirm={() => {
          if (deleteGoalTarget) onDeleteGoal(deleteGoalTarget.id);
          setDeleteGoalTarget(null);
        }}
        onClose={() => setDeleteGoalTarget(null)}
      />
    </div>
  );
};
