import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  Check,
  Clock,
  Image as ImageIcon,
  Mic,
  Pencil,
  RotateCcw,
  Send,
  ShieldCheck,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  FinanceSnapshot,
  OwnedItem,
  PauseAttachment,
  PauseDecisionRecord,
  PauseLanguage,
  PauseMessage,
  PauseOutcome,
  PauseVerdict,
  SavingsGoal,
  WaitlistReminder,
} from '../types/finance';
import { currentTimeLabel, formatINR } from '../utils/format';
import {
  buildSampleVerdict,
  computeTrueCost,
  EMPTY_PAUSE_DRAFT,
  PauseDraftState,
  runPauseTurn,
} from '../utils/pauseEngine';
import { BrandLogo } from './ui/BrandLogo';
import { SurfaceCard } from './ui/Primitives';
import {
  CompareAlternativesModal,
  MemoryDrawer,
  PauseVoiceModal,
  SkipAndSweepModal,
} from './PauseSubModals';

interface PauseScreenProps {
  financeSnapshot: FinanceSnapshot;
  goals: SavingsGoal[];
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  pauseHistory: PauseDecisionRecord[];
  ownedItems: OwnedItem[];
  useMemory: boolean;
  waitlistReminders: WaitlistReminder[];
  onToggleUseMemory: () => void;
  onAddOwnedItem: (name: string, countLabel: string) => void;
  onRemoveOwnedItem: (id: string) => void;
  onRecordDecision: (record: PauseDecisionRecord, goalIdForSweep?: string) => void;
  onAddWaitlistReminder: (reminder: WaitlistReminder) => void;
  onRemoveWaitlistReminder: (id: string) => void;
}

const QUICK_PROMPTS = [
  'Should I buy this?',
  'Find me a cheaper option.',
  'Can I afford this?',
  'Help me avoid impulse spending.',
];

const OUTCOME_STYLES: Record<
  PauseOutcome,
  {
    code: string;
    label: string;
    bg: string;
    border: string;
    text: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  skip_save: {
    code: 'SKIP_AND_SAVE',
    label: 'Skip & Save',
    bg: 'bg-[#E8F5EE]',
    border: 'border-[#BFE3CE]',
    text: 'text-[#123D32]',
    icon: ShieldCheck,
  },
  cheaper_alt: {
    code: 'CHEAPER_SWAP',
    label: 'Cheaper Swap',
    bg: 'bg-[#FEF7E7]',
    border: 'border-[#F3D79B]',
    text: 'text-[#7C5208]',
    icon: Tag,
  },
  wait_24h: {
    code: 'WAIT_24H',
    label: 'Wait 24 Hours',
    bg: 'bg-[#F4F6F8]',
    border: 'border-[#D5DDE2]',
    text: 'text-[#202B27]',
    icon: Clock,
  },
  good_to_buy: {
    code: 'GOOD_BUY',
    label: 'Good Buy',
    bg: 'bg-[#E8F5EE]',
    border: 'border-[#BFE3CE]',
    text: 'text-[#116441]',
    icon: Check,
  },
};

function makeWelcomeMessage(language: PauseLanguage): PauseMessage {
  const en = "Before you buy, let's think about it. What are you thinking of buying today?";
  const tenglish = 'Konchem pause chesi alochiddam. Eeroju em konali ani anukuntunnaru?';
  const te = 'కొంచెం ఆలోచిద్దాం. ఈరోజు మీరు ఏం కొనాలని అనుకుంటున్నారు?';
  return {
    id: 'pw-welcome',
    role: 'assistant',
    localText: language === 'te' ? te : language === 'tenglish' ? tenglish : en,
    enText: en,
    timestamp: currentTimeLabel(),
    quickReplies: [],
  };
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const totalMins = Math.floor(diff / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours <= 0 && mins <= 0) return 'Ready to review';
  return `${hours}h ${mins}m left`;
}

