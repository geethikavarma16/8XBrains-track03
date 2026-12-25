import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Keyboard,
  Mic,
  Pencil,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ExpenseCategory,
  FinanceSnapshot,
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
  normalizeCategory,
  ParsedTransactionDraft,
  parseExpenseTextLocal,
  VoiceLang,
} from '../utils/expenseEngine';

interface VoiceAssistantModalProps {
  open: boolean;
  onClose: () => void;
  financeSnapshot: FinanceSnapshot;
  existingTransactions: Transaction[];
  preferredLanguage?: VoiceLang;
  onLogExpense: (tx: Transaction) => void;
  onRouteToPause: (promptText: string) => void;
  onOpenManualEntry: () => void;
}

type VoiceFlowStep =
  | 'ready'
  | 'listening'
  | 'transcribing'
  | 'processing'
  | 'recognized'
  | 'clarify'
  | 'confirm'
  | 'duplicate'
  | 'saved'
  | 'failed';

const VOICE_STATE_META: Record<VoiceFlowStep, { label: string; tone: string }> = {
  ready: { label: 'Ready to record', tone: 'text-[#52605A]' },
  listening: { label: 'Recording', tone: 'text-[#A63A31]' },
  transcribing: { label: 'Transcribing audio', tone: 'text-[#123D32]' },
  processing: { label: 'Understanding message', tone: 'text-[#123D32]' },
  recognized: { label: 'Review recognized text', tone: 'text-[#123D32]' },
  clarify: { label: 'Quick clarification', tone: 'text-[#7C5208]' },
  confirm: { label: 'Waiting for confirmation', tone: 'text-[#123D32]' },
  duplicate: { label: 'Duplicate check', tone: 'text-[#7C5208]' },
  saved: { label: 'Successfully saved', tone: 'text-[#16A36A]' },
  failed: { label: 'Failed or cancelled', tone: 'text-[#A63A31]' },
};

function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return window.btoa(binary);
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error?: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous?: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

const SAMPLE_PHRASES: { label: string; text: string; lang: VoiceLang }[] = [
  { label: 'Lunch ₹150 (UPI)', text: 'I spent 150 rupees on lunch using UPI.', lang: 'en' },
  { label: 'Tenglish ₹150', text: 'Nenu lunch ki 150 rupees spend chesanu.', lang: 'tenglish' },
  { label: 'Internship ₹5,000', text: 'I received 5000 rupees from my internship.', lang: 'en' },
  { label: 'Groceries ₹250', text: 'I spent 250 rupees on groceries.', lang: 'en' },
  { label: 'Unclear ₹200', text: 'I spent 200.', lang: 'en' },
];

