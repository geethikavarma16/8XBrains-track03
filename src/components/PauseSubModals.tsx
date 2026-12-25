import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Mic,
  Pencil,
  Plus,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  FinanceSnapshot,
  OwnedItem,
  PauseDecisionRecord,
  PauseVerdict,
  SavingsGoal,
} from '../types/finance';
import { clampPercent, formatINR } from '../utils/format';
import { ProgressBar } from './ui/Primitives';

/* ---------- 1. Skip & Sweep Modal (with Goal Picker + Success Animation) ---------- */
export const SkipAndSweepModal: React.FC<{
  open: boolean;
  onClose: () => void;
  verdict: PauseVerdict | null;
  goals: SavingsGoal[];
  onConfirmSweep: (goal: SavingsGoal, verdict: PauseVerdict) => void;
}> = ({ open, onClose, verdict, goals, onConfirmSweep }) => {
  const [selectedGoalId, setSelectedGoalId] = useState<string>(goals[0]?.id || 'goal-1');
  const [swept, setSwept] = useState(false);

  useEffect(() => {
    if (open) {
      setSelectedGoalId(goals[0]?.id || 'goal-1');
      setSwept(false);
    }
  }, [open, goals]);

  if (!open || !verdict) return null;

  const targetGoal = goals.find((g) => g.id === selectedGoalId) || goals[0];
  const sweepAmount = verdict.potentialSavings > 0 ? verdict.potentialSavings : verdict.amount;
  const projectedSaved = targetGoal.saved + sweepAmount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sweep-modal-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />

        {!swept ? (
          <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold text-[#16A36A]">Skip &amp; Sweep</p>
                <h2
                  id="sweep-modal-title"
                  className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]"
                >
                  Protect {formatINR(sweepAmount)}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Skip and Sweep"
                className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-[13.5px] text-[#52605A] leading-relaxed">
              Choose which savings goal should receive the tracked amount from skipping{' '}
              <strong className="font-medium text-[#202B27]">{verdict.item}</strong>.
            </p>

            <div className="mt-4 space-y-2.5">
              {goals.map((goal) => {
                const isSelected = goal.id === selectedGoalId;
                return (
                  <button
                    key={goal.id}
                    type="button"
                    onClick={() => setSelectedGoalId(goal.id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'bg-[#E8F5EE] border-[#16A36A]'
                        : 'bg-white border-[#E2E8E3] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold text-[#123D32] truncate">
                        {goal.title}
                      </p>
                      <p className="text-[12px] text-[#52605A] tabular-nums">
                        {formatINR(goal.saved)} saved of {formatINR(goal.target)}
                      </p>
                    </div>
                    <span
                      className={`h-5 w-5 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#123D32] border-[#123D32] text-white'
                          : 'border-[#C5CFC8]'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-4 rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] px-3.5 py-2.5 text-[12px] text-[#52605A] leading-relaxed">
              No real money is transferred. This records {formatINR(sweepAmount)} in your demo
              savings tracker so you can see the progress immediately.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmSweep(targetGoal, verdict);
                  setSwept(true);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] transition-colors"
              >
                Track in {targetGoal.title}
              </button>
            </div>
          </>
        ) : (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto h-16 w-16 rounded-full bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center animate-sheet-in">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div>
              <h2
                id="sweep-modal-title"
                className="font-display text-[24px] font-bold text-[#123D32]"
              >
                Great decision!
              </h2>
              <p className="mt-1 text-[14px] text-[#52605A] tabular-nums">
                Amount protected:{' '}
                <strong className="font-bold text-[#123D32]">{formatINR(sweepAmount)}</strong>
              </p>
            </div>

            <div className="rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] p-4 text-left space-y-2">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold text-[#123D32]">{targetGoal.title}</span>
                <span className="font-bold tabular-nums text-[#16A36A]">
                  {clampPercent(projectedSaved, targetGoal.target)}% saved
                </span>
              </div>
              <ProgressBar
                value={projectedSaved}
                max={targetGoal.target}
                tone="emerald"
                heightClass="h-2.5"
                label="Updated goal progress"
              />
              <p className="text-[12.5px] text-[#355A4D] tabular-nums">
                Updated demo progress: {formatINR(projectedSaved)} of {formatINR(targetGoal.target)}
              </p>
            </div>

            <p className="text-[12px] text-[#7B8781]">
              Demo savings tracker updated. Move this money in your own bank app whenever you are ready.
            </p>

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 2. Honest Compare Alternatives Modal ---------- */
export const CompareAlternativesModal: React.FC<{
  open: boolean;
  onClose: () => void;
  verdict: PauseVerdict | null;
  onSaveSavings: (item: string, savedAmount: number) => void;
}> = ({ open, onClose, verdict, onSaveSavings }) => {
  const [altName, setAltName] = useState('');
  const [altPrice, setAltPrice] = useState('');
  const [altNote, setAltNote] = useState('');

  useEffect(() => {
    if (open) {
      setAltName('');
      setAltPrice('');
      setAltNote('');
    }
  }, [open]);

  if (!open || !verdict) return null;

  const numericAlt = Number(altPrice);
  const hasValidAlt = Number.isFinite(numericAlt) && numericAlt > 0;
  const savings = hasValidAlt ? Math.max(0, verdict.amount - Math.round(numericAlt)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-alt-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold text-[#7C5208]">Cheaper Swap Calculator</p>
            <h2
              id="compare-alt-title"
              className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]"
            >
              Compare with an option you found
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-[13px] text-[#52605A] leading-relaxed">
          PennyWise never invents product prices, availability, or shopping links. Enter a verified
          lower-cost alternative you found yourself to check the exact savings.
        </p>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4">
            <p className="text-[11.5px] font-semibold text-[#52605A]">Original option</p>
            <p className="mt-1 font-display text-[16px] font-bold text-[#202B27]">{verdict.item}</p>
            <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-[#123D32]">
              {formatINR(verdict.amount)}
            </p>
          </div>
          <div className="rounded-xl bg-[#E8F5EE] border border-[#CFE6D8] p-4">
            <p className="text-[11.5px] font-semibold text-[#355A4D]">Potential savings</p>
            <p className="mt-1 font-display text-[16px] font-bold text-[#123D32]">
              {altName.trim() || 'Your alternative'}
            </p>
            <p className="mt-1 font-display text-[22px] font-bold tabular-nums text-[#16A36A]">
              {hasValidAlt ? formatINR(savings) : 'Enter price'}
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <label htmlFor="alt-name" className="block text-[12.5px] font-medium text-[#202B27]">
              Alternative name (optional)
            </label>
            <input
              id="alt-name"
              type="text"
              placeholder="e.g., Local store canvas tote"
              value={altName}
              onChange={(e) => setAltName(e.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] text-[#202B27] focus:border-[#16A36A] outline-none"
            />
          </div>
          <div>
            <label htmlFor="alt-price" className="block text-[12.5px] font-medium text-[#202B27]">
              Verified price you saw (₹)
            </label>
            <input
              id="alt-price"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="e.g., 699"
              value={altPrice}
              onChange={(e) => setAltPrice(e.target.value)}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] px-3.5 text-[16px] font-bold tabular-nums text-[#123D32] focus:border-[#16A36A] outline-none"
            />
          </div>
          <div>
            <label htmlFor="alt-note" className="block text-[12.5px] font-medium text-[#202B27]">
              Why it meets your need
            </label>
            <input
              id="alt-note"
              type="text"
              placeholder="e.g., Same size and sturdy strap"
              value={altNote}
              onChange={(e) => setAltNote(e.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] px-3.5 text-[14px] text-[#202B27] focus:border-[#16A36A] outline-none"
            />
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!hasValidAlt || savings <= 0}
            onClick={() => {
              onSaveSavings(altName.trim() || `${verdict.item} swap`, savings);
              onClose();
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] disabled:opacity-40"
          >
            Log {savings > 0 ? `${formatINR(savings)} saved` : 'swap'}
          </button>
        </div>
      </div>
    </div>
  );
};

/* ---------- 3. Personal Intelligence Memory Drawer ---------- */
export const MemoryDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  financeSnapshot: FinanceSnapshot;
  useMemory: boolean;
  onToggleUseMemory: () => void;
  ownedItems: OwnedItem[];
  onAddOwnedItem: (name: string, countLabel: string) => void;
  onRemoveOwnedItem: (id: string) => void;
  pauseHistory: PauseDecisionRecord[];
}> = ({
  open,
  onClose,
  financeSnapshot,
  useMemory,
  onToggleUseMemory,
  ownedItems,
  onAddOwnedItem,
  onRemoveOwnedItem,
  pauseHistory,
}) => {
  const [itemName, setItemName] = useState('');
  const [itemCount, setItemCount] = useState('1 owned');

  if (!open) return null;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    onAddOwnedItem(itemName.trim(), itemCount.trim() || '1 owned');
    setItemName('');
    setItemCount('1 owned');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#ECF0ED]">
          <div>
            <h2 id="memory-title" className="font-display text-[20px] font-bold text-[#123D32]">
              Personal Memory
            </h2>
            <p className="mt-0.5 text-[13px] text-[#52605A]">
              Review or edit what PennyWise remembers with your consent.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close memory"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Consent toggle */}
        <div className="mt-4 rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#16A36A] shrink-0 mt-0.5" />
            <div>
              <p className="text-[14px] font-semibold text-[#123D32]">
                Use memory to skip repeated questions
              </p>
              <p className="text-[12px] text-[#52605A]">
                Stored only in this browser. Turn off anytime.
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={useMemory}
            onClick={onToggleUseMemory}
            className={`relative h-7 w-12 rounded-full transition-colors shrink-0 ${
              useMemory ? 'bg-[#16A36A]' : 'bg-[#CBD4CE]'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                useMemory ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Financial Snapshot */}
        <div className="mt-5">
          <h3 className="font-display text-[14px] font-semibold text-[#123D32]">
            Financial facts (from Today)
          </h3>
          <div className="mt-2.5 grid grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-xl bg-[#F8FAF7] px-3.5 py-2.5">
              <span className="text-[#52605A] block text-[11.5px]">Monthly income</span>
              <span className="font-bold tabular-nums text-[#202B27]">
                {formatINR(financeSnapshot.monthlyIncome)}
              </span>
            </div>
            <div className="rounded-xl bg-[#F8FAF7] px-3.5 py-2.5">
              <span className="text-[#52605A] block text-[11.5px]">Fixed expenses &amp; EMIs</span>
              <span className="font-bold tabular-nums text-[#202B27]">
                {formatINR(financeSnapshot.fixedExpenses)}
              </span>
            </div>
            <div className="rounded-xl bg-[#F8FAF7] px-3.5 py-2.5">
              <span className="text-[#52605A] block text-[11.5px]">Safe to Spend Today</span>
              <span className="font-bold tabular-nums text-[#16A36A]">
                {formatINR(financeSnapshot.safeToSpendToday)}
              </span>
            </div>
            <div className="rounded-xl bg-[#F8FAF7] px-3.5 py-2.5">
              <span className="text-[#52605A] block text-[11.5px]">Emergency Fund</span>
              <span className="font-bold tabular-nums text-[#123D32]">
                {formatINR(financeSnapshot.emergencySaved)}
              </span>
            </div>
          </div>
        </div>

        {/* Products already owned */}
        <div className="mt-5">
          <h3 className="font-display text-[14px] font-semibold text-[#123D32]">
            Items you already own
          </h3>
          <div className="mt-2 divide-y divide-[#ECF0ED]">
            {ownedItems.length === 0 ? (
              <p className="py-3 text-[13px] text-[#7B8781]">
                No items saved yet. Add anything you want Pause to remember.
              </p>
            ) : (
              ownedItems.map((item) => (
                <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-[13.5px]">
                  <div>
                    <span className="font-medium text-[#202B27]">{item.name}</span>
                    <span className="text-[#52605A]"> · {item.countLabel}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveOwnedItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="h-8 w-8 rounded-lg flex items-center justify-center text-[#7B8781] hover:text-[#A63A31] hover:bg-[#FDEEEC]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAdd} className="mt-3 flex items-center gap-2">
            <input
              type="text"
              placeholder="Item (e.g. Handbag)"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="flex-1 min-h-[40px] rounded-xl border border-[#DCE3DE] px-3 text-[13.5px] focus:border-[#16A36A] outline-none"
            />
            <input
              type="text"
              placeholder="2 owned"
              value={itemCount}
              onChange={(e) => setItemCount(e.target.value)}
              className="w-24 min-h-[40px] rounded-xl border border-[#DCE3DE] px-2.5 text-[13px] focus:border-[#16A36A] outline-none"
            />
            <button
              type="submit"
              className="h-[40px] px-3.5 rounded-xl bg-[#123D32] text-white text-[13px] font-medium hover:bg-[#0C2B23] inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>

        {/* Previously discussed decisions */}
        <div className="mt-5 pt-4 border-t border-[#ECF0ED]">
          <h3 className="font-display text-[14px] font-semibold text-[#123D32]">
            Recent pause decisions ({pauseHistory.length})
          </h3>
          <div className="mt-2 space-y-1.5 text-[13px] text-[#52605A]">
            {pauseHistory.slice(0, 3).map((rec) => (
              <div key={rec.id} className="flex items-center justify-between gap-2">
                <span className="truncate">
                  {rec.item} · {rec.dateLabel}
                </span>
                <span className="font-semibold tabular-nums text-[#202B27] shrink-0">
                  {formatINR(rec.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------- 4. Pause 6-State Voice Interaction Preview Modal ---------- */
type VoicePreviewStage =
  | 'ready'
  | 'recording'
  | 'processing'
  | 'recognized'
  | 'generating'
  | 'playing';

const STAGE_COPY: Record<VoicePreviewStage, { label: string; detail: string; pipelineIdx: number }> = {
  ready: {
    label: 'Ready to listen',
    detail: 'Tap the mic to preview the 6-step Telugu/English voice experience.',
    pipelineIdx: -1,
  },
  recording: {
    label: 'Recording voice',
    detail: 'Listening for product name, price, and payment method...',
    pipelineIdx: 0,
  },
  processing: {
    label: 'Processing speech',
    detail: 'Preparing transcript and detecting rupee amount (Saaras STT preview).',
    pipelineIdx: 0,
  },
  recognized: {
    label: 'Confirm detected amount',
    detail: 'Review or edit the recognized amount before sending to Pause.',
    pipelineIdx: 0,
  },
  generating: {
    label: 'AI generating a response',
    detail: 'Checking your Safe-to-Spend and saved items (105B reasoning preview).',
    pipelineIdx: 1,
  },
  playing: {
    label: 'Playing the AI response',
    detail: 'Optional spoken Telugu/English reply preview (Bulbul TTS preview).',
    pipelineIdx: 2,
  },
};

export const PauseVoiceModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirmToChat: (finalText: string) => void;
}> = ({ open, onClose, onConfirmToChat }) => {
  const [stage, setStage] = useState<VoicePreviewStage>('ready');
  const [recognizedText] = useState('I want to buy headphones for 2,500 rupees.');
  const [detectedAmount, setDetectedAmount] = useState('2500');
  const [editingAmt, setEditingAmt] = useState(false);
  const timeoutRefs = React.useRef<number[]>([]);

  const clearPendingTimers = () => {
    timeoutRefs.current.forEach((id) => window.clearTimeout(id));
    timeoutRefs.current = [];
  };

  useEffect(() => {
    if (!open) {
      clearPendingTimers();
      setStage('ready');
      setDetectedAmount('2500');
      setEditingAmt(false);
    }
    return () => clearPendingTimers();
  }, [open]);

  if (!open) return null;

  const startPreviewFlow = () => {
    clearPendingTimers();
    setStage('recording');
  };

  const stopRecordingPreview = () => {
    clearPendingTimers();
    setStage('processing');
    const id = window.setTimeout(() => setStage('recognized'), 900);
    timeoutRefs.current.push(id);
  };

  const handleConfirmAmount = () => {
    clearPendingTimers();
    const cleanAmt = Math.max(1, Math.round(Number(detectedAmount) || 2500));
    setDetectedAmount(String(cleanAmt));
    setEditingAmt(false);
    setStage('generating');
    const id = window.setTimeout(() => setStage('playing'), 900);
    timeoutRefs.current.push(id);
  };

  const info = STAGE_COPY[stage];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-voice-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[12px] font-medium text-[#52605A]">
              Voice interaction preview · Planned Sarvam pipeline
            </p>
            <h2
              id="pause-voice-title"
              className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]"
            >
              {info.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice preview"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-stage Sarvam architecture indicator */}
        <div className="mt-4 flex items-center justify-center gap-2 text-[11.5px] text-[#7B8781]">
          <span className={info.pipelineIdx === 0 ? 'font-semibold text-[#123D32]' : ''}>
            Sarvam Saaras (STT)
          </span>
          <span aria-hidden="true">→</span>
          <span className={info.pipelineIdx === 1 ? 'font-semibold text-[#123D32]' : ''}>
            Sarvam 105B
          </span>
          <span aria-hidden="true">→</span>
          <span className={info.pipelineIdx === 2 ? 'font-semibold text-[#123D32]' : ''}>
            Sarvam Bulbul (TTS)
          </span>
        </div>

        <div className="mt-6 flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => {
              if (stage === 'ready') startPreviewFlow();
              else if (stage === 'recording') stopRecordingPreview();
              else if (stage === 'playing') setStage('ready');
            }}
            className={`h-22 w-22 rounded-full flex items-center justify-center transition-all ${
              stage === 'recording'
                ? 'bg-[#A63A31] text-white scale-105'
                : stage === 'playing'
                  ? 'bg-[#16A36A] text-white'
                  : 'bg-[#123D32] text-white hover:bg-[#0C2B23]'
            }`}
            aria-label={stage === 'ready' ? 'Start voice preview' : info.label}
          >
            {stage === 'recording' ? (
              <Square className="h-6 w-6 fill-current" />
            ) : stage === 'playing' ? (
              <Volume2 className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>

          {(stage === 'recording' || stage === 'processing' || stage === 'generating' || stage === 'playing') && (
            <div className="mt-4 flex items-center justify-center gap-1.5 h-6" aria-hidden="true">
              {[0, 0.12, 0.24, 0.36, 0.18].map((d, i) => (
                <span
                  key={i}
                  className={`w-1 h-full rounded-full voice-bar ${
                    stage === 'recording' ? 'bg-[#A63A31]' : 'bg-[#16A36A]'
                  }`}
                  style={{ animationDelay: `${d}s` }}
                />
              ))}
            </div>
          )}

          <p className="mt-3 text-[13.5px] text-[#52605A] max-w-sm leading-relaxed">
            {info.detail}
          </p>
        </div>

        {/* Recognized Text + Editable Amount Confirmation Chip */}
        {(stage === 'recognized' || stage === 'generating' || stage === 'playing') && (
          <div className="mt-5 space-y-3">
            <div className="rounded-xl bg-[#F4F7F5] border border-[#E6ECE8] p-4">
              <p className="text-[11.5px] font-semibold text-[#52605A]">Recognized</p>
              <p className="mt-1 text-[14.5px] font-medium text-[#202B27]">“{recognizedText}”</p>
            </div>

            <div className="rounded-xl bg-[#FEF7E7] border border-[#F3D79B] p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold text-[#7C5208]">Detected amount</p>
                {!editingAmt ? (
                  <p className="font-display text-[22px] font-bold tabular-nums text-[#123D32]">
                    {formatINR(Number(detectedAmount) || 0)}
                  </p>
                ) : (
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={detectedAmount}
                    onChange={(e) => setDetectedAmount(e.target.value)}
                    aria-label="Edit detected rupee amount"
                    className="mt-1 w-28 rounded-lg border border-[#D4C39A] bg-white px-2.5 py-1 text-[16px] font-bold tabular-nums text-[#123D32] outline-none"
                  />
                )}
              </div>

              {stage === 'recognized' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingAmt((v) => !v)}
                    className="min-h-[38px] px-3 rounded-lg border border-[#DCE3DE] bg-white text-[13px] font-medium text-[#202B27] inline-flex items-center gap-1"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit Amount
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmAmount}
                    className="min-h-[38px] px-4 rounded-lg bg-[#123D32] text-white text-[13px] font-semibold hover:bg-[#0C2B23]"
                  >
                    Confirm
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {stage === 'playing' && (
          <div className="mt-4 rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] p-4 space-y-3">
            <p className="text-[14.5px] font-semibold text-[#123D32]">
              Konchem wait cheddam! Mee daggara already headphones unnaya?
            </p>
            <p className="text-[13px] text-[#355A4D]">
              Let us pause for a moment — do you already have a similar pair of headphones that you use?
            </p>
            <button
              type="button"
              onClick={() => {
                onConfirmToChat(`I want to buy headphones for ₹${Number(detectedAmount).toLocaleString('en-IN')}.`);
                onClose();
              }}
              className="w-full min-h-[42px] rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23]"
            >
              Continue in Pause chat
            </button>
          </div>
        )}

        {/* Quick state stepper so reviewers can inspect all 6 states directly */}
        <div className="mt-5 pt-4 border-t border-[#ECF0ED]">
          <p className="text-[11px] font-medium text-[#7B8781] mb-2 text-center">
            Preview any voice state
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {(
              [
                ['ready', '1. Ready'],
                ['recording', '2. Recording'],
                ['processing', '3. Processing'],
                ['recognized', '4. Text'],
                ['generating', '5. Thinking'],
                ['playing', '6. Playing'],
              ] as [VoicePreviewStage, string][]
            ).map(([s, lbl]) => (
              <button
                key={s}
                type="button"
                onClick={() => setStage(s)}
                className={`px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors ${
                  stage === s
                    ? 'bg-[#123D32] text-white'
                    : 'bg-[#F3F6F4] text-[#52605A] hover:text-[#123D32]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <p className="mt-3 text-[11px] text-[#7B8781] text-center leading-relaxed">
          Frontend preview of the planned Sarvam AI voice flow — live voice APIs are not yet connected.
        </p>
      </div>
    </div>
  );
};