export const PauseScreen: React.FC<PauseScreenProps> = ({
  financeSnapshot,
  goals,
  pendingPrompt,
  onClearPendingPrompt,
  pauseHistory,
  ownedItems,
  useMemory,
  waitlistReminders,
  onToggleUseMemory,
  onAddOwnedItem,
  onRemoveOwnedItem,
  onRecordDecision,
  onAddWaitlistReminder,
  onRemoveWaitlistReminder,
}) => {
  const [language, setLanguage] = useState<PauseLanguage>('tenglish');
  const [messages, setMessages] = useState<PauseMessage[]>(() => [makeWelcomeMessage('tenglish')]);
  const [draft, setDraft] = useState<PauseDraftState>(EMPTY_PAUSE_DRAFT);
  const [input, setInput] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<PauseAttachment | null>(null);
  const [isTyping, setIsTyping] = useState(false);

  // Amount confirmation inline state
  const [isEditingAmount, setIsEditingAmount] = useState(false);
  const [amountInput, setAmountInput] = useState('');

  // True Cost Analysis user-editable charges (never guessed!)
  const [customChargesInput, setCustomChargesInput] = useState('');
  const [customTenure, setCustomTenure] = useState(3);

  // Sub-modals
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [sweepVerdict, setSweepVerdict] = useState<PauseVerdict | null>(null);
  const [compareVerdict, setCompareVerdict] = useState<PauseVerdict | null>(null);
  const [actedVerdictIds, setActedVerdictIds] = useState<Record<string, string>>({});

  // Tick every 30s for live 24h reminders countdown
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isTyping]);

  const handleLanguageChange = (nextLang: PauseLanguage) => {
    setLanguage(nextLang);
    setMessages((prev) =>
      prev.length === 1 && prev[0].id === 'pw-welcome' ? [makeWelcomeMessage(nextLang)] : prev
    );
  };

  const pushUserAndReply = (
    text: string,
    attachment?: PauseAttachment,
    resetFirst = false
  ) => {
    const clean = text.trim();
    if (!clean && !attachment) return;

    const baseMessages = resetFirst ? [makeWelcomeMessage(language)] : messages;
    const baseDraft = resetFirst ? EMPTY_PAUSE_DRAFT : draft;

    const userMsg: PauseMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: clean || 'Shared a product screenshot',
      timestamp: currentTimeLabel(),
      attachment,
    };

    setMessages([...baseMessages, userMsg]);
    setInput('');
    setPendingAttachment(null);
    setIsTyping(true);

    window.setTimeout(() => {
      const turn = runPauseTurn(
        clean || 'I want to check this item',
        baseDraft,
        financeSnapshot,
        ownedItems,
        useMemory,
        language
      );

      setDraft(turn.nextDraft);
      if (turn.nextDraft.amount !== null) {
        setAmountInput(String(turn.nextDraft.amount));
      }

      const aiMsg: PauseMessage = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        localText: turn.localText,
        enText: turn.enText,
        timestamp: currentTimeLabel(),
        quickReplies: turn.quickReplies,
        verdict: turn.verdict,
      };
      setMessages((prev) => [...prev, aiMsg]);
      setIsTyping(false);
    }, 320);
  };

  useEffect(() => {
    if (pendingPrompt) {
      const p = pendingPrompt;
      onClearPendingPrompt();
      pushUserAndReply(p, undefined, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleReset = () => {
    setMessages([makeWelcomeMessage(language)]);
    setDraft(EMPTY_PAUSE_DRAFT);
    setInput('');
    setPendingAttachment(null);
    setIsEditingAmount(false);
    setAmountInput('');
    setCustomChargesInput('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingAttachment({ name: file.name, dataUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveEditedAmount = () => {
    const parsed = Math.round(Number(amountInput));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setDraft((prev) => ({ ...prev, amount: parsed }));
    setIsEditingAmount(false);
  };

  const handlePreviewVerdict = (outcome: PauseOutcome) => {
    const verdict = buildSampleVerdict(outcome, financeSnapshot, language);
    const previewMsg: PauseMessage = {
      id: `preview-${outcome}-${Date.now()}`,
      role: 'assistant',
      localText: verdict.summaryLocal,
      enText: verdict.summaryEn,
      timestamp: currentTimeLabel(),
      quickReplies: [],
      verdict,
    };
    setMessages((prev) => [...prev, previewMsg]);
    setDraft((prev) => ({ ...prev, item: verdict.item, amount: verdict.amount }));
    setAmountInput(String(verdict.amount));
  };

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const activeReplies = !isTyping && latestAssistant?.quickReplies?.length ? latestAssistant.quickReplies : [];
  const totalPauseSavings = pauseHistory.reduce((sum, r) => sum + r.savedAmount, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] sm:text-[30px] font-bold tracking-tight text-[#123D32] leading-tight">
            Pause Before You Buy
          </h1>
          <p className="mt-1 text-[14px] text-[#52605A]">
            A small pause today can help you save more tomorrow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Language Switcher: English / Tenglish / Telugu */}
          <div
            className="inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#EDF1EE]"
            role="tablist"
            aria-label="Conversation language"
          >
            {(
              [
                ['en', 'English'],
                ['tenglish', 'Tenglish'],
                ['te', 'తెలుగు'],
              ] as [PauseLanguage, string][]
            ).map(([code, label]) => (
              <button
                key={code}
                type="button"
                role="tab"
                aria-selected={language === code}
                onClick={() => handleLanguageChange(code)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                  language === code
                    ? 'bg-white text-[#123D32] shadow-xs'
                    : 'text-[#52605A] hover:text-[#202B27]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setMemoryOpen(true)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DCE3DE] bg-white text-[13px] font-medium text-[#123D32] hover:bg-[#E8F5EE] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Brain className="h-4 w-4" />
            Memory
          </button>

          {messages.length > 1 && (
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#DCE3DE] bg-white text-[13px] font-medium text-[#52605A] hover:bg-[#F3F6F4] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New chat
            </button>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chat Column */}
        <SurfaceCard className="lg:col-span-8 flex flex-col min-h-[560px] overflow-hidden">
          {/* Editable Detected Amount Confirmation Chip */}
          {draft.amount !== null && (
            <div className="px-5 py-3 border-b border-[#ECF0ED] bg-[#F8FAF7] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] text-[#202B27]">
                <span className="font-semibold text-[#123D32]">{draft.item || 'Item'}</span>
                <span aria-hidden="true"> · </span>
                {!isEditingAmount ? (
                  <strong className="font-display text-[15px] font-bold tabular-nums text-[#123D32]">
                    {formatINR(draft.amount)}
                  </strong>
                ) : (
                  <span className="inline-flex items-center gap-1.5 ml-1">
                    <span className="font-semibold">₹</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-24 rounded-lg border border-[#DCE3DE] bg-white px-2 py-1 text-[13.5px] font-bold tabular-nums text-[#123D32] outline-none"
                      aria-label="Edit purchase price"
                    />
                    <button
                      type="button"
                      onClick={handleSaveEditedAmount}
                      className="px-2.5 py-1 rounded-lg bg-[#123D32] text-white text-[12px] font-medium"
                    >
                      Save
                    </button>
                  </span>
                )}
                <span className="text-[#52605A] ml-2 text-[12px] tabular-nums">
                  vs {formatINR(financeSnapshot.safeToSpendToday)} Safe to Spend Today
                </span>
              </div>

              {!isEditingAmount && (
                <button
                  type="button"
                  onClick={() => {
                    setAmountInput(String(draft.amount));
                    setIsEditingAmount(true);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#123D32] hover:text-[#16A36A]"
                >
                  <Pencil className="h-3 w-3" /> Edit amount
                </button>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 p-5 sm:p-6 space-y-5 overflow-y-auto max-h-[540px]">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex flex-col items-end gap-1">
                    {msg.attachment && (
                      <div className="max-w-[220px] rounded-xl overflow-hidden border border-[#DCE3DE]">
                        <img
                          src={msg.attachment.dataUrl}
                          alt={msg.attachment.name}
                          className="w-full max-h-40 object-cover"
                        />
                      </div>
                    )}
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[#123D32] px-4 py-3 text-[14px] text-white leading-relaxed">
                      {msg.text}
                    </div>
                    <span className="text-[11px] text-[#7B8781] tabular-nums">
                      You · {msg.timestamp}
                    </span>
                  </div>
                );
              }

              const verdict = msg.verdict;
              const showDual = language !== 'en' && msg.localText && msg.enText && msg.localText !== msg.enText;

              return (
                <div key={msg.id} className="flex items-start gap-3">
                  <div className="shrink-0 mt-0.5">
                    <BrandLogo size="sm" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="max-w-[92%] sm:max-w-[88%] rounded-2xl rounded-tl-sm bg-[#F4F7F5] border border-[#E6ECE8] px-4 py-3.5">
                      <p className="text-[14.5px] font-medium text-[#123D32] leading-relaxed">
                        {msg.localText || msg.enText}
                      </p>
                      {showDual && (
                        <p className="mt-1.5 pt-1.5 border-t border-[#E2E8E3] text-[13px] text-[#52605A] leading-relaxed">
                          {msg.enText}
                        </p>
                      )}
                      <span className="mt-2 block text-[11px] text-[#7B8781] tabular-nums">
                        PennyWise · {msg.timestamp}
                      </span>
                    </div>

                    {/* Structured Decision Result Card */}
                    {verdict && (() => {
                      const style = OUTCOME_STYLES[verdict.outcome];
                      const OutcomeIcon = style.icon;
                      const doneLabel = actedVerdictIds[msg.id];
                      const liveTrueCost = verdict.trueCost
                        ? computeTrueCost(
                            verdict.amount,
                            customTenure,
                            customChargesInput.trim() === ''
                              ? verdict.trueCost.knownCharges ?? null
                              : Number(customChargesInput),
                            financeSnapshot.remainingFlexibleBudget
                          )
                        : null;

                      return (
                        <div className={`rounded-2xl border p-5 ${style.bg} ${style.border}`}>
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="h-10 w-10 rounded-xl bg-white flex items-center justify-center shrink-0 border border-black/5">
                                <OutcomeIcon className={`h-5 w-5 ${style.text}`} />
                              </div>
                              <div className="min-w-0">
                                <p className={`text-[12px] font-semibold ${style.text} flex flex-wrap items-center gap-x-2`}>
                                  <span>{style.label}</span>
                                  <span className="font-mono text-[10.5px] opacity-75">
                                    {style.code}
                                  </span>
                                </p>
                                <h3 className="mt-0.5 font-display text-[19px] font-bold text-[#202B27] truncate">
                                  {verdict.item}
                                </h3>
                              </div>
                            </div>
                            <span className="font-display text-[22px] font-bold tabular-nums text-[#123D32] shrink-0">
                              {formatINR(verdict.amount)}
                            </span>
                          </div>

                          <ul className="mt-4 pt-3.5 border-t border-black/8 space-y-1.5 text-[13px] text-[#202B27]">
                            {verdict.reasonPoints.map((pt, idx) => (
                              <li key={idx} className="leading-snug">
                                • {pt}
                              </li>
                            ))}
                          </ul>

                          <div className="mt-4 pt-3.5 border-t border-black/8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                            <div>
                              <span className="font-semibold text-[#52605A] block">
                                Budget comparison
                              </span>
                              <span className="text-[#202B27] tabular-nums">
                                {verdict.safeToSpendComparison}
                              </span>
                            </div>
                            <div>
                              <span className="font-semibold text-[#52605A] block">
                                {verdict.outcome === 'good_to_buy'
                                  ? 'Remaining flexible budget'
                                  : 'Related savings goal'}
                              </span>
                              <span className="text-[#123D32] font-medium tabular-nums">
                                {verdict.outcome === 'good_to_buy'
                                  ? formatINR(verdict.remainingBudgetAfterPurchase)
                                  : verdict.savingsGoalImpact}
                              </span>
                            </div>
                          </div>

                          {/* True Cost Analysis for Credit / EMI / BNPL */}
                          {liveTrueCost && (
                            <div className="mt-4 rounded-xl bg-white/85 border border-black/8 p-4 space-y-3">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-display text-[13.5px] font-bold text-[#123D32]">
                                  True Cost Analysis (Credit / EMI)
                                </p>
                                <select
                                  value={customTenure}
                                  onChange={(e) => setCustomTenure(Number(e.target.value))}
                                  aria-label="EMI tenure in months"
                                  className="rounded-lg border border-[#DCE3DE] bg-white px-2 py-1 text-[12px] font-medium text-[#123D32]"
                                >
                                  <option value={3}>3 months</option>
                                  <option value={6}>6 months</option>
                                  <option value={9}>9 months</option>
                                  <option value={12}>12 months</option>
                                </select>
                              </div>

                              <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[12.5px] tabular-nums">
                                <div>
                                  <span className="text-[#52605A] block">Product price</span>
                                  <strong className="text-[#202B27]">
                                    {formatINR(liveTrueCost.productPrice)}
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-[#52605A] block">Est. monthly installment</span>
                                  <strong className="text-[#202B27]">
                                    {formatINR(liveTrueCost.monthlyInstallment || 0)}/mo
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-[#52605A] block">Total repayment</span>
                                  <strong className="text-[#202B27]">
                                    {liveTrueCost.chargesUnknown
                                      ? 'Depends on charges'
                                      : formatINR(liveTrueCost.totalRepayment || liveTrueCost.productPrice)}
                                  </strong>
                                </div>
                                <div>
                                  <span className="text-[#52605A] block">Budget after monthly EMI</span>
                                  <strong className="text-[#123D32]">
                                    {formatINR(liveTrueCost.remainingBudgetAfterEmi)}
                                  </strong>
                                </div>
                              </div>

                              <div className="pt-2 border-t border-[#E6ECE8] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                                <span className="text-[#7C5208]">
                                  {liveTrueCost.chargesUnknown
                                    ? 'Interest/fees are unknown — enter known charges if any:'
                                    : `Includes ${formatINR(liveTrueCost.knownCharges || 0)} in entered charges.`}
                                </span>
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  placeholder="₹ fee (optional)"
                                  value={customChargesInput}
                                  onChange={(e) => setCustomChargesInput(e.target.value)}
                                  aria-label="Known interest or processing charges in rupees"
                                  className="w-32 rounded-lg border border-[#DCE3DE] bg-white px-2.5 py-1 text-[12px] font-semibold tabular-nums text-[#123D32] outline-none"
                                />
                              </div>
                            </div>
                          )}

                          {/* Primary Verdict Action */}
                          <div className="mt-4 flex flex-wrap items-center gap-2.5">
                            {doneLabel ? (
                              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#123D32]">
                                <Check className="h-4 w-4 text-[#16A36A]" />
                                {doneLabel}
                              </span>
                            ) : (
                              <>
                                {verdict.outcome === 'skip_save' && (
                                  <button
                                    type="button"
                                    onClick={() => setSweepVerdict(verdict)}
                                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] transition-colors"
                                  >
                                    Skip &amp; Sweep
                                  </button>
                                )}
                                {verdict.outcome === 'cheaper_alt' && (
                                  <button
                                    type="button"
                                    onClick={() => setCompareVerdict(verdict)}
                                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] transition-colors"
                                  >
                                    Compare Alternatives
                                  </button>
                                )}
                                {verdict.outcome === 'wait_24h' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onAddWaitlistReminder({
                                        id: `wr-${Date.now()}`,
                                        item: verdict.item,
                                        amount: verdict.amount,
                                        reason: verdict.recommendedAction,
                                        remindAtMs: Date.now() + 24 * 60 * 60 * 1000,
                                      });
                                      setActedVerdictIds((prev) => ({
                                        ...prev,
                                        [msg.id]: 'Reminder set for 24 hours from now',
                                      }));
                                    }}
                                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] transition-colors"
                                  >
                                    Remind Me Tomorrow
                                  </button>
                                )}
                                {verdict.outcome === 'good_to_buy' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onRecordDecision({
                                        id: `pd-${Date.now()}`,
                                        item: verdict.item,
                                        amount: verdict.amount,
                                        outcome: 'good_to_buy',
                                        savedAmount: 0,
                                        dateLabel: 'Today',
                                      });
                                      setActedVerdictIds((prev) => ({
                                        ...prev,
                                        [msg.id]: 'Logged as a planned purchase',
                                      }));
                                    }}
                                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#123D32] text-white text-[13.5px] font-semibold hover:bg-[#0C2B23] transition-colors"
                                  >
                                    Continue with Purchase
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })}

            {/* Suggested Quick Prompts on fresh chat */}
            {messages.length === 1 && (
              <div className="pt-1 space-y-2.5">
                <p className="text-[12px] font-medium text-[#52605A]">Suggested prompts</p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => pushUserAndReply(prompt)}
                      className="px-3.5 py-2 rounded-xl border border-[#DCE3DE] bg-white text-[13px] font-medium text-[#202B27] hover:bg-[#E8F5EE] hover:border-[#BFE3CE] hover:text-[#123D32] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => pushUserAndReply('I want to buy a lipstick', undefined, true)}
                  className="text-[12.5px] font-semibold text-[#16A36A] hover:text-[#123D32] underline underline-offset-4"
                >
                  Try the lipstick ₹1,200 example conversation
                </button>
              </div>
            )}

            {isTyping && (
              <div className="flex items-center gap-2.5 text-[13px] text-[#52605A] pl-12" role="status">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A36A] animate-pulse" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A36A] animate-pulse [animation-delay:150ms]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A36A] animate-pulse [animation-delay:300ms]" />
                </span>
                <span>Thinking calmly...</span>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Pending screenshot preview */}
          {pendingAttachment && (
            <div className="px-4 py-2.5 border-t border-[#ECF0ED] bg-[#F8FAF7] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={pendingAttachment.dataUrl}
                  alt={pendingAttachment.name}
                  className="h-10 w-10 rounded-lg object-cover border border-[#DCE3DE]"
                />
                <span className="text-[12.5px] text-[#202B27] truncate">
                  {pendingAttachment.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                aria-label="Remove screenshot"
                className="h-8 w-8 rounded-lg flex items-center justify-center text-[#52605A] hover:bg-[#E6ECE8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Contextual Quick Replies + Input Composer */}
          <div className="border-t border-[#ECF0ED] bg-white p-4 space-y-3">
            {activeReplies.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {activeReplies.map((reply) => (
                  <button
                    key={reply}
                    type="button"
                    onClick={() => pushUserAndReply(reply)}
                    className="px-3 py-2 rounded-xl bg-[#F3F6F4] hover:bg-[#E8F5EE] text-[13px] font-medium text-[#123D32] transition-colors"
                  >
                    {reply}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                pushUserAndReply(input, pendingAttachment || undefined);
              }}
              className="flex items-center gap-2"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Attach product screenshot"
                className="h-[46px] w-[46px] rounded-xl border border-[#DCE3DE] bg-white text-[#52605A] hover:text-[#123D32] hover:bg-[#F3F6F4] flex items-center justify-center shrink-0 transition-colors"
              >
                <ImageIcon className="h-[19px] w-[19px]" />
              </button>
              <button
                type="button"
                onClick={() => setVoiceOpen(true)}
                aria-label="Open voice preview"
                className="h-[46px] w-[46px] rounded-xl bg-[#E8F5EE] text-[#123D32] hover:bg-[#D2EBDD] flex items-center justify-center shrink-0 transition-colors"
              >
                <Mic className="h-[19px] w-[19px]" />
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tell me what you're thinking of buying..."
                className="flex-1 min-h-[46px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-4 text-[14px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() && !pendingAttachment}
                aria-label="Send message"
                className="h-[46px] w-[46px] rounded-xl bg-[#123D32] text-white flex items-center justify-center shrink-0 hover:bg-[#0C2B23] disabled:opacity-40 transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </SurfaceCard>

        {/* Right Rail: Budget, 24h Reminders, Preview Verdicts & Savings */}
        <div className="lg:col-span-4 space-y-5">
          <SurfaceCard className="p-5">
            <h2 className="font-display text-[15px] font-semibold text-[#123D32]">
              Your budget right now
            </h2>
            <div className="mt-3.5 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#52605A]">Safe to Spend Today</span>
                <strong className="font-display tabular-nums text-[#123D32]">
                  {formatINR(financeSnapshot.safeToSpendToday)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52605A]">Flexible monthly budget</span>
                <strong className="tabular-nums text-[#202B27]">
                  {formatINR(financeSnapshot.remainingFlexibleBudget)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#52605A]">Emergency Fund</span>
                <strong className="tabular-nums text-[#16A36A]">
                  {formatINR(financeSnapshot.emergencySaved)}
                </strong>
              </div>
            </div>
          </SurfaceCard>

          {/* Preview All 4 Verdict Cards */}
          <SurfaceCard className="p-5">
            <h2 className="font-display text-[15px] font-semibold text-[#123D32]">
              Preview decision outcomes
            </h2>
            <p className="mt-1 text-[12px] text-[#52605A]">
              Tap any card to test its actions in chat.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(
                [
                  ['skip_save', 'Skip & Save'],
                  ['cheaper_alt', 'Cheaper Swap'],
                  ['wait_24h', 'Wait 24 Hours'],
                  ['good_to_buy', 'Good Buy'],
                ] as [PauseOutcome, string][]
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => handlePreviewVerdict(code)}
                  className="px-3 py-2.5 rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] text-[12.5px] font-medium text-[#123D32] hover:bg-[#E8F5EE] hover:border-[#BFE3CE] transition-colors text-left"
                >
                  {label}
                </button>
              ))}
            </div>
          </SurfaceCard>

          {/* Active 24-hour reminders */}
          {waitlistReminders.length > 0 && (
            <SurfaceCard className="p-5">
              <h2 className="font-display text-[15px] font-semibold text-[#123D32]">
                24-hour cooling-off list
              </h2>
              <div className="mt-3 divide-y divide-[#ECF0ED]">
                {waitlistReminders.map((rem) => (
                  <div key={rem.id} className="py-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium text-[#202B27] truncate">
                        {rem.item} · <span className="tabular-nums">{formatINR(rem.amount)}</span>
                      </p>
                      <p className="text-[11.5px] text-[#7C5208] tabular-nums">
                        {formatCountdown(rem.remindAtMs, nowMs)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveWaitlistReminder(rem.id)}
                      aria-label={`Remove ${rem.item} reminder`}
                      className="h-7 w-7 rounded-lg flex items-center justify-center text-[#7B8781] hover:text-[#A63A31]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          {/* Total saved from Pause */}
          <SurfaceCard className="p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-[15px] font-semibold text-[#123D32]">
                Protected via Pause
              </h2>
              <span className="font-display text-[16px] font-bold tabular-nums text-[#16A36A]">
                {formatINR(totalPauseSavings)}
              </span>
            </div>
            <div className="mt-2.5 divide-y divide-[#ECF0ED] text-[12.5px]">
              {pauseHistory.slice(0, 3).map((rec) => (
                <div key={rec.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-[#52605A] truncate">
                    {rec.item}
                    {rec.goalName ? ` → ${rec.goalName}` : ''}
                  </span>
                  <span className="font-semibold tabular-nums text-[#123D32] shrink-0">
                    {rec.savedAmount > 0 ? formatINR(rec.savedAmount) : 'Bought'}
                  </span>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      </div>

      {/* Sub-Modals */}
      <SkipAndSweepModal
        open={Boolean(sweepVerdict)}
        onClose={() => setSweepVerdict(null)}
        verdict={sweepVerdict}
        goals={goals}
        onConfirmSweep={(goal, v) => {
          onRecordDecision(
            {
              id: `pd-${Date.now()}`,
              item: v.item,
              amount: v.amount,
              outcome: 'skip_save',
              savedAmount: v.potentialSavings > 0 ? v.potentialSavings : v.amount,
              goalName: goal.title,
              dateLabel: 'Today',
            },
            goal.id
          );
        }}
      />

      <CompareAlternativesModal
        open={Boolean(compareVerdict)}
        onClose={() => setCompareVerdict(null)}
        verdict={compareVerdict}
        onSaveSavings={(label, saved) => {
          onRecordDecision(
            {
              id: `pd-${Date.now()}`,
              item: label,
              amount: compareVerdict?.amount || saved,
              outcome: 'cheaper_alt',
              savedAmount: saved,
              goalName: goals[0]?.title,
              dateLabel: 'Today',
            },
            goals[0]?.id
          );
        }}
      />

      <MemoryDrawer
        open={memoryOpen}
        onClose={() => setMemoryOpen(false)}
        financeSnapshot={financeSnapshot}
        useMemory={useMemory}
        onToggleUseMemory={onToggleUseMemory}
        ownedItems={ownedItems}
        onAddOwnedItem={onAddOwnedItem}
        onRemoveOwnedItem={onRemoveOwnedItem}
        pauseHistory={pauseHistory}
      />

      <PauseVoiceModal
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        onConfirmToChat={(txt) => pushUserAndReply(txt)}
      />
    </div>
  );
};