const LANG_META: { code: VoiceLang; label: string; sttLang: string }[] = [
  { code: 'en', label: 'English', sttLang: 'en-IN' },
  { code: 'te', label: 'తెలుగు', sttLang: 'te-IN' },
  { code: 'tenglish', label: 'Tenglish', sttLang: 'en-IN' },
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({
  open,
  onClose,
  financeSnapshot,
  existingTransactions,
  preferredLanguage = 'en',
  onLogExpense,
  onRouteToPause,
  onOpenManualEntry,
}) => {
  const [step, setStep] = useState<VoiceFlowStep>('ready');
  const [lang, setLang] = useState<VoiceLang>(preferredLanguage);
  const [voicePlayback, setVoicePlayback] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recognizedText, setRecognizedText] = useState('');
  const [clarifyAnswer, setClarifyAnswer] = useState('');
  const [clarifyQuestion, setClarifyQuestion] = useState('');
  const [providerLabel, setProviderLabel] = useState<'local' | 'server' | 'sarvam'>('local');

  // Draft transaction fields
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftAmount, setDraftAmount] = useState('');
  const [draftCategory, setDraftCategory] = useState<ExpenseCategory>('Food & Dining');
  const [draftIncomeSource, setDraftIncomeSource] = useState<IncomeSource>('Other income');
  const [draftMethod, setDraftMethod] = useState<PaymentMethod>('UPI');
  const [draftDate, setDraftDate] = useState<string>(getIsoToday());
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [showPauseHint, setShowPauseHint] = useState(false);
  const [duplicateMatch, setDuplicateMatch] = useState<Transaction | null>(null);
  const [pendingTx, setPendingTx] = useState<Transaction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quickTyped, setQuickTyped] = useState('');

  const [sarvamConfigured, setSarvamConfigured] = useState(false);
  const [sarvamAuthFailed, setSarvamAuthFailed] = useState(false);
  const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [lastSpeechMsg, setLastSpeechMsg] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const liveTranscriptRef = useRef<string>('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const discardRecordingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setLang(preferredLanguage);
  }, [preferredLanguage]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sarvamConfigured?: boolean } | null) => {
        if (active && data) {
          setSarvamConfigured(Boolean(data.sarvamConfigured));
        }
      })
      .catch(() => {
        // Keep preview fallback silently when health endpoint is unreachable
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      recognitionRef.current?.stop();
      discardRecordingRef.current = true;
      mediaRecorderRef.current?.stop();
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      if (timerRef.current) window.clearInterval(timerRef.current);
      window.speechSynthesis?.cancel();
      audioRef.current?.pause();
      audioRef.current = null;
      setTtsState('idle');
      setLastSpeechMsg('');
      setStep('ready');
      setRecordingSeconds(0);
      setRecognizedText('');
      setClarifyAnswer('');
      setClarifyQuestion('');
      setIsEditingDetails(false);
      setDuplicateMatch(null);
      setPendingTx(null);
      setNotice(null);
      setShowPauseHint(false);
      setQuickTyped('');
    }
  }, [open]);

  useEffect(() => {
    if (step === 'listening') {
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [step]);

  if (!open) return null;

  const stopVoicePlayback = () => {
    window.speechSynthesis?.cancel();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setTtsState('idle');
  };

  const speakConfirmation = async (message: string, forcePlay = false) => {
    if (!forcePlay && !voicePlayback) return;
    stopVoicePlayback();
    setTtsState('loading');
    setNotice(null);
    try {
      const res = await fetch('/api/expense/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: message,
          language: lang === 'te' ? 'te-IN' : 'en-IN',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          connected?: boolean;
          audioBase64?: string;
          mimeType?: string;
        };
        if (data.connected && data.audioBase64) {
          const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
          audioRef.current = audio;
          audio.onended = () => setTtsState('idle');
          audio.onerror = () => {
            setTtsState('idle');
            setNotice('Voice audio could not play. You can continue reading the text summary.');
          };
          await audio.play();
          setTtsState('playing');
          return;
        }
      }
    } catch {
      // Fall back to optional browser speechSynthesis preview
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(message);
        utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
        utter.rate = 0.98;
        utter.onend = () => setTtsState('idle');
        utter.onerror = () => {
          setTtsState('idle');
          setNotice('Voice playback is unavailable on this device. Text summary is ready below.');
        };
        window.speechSynthesis.speak(utter);
        setTtsState('playing');
        return;
      } catch {
        // Silent fallback to text-only mode
      }
    }
    setTtsState('idle');
    setNotice('Voice playback is unavailable right now. You can continue in text-only mode.');
  };

  const applyParsedDraft = (parsed: ParsedTransactionDraft) => {
    setTxType(parsed.transaction_type);
    setDraftAmount(parsed.amount !== null ? String(parsed.amount) : '');
    setDraftTitle(parsed.description || '');
    setDraftCategory(normalizeCategory(parsed.category));
    setDraftIncomeSource(parsed.income_source || 'Other income');
    setDraftMethod(parsed.payment_method);
    setDraftDate(parsed.transaction_date || getIsoToday());
    setShowPauseHint(parsed.looks_like_purchase_check);

    if (parsed.needs_clarification && parsed.clarification_question) {
      setClarifyQuestion(parsed.clarification_question);
      setClarifyAnswer('');
      setStep('clarify');
      return;
    }

    setIsEditingDetails(false);
    setStep('confirm');

    const desc = parsed.description || (parsed.transaction_type === 'income' ? 'income' : 'expense');
    const speechMsg =
      parsed.transaction_type === 'income'
        ? `Your ₹${parsed.amount} income for ${desc} has been identified. Would you like to save it?`
        : lang === 'tenglish'
          ? `₹${parsed.amount} ni ${normalizeCategory(parsed.category)} category lo record cheyyala?`
          : `Your ₹${parsed.amount} ${desc} expense has been identified under ${normalizeCategory(parsed.category)}. Would you like to save it?`;
    setLastSpeechMsg(speechMsg);
    void speakConfirmation(speechMsg);
  };

  const analyzeTranscript = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) {
      setNotice('Please speak or type your expense sentence first.');
      return;
    }
    setNotice(null);
    setRecognizedText(clean);
    setStep('processing');

    const localBaseline = parseExpenseTextLocal(clean, lang);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch('/api/expense/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ transcript: clean, language: lang }),
      });

      if (res.ok) {
        const json = (await res.json()) as {
          fallback?: boolean;
          provider?: string;
          transaction_type?: 'expense' | 'income';
          amount?: number | null;
          description?: string | null;
          category?: ExpenseCategory;
          income_source?: IncomeSource | null;
          payment_method?: string | null;
          confidence?: 'high' | 'medium' | 'low';
        };

        if (!json.fallback && json.transaction_type) {
          setProviderLabel(json.provider === 'sarvam-105b' ? 'sarvam' : 'server');
          const resolvedAmount =
            typeof json.amount === 'number' && json.amount > 0 ? json.amount : null;
          const resolvedDesc = json.description?.trim() || null;
          const resolvedType = json.transaction_type;
          const needsClarify = resolvedAmount === null || resolvedDesc === null;
          const question =
            resolvedAmount === null
              ? resolvedType === 'income'
                ? 'How much did you receive?'
                : 'How much did you pay?'
              : resolvedDesc === null
                ? resolvedType === 'income'
                  ? `Where did you receive ₹${resolvedAmount} from?`
                  : `What did you spend ₹${resolvedAmount} on?`
                : null;

          const validMethod: PaymentMethod =
            json.payment_method === 'Cash' ||
            json.payment_method === 'Card' ||
            json.payment_method === 'Bank' ||
            json.payment_method === 'UPI'
              ? json.payment_method
              : localBaseline.payment_method;

          applyParsedDraft({
            transaction_type: resolvedType,
            amount: resolvedAmount,
            currency: 'INR',
            description: resolvedDesc,
            category: resolvedType === 'income' ? 'Other' : normalizeCategory(json.category),
            income_source:
              resolvedType === 'income'
                ? INCOME_SOURCES.includes(json.income_source as IncomeSource)
                  ? (json.income_source as IncomeSource)
                  : localBaseline.income_source || 'Other income'
                : null,
            payment_method: validMethod,
            payment_method_detected: Boolean(json.payment_method),
            transaction_date:
              typeof (json as { transaction_date?: string | null }).transaction_date === 'string' &&
              (json as { transaction_date?: string | null }).transaction_date
                ? ((json as { transaction_date?: string }).transaction_date as string)
                : localBaseline.transaction_date,
            confidence: json.confidence || 'medium',
            needs_clarification: needsClarify,
            clarification_question: question,
            looks_like_purchase_check: localBaseline.looks_like_purchase_check,
          });
          return;
        }
      }
    } catch {
      // Network unavailable — use honest deterministic local fallback
      setNotice('Could not reach the parsing server. Using on-device extraction preview.');
    } finally {
      window.clearTimeout(timeoutId);
    }

    setProviderLabel('local');
    window.setTimeout(() => {
      applyParsedDraft(localBaseline);
    }, 350);
  };

  const uploadRecordedAudioToSarvam = async (blob: Blob) => {
    setStep('transcribing');
    setNotice(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);
    try {
      const arrayBuf = await blob.arrayBuffer();
      const audioBase64 = bytesToBase64(new Uint8Array(arrayBuf));
      const activeLang = LANG_META.find((l) => l.code === lang) || LANG_META[0];
      const res = await fetch('/api/expense/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType: blob.type || 'audio/webm',
          filename: blob.type.includes('ogg') ? 'expense.ogg' : 'expense.webm',
          languageCode: lang === 'tenglish' ? 'unknown' : activeLang.sttLang,
          mode: 'codemix',
        }),
      });
      const data = (await res.json()) as {
        connected?: boolean;
        code?: string;
        transcript?: string;
        error?: string;
      };
      if (res.ok && data.transcript) {
        setSarvamAuthFailed(false);
        setProviderLabel('sarvam');
        setRecognizedText(data.transcript);
        setStep('recognized');
        return;
      }
      if (data.code === 'sarvam_auth_error') {
        setSarvamAuthFailed(true);
      }
      setNotice(
        data.error ||
          'Sorry, I couldn’t understand that audio. Please try again or enter your expense manually.'
      );
      setStep('failed');
    } catch {
      setNotice(
        'Voice transcription timed out or could not reach the server. No data was lost — try again or enter manually.'
      );
      setStep('failed');
    } finally {
      window.clearTimeout(timeoutId);
    }
  };

  const startListening = async (forceBrowserFallback = false) => {
    // Prefer real Sarvam Saaras audio upload when SARVAM_API_KEY is configured and not rejected
    if (
      !forceBrowserFallback &&
      sarvamConfigured &&
      !sarvamAuthFailed &&
      typeof MediaRecorder !== 'undefined' &&
      navigator.mediaDevices?.getUserMedia
    ) {
      setNotice(null);
      discardRecordingRef.current = false;
      audioChunksRef.current = [];
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
          if (discardRecordingRef.current) return;
          const recorded = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          if (recorded.size === 0) {
            setStep('ready');
            setNotice('No audio was captured. Please try speaking again or enter manually.');
            return;
          }
          void uploadRecordedAudioToSarvam(recorded);
        };
        recorder.start();
        setStep('listening');
        return;
      } catch {
        setNotice(
          'Microphone permission was denied. Allow mic access in browser settings or switch to Manual Entry.'
        );
        setStep('failed');
        return;
      }
    }

    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechCtor = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!SpeechCtor) {
      setNotice(
        'Microphone speech recognition is unavailable in this browser. Tap a sample phrase or use manual entry.'
      );
      return;
    }

    setNotice(null);
    liveTranscriptRef.current = '';
    const activeLangMeta = LANG_META.find((l) => l.code === lang) || LANG_META[0];
    const recognition = new SpeechCtor();
    recognition.lang = activeLangMeta.sttLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript || '';
        if (piece.trim()) parts.push(piece.trim());
      }
      const combined = parts.join(' ').trim();
      liveTranscriptRef.current = combined;
      if (combined) {
        setRecognizedText(combined);
      }
    };
    recognition.onerror = (err) => {
      if (err?.error === 'no-speech') {
        return;
      }
      setStep('failed');
      if (err?.error === 'not-allowed' || err?.error === 'permission-denied') {
        setNotice(
          'Microphone permission was denied. Allow mic access in browser settings or switch to Manual Entry.'
        );
      } else if (err?.error === 'network') {
        setNotice('Network error during speech capture. Check your connection or type below.');
      } else {
        setNotice('Could not capture voice input. Try again or tap a sample phrase below.');
      }
    };
    recognition.onend = () => {
      setStep((prev) => {
        if (prev !== 'listening') return prev;
        return liveTranscriptRef.current.trim() ? 'recognized' : 'ready';
      });
    };

    try {
      recognitionRef.current = recognition;
      setStep('listening');
      recognition.start();
    } catch {
      setStep('ready');
      setNotice('Unable to start microphone right now. Please try manual entry.');
    }
  };

  const stopListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRecordingRef.current = false;
      mediaRecorderRef.current.stop();
      return;
    }
    recognitionRef.current?.stop();
    const captured = liveTranscriptRef.current.trim() || recognizedText.trim();
    if (captured) {
      setRecognizedText(captured);
      setStep('recognized');
    } else {
      setStep('ready');
    }
  };

  const cancelListening = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardRecordingRef.current = true;
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    recognitionRef.current?.stop();
    setNotice('Recording cancelled. You can record again or enter manually.');
    setStep('failed');
  };

  const handleClarifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const answer = clarifyAnswer.trim();
    if (!answer) return;
    const combined = `${recognizedText} ${answer}`;
    void analyzeTranscript(combined);
  };

  const finalizeTransaction = (tx: Transaction) => {
    onLogExpense(tx);
    setDuplicateMatch(null);
    setPendingTx(null);
    setNotice(null);
    setStep('saved');
  };

  const handleConfirmSave = () => {
    const numAmount = Math.round(Number(draftAmount));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setIsEditingDetails(true);
      setNotice('Please enter a valid rupee amount before saving.');
      return;
    }

    const cleanTitle =
      draftTitle.trim() || (txType === 'income' ? draftIncomeSource : `${draftCategory} expense`);
    const dateLabel = formatDateLabelFromIso(draftDate);

    const tx: Transaction = {
      id: `tx-v-${Date.now()}`,
      title: cleanTitle,
      category: txType === 'income' ? 'Other' : draftCategory,
      amount: numAmount,
      type: txType,
      paymentMethod: draftMethod,
      dateLabel,
      timeLabel: currentTimeLabel(),
      isoDate: draftDate,
      note: `Voice entry: "${recognizedText}"`,
      source: 'voice',
      status: 'confirmed',
      incomeSource: txType === 'income' ? draftIncomeSource : undefined,
      createdAtMs: Date.now(),
    };

    const dup = findDuplicateTransaction(
      {
        type: txType,
        amount: numAmount,
        title: cleanTitle,
        category: tx.category,
        dateLabel,
        isoDate: draftDate,
      },
      existingTransactions
    );

    if (dup) {
      setDuplicateMatch(dup);
      setPendingTx(tx);
      setStep('duplicate');
      return;
    }

    finalizeTransaction(tx);
  };

  const amountNumeric = Number(draftAmount) > 0 ? Math.round(Number(draftAmount)) : 0;
  const projectedSafe =
    txType === 'expense'
      ? financeSnapshot.safeToSpendToday - amountNumeric
      : financeSnapshot.safeToSpendToday;
  const projectedFlexible =
    txType === 'expense'
      ? Math.max(0, financeSnapshot.remainingFlexibleBudget - amountNumeric)
      : financeSnapshot.remainingFlexibleBudget + amountNumeric;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/55 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-track-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
              <span className="font-semibold text-[#16A36A]">Voice Expense Tracker</span>
              <span aria-hidden="true" className="text-[#CBD4CE]">·</span>
              <span className={`font-medium ${VOICE_STATE_META[step].tone}`}>
                {VOICE_STATE_META[step].label}
              </span>
            </div>
            <h2
              id="voice-track-title"
              className="mt-0.5 font-display text-[21px] font-bold text-[#123D32] leading-tight"
            >
              Where did your money go today?
            </h2>
            <p className="mt-1 text-[13px] text-[#52605A]">
              Just speak or enter an expense. PennyWise will organize it for you.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice tracker"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4] shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Language & Optional Voice Response Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECF0ED]">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F1F5F2]">
            {LANG_META.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setLang(item.code)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors ${
                  lang === item.code
                    ? 'bg-white text-[#123D32] shadow-xs'
                    : 'text-[#52605A] hover:text-[#202B27]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setVoicePlayback((prev) => !prev)}
            aria-pressed={voicePlayback}
            className={`min-h-[34px] px-2.5 rounded-lg text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors ${
              voicePlayback
                ? 'bg-[#E8F5EE] text-[#123D32]'
                : 'text-[#52605A] hover:bg-[#F3F6F4]'
            }`}
          >
            {voicePlayback ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Voice reply {voicePlayback ? 'on' : 'off'}
          </button>
        </div>

        {/* STATE 1 & 2 — Ready & Listening */}
        {(step === 'ready' || step === 'listening') && (
          <div className="mt-6 flex flex-col items-center text-center">
            <button
              type="button"
              onClick={() => (step === 'listening' ? stopListening() : void startListening())}
              aria-label={step === 'listening' ? 'Stop recording' : 'Tap to speak'}
              className={`h-24 w-24 rounded-full flex items-center justify-center transition-all duration-200 ${
                step === 'listening'
                  ? 'bg-[#A63A31] text-white scale-105 shadow-[0_0_0_12px_rgba(166,58,49,0.12)]'
                  : 'bg-[#123D32] text-white hover:bg-[#0C2B23] shadow-[0_10px_24px_rgba(18,61,50,0.22)]'
              }`}
            >
              {step === 'listening' ? (
                <Square className="h-7 w-7 fill-current" />
              ) : (
                <Mic className="h-9 w-9" />
              )}
            </button>

            {step === 'listening' ? (
              <div className="mt-5 space-y-2">
                <div className="flex items-center justify-center gap-1.5 h-7" aria-hidden="true">
                  {[0, 0.12, 0.24, 0.36, 0.18, 0.08, 0.3].map((delay, idx) => (
                    <span
                      key={idx}
                      className="w-1 h-full rounded-full bg-[#A63A31] voice-bar"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
                <p className="font-display text-[16px] font-bold text-[#123D32]">
                  I&apos;m listening...
                </p>
                <p className="text-[13px] text-[#52605A] tabular-nums">
                  {formatTimer(recordingSeconds)} · {LANG_META.find((l) => l.code === lang)?.label}
                </p>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={cancelListening}
                    className="min-h-[40px] px-4 rounded-xl border border-[#DCE3DE] text-[13px] font-medium text-[#52605A] hover:bg-[#F3F6F4]"
                  >
                    Cancel recording
                  </button>
                  <button
                    type="button"
                    onClick={stopListening}
                    className="min-h-[40px] px-4 rounded-xl bg-[#123D32] text-white text-[13px] font-semibold hover:bg-[#0C2B23]"
                  >
                    Done speaking
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="mt-4 font-display text-[15.5px] font-bold text-[#123D32]">
                  Tap to speak about your expense.
                </p>
                <p className="mt-1 text-[13px] text-[#52605A] max-w-xs leading-relaxed">
                  Try saying <strong className="font-medium text-[#202B27]">“I spent 150 rupees on lunch.”</strong>{' '}
                  or <strong className="font-medium text-[#202B27]">“Nenu lunch ki 150 spend chesanu.”</strong>
                </p>

                <div className="mt-5 w-full space-y-2 text-left">
                  <p className="text-[12px] font-medium text-[#7B8781] text-center">
                    Or test a sample phrase
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {SAMPLE_PHRASES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          setLang(sample.lang);
                          setRecognizedText(sample.text);
                          setStep('recognized');
                        }}
                        className="px-3 py-2 rounded-xl bg-[#F3F6F4] hover:bg-[#E8F5EE] text-[12px] font-medium text-[#123D32] transition-colors"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!quickTyped.trim()) return;
                    setRecognizedText(quickTyped.trim());
                    setQuickTyped('');
                    setStep('recognized');
                  }}
                  className="mt-4 w-full flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={quickTyped}
                    onChange={(e) => setQuickTyped(e.target.value)}
                    placeholder="Type an expense or income sentence..."
                    className="flex-1 min-h-[44px] rounded-xl border border-[#DCE3DE] bg-[#F8FAF7] px-3.5 text-[14px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!quickTyped.trim()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#123D32] text-white text-[13.5px] font-medium hover:bg-[#0C2B23] disabled:opacity-40 whitespace-nowrap"
                  >
                    Next
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManualEntry();
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#123D32] hover:text-[#16A36A]"
                >
                  <Keyboard className="h-4 w-4" />
                  Use manual entry instead
                </button>
              </>
            )}
          </div>
        )}

        {/* STATE 3 & 4 — Transcribing & Understanding */}
        {(step === 'transcribing' || step === 'processing') && (
          <div className="mt-10 mb-8 flex flex-col items-center text-center space-y-4" role="status">
            <div className="h-14 w-14 rounded-2xl bg-[#E8F5EE] flex items-center justify-center">
              <div className="h-6 w-6 rounded-full border-2 border-[#123D32] border-t-transparent animate-spin" />
            </div>
            <div>
              <p className="font-display text-[17px] font-bold text-[#123D32]">
                {step === 'transcribing'
                  ? 'Transcribing your audio...'
                  : 'Understanding your expense...'}
              </p>
              <p className="mt-1 text-[13px] text-[#52605A]">
                {step === 'transcribing'
                  ? 'Converting speech securely via Sarvam Saaras.'
                  : 'Validating amount, category, and payment details safely.'}
              </p>
            </div>
          </div>
        )}

        {/* STATE 8 — Failed or Cancelled Recovery */}
        {step === 'failed' && (
          <div className="mt-6 py-4 text-center space-y-4">
            <div className="h-14 w-14 rounded-full bg-[#FEF7E7] text-[#7C5208] flex items-center justify-center mx-auto">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <p className="font-display text-[18px] font-bold text-[#123D32]">
                Recording wasn&apos;t completed
              </p>
              <p className="mt-1 text-[13.5px] text-[#52605A] max-w-sm mx-auto leading-relaxed">
                {notice || 'Nothing was saved or lost. You can try speaking again or switch to manual entry.'}
              </p>
            </div>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setSarvamAuthFailed(false);
                  setStep('ready');
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
              >
                Try again
              </button>
              {sarvamAuthFailed && (
                <button
                  type="button"
                  onClick={() => {
                    setNotice('Using browser speech preview until a valid SARVAM_API_KEY is set.');
                    setProviderLabel('local');
                    void startListening(true);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8F5EE] border border-[#CFE6D8] text-[14px] font-semibold text-[#123D32] hover:bg-[#DCEFE4] inline-flex items-center gap-1.5"
                >
                  <Mic className="h-4 w-4" />
                  Use browser mic
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenManualEntry();
                }}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#123D32] hover:bg-[#F3F6F4] inline-flex items-center gap-1.5"
              >
                <Keyboard className="h-4 w-4" />
                Manual entry
              </button>
            </div>
          </div>
        )}

        {/* STATE 4 — Speech Recognized (Editable before parsing) */}
        {step === 'recognized' && (
          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="ve-transcript" className="block text-[13px] font-semibold text-[#123D32]">
                Speech recognized — edit if needed
              </label>
              <textarea
                id="ve-transcript"
                rows={3}
                value={recognizedText}
                onChange={(e) => setRecognizedText(e.target.value)}
                className="mt-2 w-full rounded-2xl border border-[#DCE3DE] bg-[#F8FAF7] p-3.5 text-[15px] text-[#202B27] focus:bg-white focus:border-[#16A36A] outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setStep('ready')}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#52605A] hover:bg-[#F3F6F4]"
              >
                Re-record
              </button>
              <button
                type="button"
                onClick={() => void analyzeTranscript(recognizedText)}
                className="min-h-[44px] flex-1 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
              >
                Identify Transaction
              </button>
            </div>
          </div>
        )}

        {/* Smart Clarification — One short question at a time */}
        {step === 'clarify' && (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl bg-[#F4F7F5] border border-[#E6ECE8] px-4 py-3">
              <p className="text-[11.5px] font-medium text-[#52605A]">You said</p>
              <p className="mt-0.5 text-[14px] font-medium text-[#202B27]">“{recognizedText}”</p>
            </div>

            <div className="rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] p-4">
              <p className="text-[12px] font-semibold text-[#16A36A]">Quick question</p>
              <p className="mt-1 font-display text-[18px] font-bold text-[#123D32]">
                {clarifyQuestion}
              </p>
            </div>

            <form onSubmit={handleClarifySubmit} className="space-y-3">
              <input
                type="text"
                value={clarifyAnswer}
                onChange={(e) => setClarifyAnswer(e.target.value)}
                placeholder="Type your answer..."
                autoFocus
                className="w-full min-h-[46px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[15px] text-[#202B27] focus:border-[#16A36A] outline-none"
              />
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingDetails(true);
                    setStep('confirm');
                  }}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[13.5px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
                >
                  Edit manually
                </button>
                <button
                  type="submit"
                  disabled={!clarifyAnswer.trim()}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] disabled:opacity-40"
                >
                  Update Details
                </button>
              </div>
            </form>
          </div>
        )}

        {/* STATE 5 & 6 — Expense/Income Identified & Confirmation Card */}
        {step === 'confirm' && (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl bg-[#F4F7F5] border border-[#E6ECE8] px-4 py-2.5 flex items-center justify-between gap-2">
              <p className="text-[13px] text-[#52605A] truncate">“{recognizedText}”</p>
              <div className="flex items-center gap-2 shrink-0">
                {lastSpeechMsg && (
                  <button
                    type="button"
                    onClick={() =>
                      ttsState === 'playing'
                        ? stopVoicePlayback()
                        : void speakConfirmation(lastSpeechMsg, true)
                    }
                    disabled={ttsState === 'loading'}
                    aria-label={ttsState === 'playing' ? 'Stop voice reply' : 'Play voice reply'}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#16A36A] hover:text-[#123D32] whitespace-nowrap disabled:opacity-50"
                  >
                    {ttsState === 'playing' ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        Stop
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        {ttsState === 'loading' ? 'Loading...' : 'Play'}
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopVoicePlayback();
                    setStep('recognized');
                  }}
                  className="text-[12px] font-semibold text-[#123D32] hover:text-[#16A36A] whitespace-nowrap"
                >
                  Edit text
                </button>
              </div>
            </div>

            {showPauseHint && (
              <div className="rounded-xl bg-[#FEF7E7] border border-[#F3D79B] px-4 py-3 flex items-center justify-between gap-3">
                <p className="text-[12.5px] text-[#7C5208]">
                  Sounds like a planned purchase. Want to check it in Pause first?
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRouteToPause(recognizedText);
                  }}
                  className="text-[12.5px] font-semibold text-[#123D32] underline whitespace-nowrap"
                >
                  Open Pause
                </button>
              </div>
            )}

            {!isEditingDetails ? (
              <div
                className={`rounded-2xl border p-5 space-y-3.5 ${
                  txType === 'income'
                    ? 'bg-[#E8F5EE] border-[#CFE6D8]'
                    : 'bg-[#F8FAF7] border-[#DCE3DE]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-semibold text-[#16A36A]">
                      {txType === 'income' ? 'Income Detected' : 'Expense Detected'}
                    </p>
                    <p className="mt-0.5 font-display text-[20px] font-bold text-[#123D32]">
                      {draftTitle || (txType === 'income' ? draftIncomeSource : draftCategory)}
                    </p>
                  </div>
                  <span
                    className={`font-display text-[28px] font-bold tabular-nums ${
                      txType === 'income' ? 'text-[#16A36A]' : 'text-[#123D32]'
                    }`}
                  >
                    {txType === 'income' ? '+' : ''}
                    {amountNumeric > 0 ? formatINR(amountNumeric) : '₹0'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#DCE3DE] text-[13px]">
                  <div>
                    <span className="text-[#52605A]">
                      {txType === 'income' ? 'Source' : 'Category'}
                    </span>
                    <p className="font-semibold text-[#202B27]">
                      {txType === 'income' ? draftIncomeSource : draftCategory}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#52605A]">Payment Method</span>
                    <p className="font-semibold text-[#202B27]">{draftMethod}</p>
                  </div>
                  <div>
                    <span className="text-[#52605A]">Date</span>
                    <p className="font-semibold text-[#202B27]">{formatDateLabelFromIso(draftDate)}</p>
                  </div>
                  <div>
                    <span className="text-[#52605A]">
                      {txType === 'income' ? 'Flexible budget after' : 'Safe-to-Spend after'}
                    </span>
                    <p className="font-semibold tabular-nums text-[#123D32]">
                      {txType === 'income'
                        ? formatINR(projectedFlexible)
                        : formatINR(Math.max(0, projectedSafe))}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[#DCE3DE] bg-[#F8FAF7] p-4 space-y-3">
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EAF0EC]">
                  {(['expense', 'income'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTxType(mode)}
                      className={`min-h-[36px] rounded-lg text-[13px] font-semibold capitalize ${
                        txType === mode ? 'bg-white text-[#123D32] shadow-xs' : 'text-[#52605A]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div>
                  <label htmlFor="ve-amt" className="block text-[12.5px] font-medium text-[#202B27]">
                    Amount (₹)
                  </label>
                  <input
                    id="ve-amt"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={draftAmount}
                    onChange={(e) => setDraftAmount(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[18px] font-bold tabular-nums text-[#123D32] outline-none focus:border-[#16A36A]"
                  />
                </div>

                <div>
                  <label htmlFor="ve-desc" className="block text-[12.5px] font-medium text-[#202B27]">
                    Description
                  </label>
                  <input
                    id="ve-desc"
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    placeholder="e.g., Lunch, Metro ride, Internship"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-3.5 text-[14px] text-[#202B27] outline-none focus:border-[#16A36A]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="ve-cat-edit" className="block text-[12.5px] font-medium text-[#202B27]">
                      {txType === 'income' ? 'Income source' : 'Category'}
                    </label>
                    {txType === 'income' ? (
                      <select
                        id="ve-cat-edit"
                        value={draftIncomeSource}
                        onChange={(e) => setDraftIncomeSource(e.target.value as IncomeSource)}
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13px] text-[#202B27] outline-none"
                      >
                        {INCOME_SOURCES.map((src) => (
                          <option key={src} value={src}>
                            {src}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        id="ve-cat-edit"
                        value={draftCategory}
                        onChange={(e) => setDraftCategory(e.target.value as ExpenseCategory)}
                        className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13px] text-[#202B27] outline-none"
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
                    <label htmlFor="ve-pay-edit" className="block text-[12.5px] font-medium text-[#202B27]">
                      Payment method
                    </label>
                    <select
                      id="ve-pay-edit"
                      value={draftMethod}
                      onChange={(e) => setDraftMethod(e.target.value as PaymentMethod)}
                      className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-2.5 text-[13px] text-[#202B27] outline-none"
                    >
                      <option value="UPI">UPI</option>
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="Bank">Bank</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="ve-date-edit" className="block text-[12.5px] font-medium text-[#202B27]">
                    Date
                  </label>
                  <input
                    id="ve-date-edit"
                    type="date"
                    value={draftDate}
                    onChange={(e) => setDraftDate(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white px-3 text-[13.5px] text-[#202B27] outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => setIsEditingDetails((prev) => !prev)}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] bg-white text-[13.5px] font-medium text-[#202B27] hover:bg-[#F3F6F4] inline-flex items-center gap-1.5"
              >
                <Pencil className="h-3.5 w-3.5" />
                {isEditingDetails ? 'Done' : 'Edit Details'}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('ready')}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[13.5px] font-medium text-[#52605A] hover:bg-[#F3F6F4]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSave}
                  className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] inline-flex items-center gap-1.5"
                >
                  <Check className="h-4 w-4" />
                  Confirm &amp; Save
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Duplicate Detection Step */}
        {step === 'duplicate' && duplicateMatch && pendingTx && (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl bg-[#FEF7E7] border border-[#F3D79B] p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-[#7C5208] shrink-0 mt-0.5" />
              <div>
                <p className="font-display text-[16px] font-bold text-[#4E3303]">
                  Possible duplicate detected
                </p>
                <p className="mt-1 text-[13.5px] text-[#7C5208] leading-relaxed">
                  This looks similar to an expense you already recorded. Is this a new transaction?
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4 text-[13px] space-y-1">
              <p className="text-[#52605A]">Existing entry</p>
              <p className="font-semibold text-[#202B27] tabular-nums">
                {duplicateMatch.title} · {formatINR(duplicateMatch.amount)} ·{' '}
                {duplicateMatch.dateLabel} ({duplicateMatch.timeLabel})
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => finalizeTransaction(pendingTx)}
                className="w-full min-h-[46px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
              >
                Yes, Save New Expense
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateMatch(null);
                  setPendingTx(null);
                  setStep('ready');
                }}
                className="w-full min-h-[44px] rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F3F6F4]"
              >
                No, Keep Existing Transaction
              </button>
            </div>
          </div>
        )}

        {/* Saved Success Step */}
        {step === 'saved' && (
          <div className="mt-6 py-4 text-center space-y-3">
            <div className="h-14 w-14 rounded-full bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center mx-auto">
              <Check className="h-7 w-7" />
            </div>
            <h3 className="font-display text-[20px] font-bold text-[#123D32]">
              {txType === 'income' ? 'Income saved successfully!' : 'Expense saved successfully!'}
            </h3>
            <p className="text-[14px] text-[#52605A] tabular-nums">
              {draftTitle || (txType === 'income' ? draftIncomeSource : draftCategory)} (
              {formatINR(amountNumeric)}) is now confirmed. Your budget summary has been updated.
            </p>
            <div className="pt-3 flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setRecognizedText('');
                  setStep('ready');
                }}
                className="min-h-[42px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#123D32] hover:bg-[#F3F6F4]"
              >
                Track another
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-medium hover:bg-[#0C2B23]"
              >
                Back to Today
              </button>
            </div>
          </div>
        )}

        {notice && step !== 'failed' && (
          <p
            className="mt-4 rounded-xl bg-[#FEF7E7] border border-[#F3D79B] px-3.5 py-2.5 text-[12.5px] text-[#7C5208]"
            role="status"
          >
            {notice}
          </p>
        )}

        <p className="mt-5 pt-3 border-t border-[#ECF0ED] text-[11.5px] text-[#7B8781] text-center leading-relaxed">
          {providerLabel === 'sarvam'
            ? 'Powered by Sarvam AI (Saaras & 105B) via secure server proxy.'
            : providerLabel === 'server'
              ? 'Parsed via secure backend extractor. Sarvam Saaras live STT activates once SARVAM_API_KEY is added.'
              : 'Just speak. PennyWise understands. You stay in control of your money. Uses browser speech preview until SARVAM_API_KEY is connected on the server.'}
        </p>
      </div>
    </div>
  );
};
