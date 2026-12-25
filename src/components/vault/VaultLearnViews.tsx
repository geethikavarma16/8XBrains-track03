import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Mic,
  PieChart,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sprout,
  Square,
  TrendingUp,
  Umbrella,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  QUIZ_QUESTIONS,
  SAFETY_TOPICS,
  VAULT_LESSONS,
  VaultLesson,
  VOICE_LEARN_ITEMS,
  VoiceLearnItem,
} from '../../data/vaultContent';
import { clampPercent, formatINR } from '../../utils/format';
import { ProgressBar, SurfaceCard } from '../ui/Primitives';

const LessonIcon: React.FC<{ iconKey: VaultLesson['iconKey']; className?: string }> = ({
  iconKey,
  className = 'h-5 w-5',
}) => {
  switch (iconKey) {
    case 'sprout':
      return <Sprout className={className} />;
    case 'scale':
      return <Scale className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'calendar':
      return <Calendar className={className} />;
    case 'trending':
      return <TrendingUp className={className} />;
    case 'shield':
      return <ShieldAlert className={className} />;
    case 'pie':
      return <PieChart className={className} />;
    case 'clock':
      return <Clock className={className} />;
    default:
      return <Umbrella className={className} />;
  }
};

const SubHeader: React.FC<{ title: string; subtitle: string; onBack: () => void }> = ({
  title,
  subtitle,
  onBack,
}) => (
  <div className="flex items-center gap-3">
    <button
      type="button"
      onClick={onBack}
      aria-label="Back to PennyVault"
      className="h-10 w-10 rounded-xl border border-[#DCE3DE] bg-white flex items-center justify-center text-[#123D32] hover:bg-[#E8F5EE] shrink-0"
    >
      <ArrowLeft className="h-4 w-4" />
    </button>
    <div className="min-w-0">
      <h1 className="font-display text-[22px] font-bold text-[#123D32] truncate">{title}</h1>
      <p className="text-[12.5px] text-[#52605A] truncate">{subtitle}</p>
    </div>
  </div>
);

/* ---------- 1. Learn Investing Library ---------- */
export const VaultLessonsView: React.FC<{
  completedLessonIds: string[];
  initialLessonId?: string | null;
  onToggleComplete: (id: string) => void;
  onBack: () => void;
}> = ({ completedLessonIds, initialLessonId = null, onToggleComplete, onBack }) => {
  const [activeLesson, setActiveLesson] = useState<VaultLesson | null>(() =>
    initialLessonId ? VAULT_LESSONS.find((l) => l.id === initialLessonId) || null : null
  );

  return (
    <div className="space-y-5">
      <SubHeader
        title="Investing made simple."
        subtitle={`${completedLessonIds.length} of ${VAULT_LESSONS.length} beginner lessons completed`}
        onBack={onBack}
      />

      <ProgressBar
        value={completedLessonIds.length}
        max={VAULT_LESSONS.length}
        tone="emerald"
        heightClass="h-2"
        label="Lesson progress"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {VAULT_LESSONS.map((lesson) => {
          const isDone = completedLessonIds.includes(lesson.id);
          return (
            <SurfaceCard
              key={lesson.id}
              className={`p-5 flex flex-col justify-between gap-4 ${
                isDone ? 'bg-[#F4FAF6] border-[#CFE6D8]' : 'bg-white'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[#E8F5EE] text-[#123D32] flex items-center justify-center shrink-0">
                    <LessonIcon iconKey={lesson.iconKey} />
                  </div>
                  {isDone && (
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#16A36A]">
                      <CheckCircle2 className="h-4 w-4" /> Done
                    </span>
                  )}
                </div>
                <h2 className="mt-3.5 font-display text-[16.5px] font-bold text-[#123D32]">
                  {lesson.title}
                </h2>
                <p className="mt-1.5 text-[13px] text-[#52605A] leading-relaxed">
                  {lesson.shortDesc}
                </p>
                <p className="mt-2.5 text-[12px] text-[#7B8781]">
                  {lesson.readTime}
                  <span aria-hidden="true"> · </span>
                  {lesson.level}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLesson(lesson)}
                className="w-full min-h-[40px] rounded-xl border border-[#DCE3DE] bg-white text-[13px] font-semibold text-[#123D32] hover:bg-[#E8F5EE] transition-colors"
              >
                Learn More
              </button>
            </SurfaceCard>
          );
        })}
      </div>

      {/* Lesson Reader Modal */}
      {activeLesson && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/50 backdrop-blur-[2px] p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveLesson(null)}
        >
          <div
            className="animate-sheet-in w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8E3] p-6 max-h-[88vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-medium text-[#16A36A]">
                  {activeLesson.level} · {activeLesson.readTime}
                </p>
                <h2 className="mt-1 font-display text-[21px] font-bold text-[#123D32]">
                  {activeLesson.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveLesson(null)}
                aria-label="Close lesson"
                className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F3F6F4]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-[14.5px] text-[#202B27] leading-relaxed">
              {activeLesson.paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>

            <div className="mt-4 rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4">
              <p className="text-[11.5px] font-semibold text-[#52605A]">Example in rupees</p>
              <p className="mt-1 text-[13.5px] text-[#202B27] leading-relaxed">
                {activeLesson.exampleInr}
              </p>
            </div>

            <div className="mt-3 rounded-xl bg-[#E8F5EE] border border-[#CFE6D8] p-4">
              <p className="text-[11.5px] font-semibold text-[#123D32]">Key takeaway</p>
              <p className="mt-1 text-[13.5px] font-medium text-[#123D32]">
                {activeLesson.takeaway}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActiveLesson(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#DCE3DE] text-[14px] font-medium"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleComplete(activeLesson.id);
                  setActiveLesson(null);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] inline-flex items-center gap-1.5"
              >
                <Check className="h-4 w-4" />
                {completedLessonIds.includes(activeLesson.id) ? 'Completed' : 'Mark as done'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------- 2. Risk Awareness & Scam Protection ---------- */
export const VaultSafetyView: React.FC<{ onBack: () => void }> = ({ onBack }) => (
  <div className="space-y-5">
    <SubHeader
      title="Invest Smart. Stay Safe."
      subtitle="Learn red flags calmly before risking your money"
      onBack={onBack}
    />

    {/* Special F&O Awareness Card */}
    <section className="rounded-2xl bg-[#FEF7E7] border border-[#F3D79B] p-6 space-y-2.5">
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-xl bg-white text-[#7C5208] flex items-center justify-center shrink-0 border border-[#F3D79B]">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div>
          <p className="text-[12px] font-semibold text-[#7C5208]">F&amp;O Risk Awareness</p>
          <h2 className="mt-0.5 font-display text-[18px] font-bold text-[#4E3303] leading-snug">
            High returns always come with risk. Understand the possibility of losses before trading.
          </h2>
        </div>
      </div>
      <p className="text-[13.5px] text-[#5C3E07] leading-relaxed pl-0 sm:pl-13">
        Futures and Options (F&amp;O) trading uses leverage, which means losses can grow rapidly.
        Do not treat trading as a guaranteed way to make money or replace steady income.
      </p>
    </section>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {SAFETY_TOPICS.map((topic) => (
        <SurfaceCard key={topic.id} className="p-5 space-y-2">
          <h3 className="font-display text-[16px] font-bold text-[#123D32]">{topic.title}</h3>
          <p className="text-[13.5px] text-[#202B27] leading-relaxed">{topic.warning}</p>
          <p className="pt-2 border-t border-[#ECF0ED] text-[12.5px] text-[#52605A] leading-relaxed">
            <strong className="font-semibold text-[#7C5208]">How to stay safe:</strong>{' '}
            {topic.howToSpot}
          </p>
        </SurfaceCard>
      ))}
    </div>
  </div>
);

/* ---------- 3. Practice Investment Simulator ---------- */
type ScenarioId = 'up' | 'flat' | 'down';

const SCENARIO_META: Record<
  ScenarioId,
  { label: string; badge: string; pct: number; lesson: string; savingRate: number }
> = {
  up: {
    label: 'Scenario A: Value increases',
    badge: 'Illustrative +12% swing',
    pct: 12,
    savingRate: 3,
    lesson:
      'Values can rise over time, but growth rarely moves in a straight line. Staying patient through dips matters.',
  },
  flat: {
    label: 'Scenario B: Value stays unchanged',
    badge: 'Illustrative 0% change',
    pct: 0,
    savingRate: 3,
    lesson:
      'Sometimes markets stay flat for months or years. With inflation, flat cash slowly loses purchasing power.',
  },
  down: {
    label: 'Scenario C: Value decreases',
    badge: 'Illustrative −15% drop',
    pct: -15,
    savingRate: 3,
    lesson:
      'Short-term losses are a normal part of investing. That is why emergency savings should stay separate from market risk.',
  },
};

export const VaultSimulatorView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [amount, setAmount] = useState(1000);
  const [scenario, setScenario] = useState<ScenarioId>('up');
  const [years, setYears] = useState(1);

  const meta = SCENARIO_META[scenario];
  // Simple hypothetical compounding illustration — explicitly labeled hypothetical!
  const endInvested = Math.round(amount * Math.pow(1 + meta.pct / 100, years));
  const endSavings = Math.round(amount * Math.pow(1 + meta.savingRate / 100, years));
  const diff = endInvested - amount;

  const handleReset = () => {
    setAmount(1000);
    setScenario('up');
    setYears(1);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <SubHeader
          title="Practice Simulator"
          subtitle="Virtual learning only · no real money involved"
          onBack={onBack}
        />
        <button
          type="button"
          onClick={handleReset}
          className="min-h-[40px] px-3 rounded-xl border border-[#DCE3DE] bg-white text-[13px] font-medium text-[#123D32] hover:bg-[#F3F6F4] inline-flex items-center gap-1.5 shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </button>
      </div>

      <div className="rounded-xl bg-[#FEF7E7] border border-[#F3D79B] px-4 py-3 text-[12.5px] text-[#7C5208]">
        Hypothetical practice simulation only — not a prediction, live market feed, broker account,
        or guaranteed return.
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <SurfaceCard className="lg:col-span-6 p-6 space-y-5">
          <div>
            <p className="text-[13px] font-semibold text-[#123D32]">Virtual practice amount</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {[500, 1000, 2500, 5000, 10000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  className={`px-3.5 py-2 rounded-xl text-[13.5px] font-semibold tabular-nums transition-colors ${
                    amount === val
                      ? 'bg-[#123D32] text-white'
                      : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
                  }`}
                >
                  {formatINR(val)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-[#123D32]">Choose a learning scenario</p>
            <div className="mt-2.5 space-y-2">
              {(['up', 'flat', 'down'] as ScenarioId[]).map((id) => {
                const s = SCENARIO_META[id];
                const isActive = scenario === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setScenario(id)}
                    className={`w-full rounded-xl border p-3.5 text-left transition-colors flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-[#E8F5EE] border-[#16A36A]'
                        : 'bg-white border-[#E2E8E3] hover:bg-[#F8FAF7]'
                    }`}
                  >
                    <span className="text-[13.5px] font-semibold text-[#123D32]">{s.label}</span>
                    <span
                      className={`text-[12px] font-medium tabular-nums ${
                        id === 'down' ? 'text-[#7C5208]' : 'text-[#52605A]'
                      }`}
                    >
                      {s.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[13px]">
              <label htmlFor="sim-time-range" className="font-semibold text-[#123D32]">
                Time passed (compounding effect)
              </label>
              <span className="font-bold tabular-nums text-[#123D32]">
                {years} {years === 1 ? 'year' : 'years'}
              </span>
            </div>
            <input
              id="sim-time-range"
              type="range"
              min={1}
              max={10}
              step={1}
              value={years}
              onChange={(e) => setYears(Number(e.target.value))}
              className="pw-slider mt-3"
            />
          </div>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-6 p-6 space-y-5 bg-[#F8FAF7]">
          <div>
            <p className="text-[12px] font-semibold text-[#52605A]">
              Hypothetical result after {years} {years === 1 ? 'year' : 'years'}
            </p>
            <p className="mt-1 font-display text-[38px] font-bold tracking-tight tabular-nums text-[#123D32] leading-none">
              {formatINR(endInvested)}
            </p>
            <p
              className={`mt-2 text-[13.5px] font-semibold tabular-nums ${
                diff < 0 ? 'text-[#A63A31]' : diff > 0 ? 'text-[#16A36A]' : 'text-[#52605A]'
              }`}
            >
              {diff > 0 ? `+${formatINR(diff)}` : diff < 0 ? `−${formatINR(Math.abs(diff))}` : 'No change'} vs starting {formatINR(amount)}
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-[#E2E8E3]">
            <div>
              <div className="flex justify-between text-[13px] mb-1">
                <span className="text-[#52605A]">Simple saving (illustrative 3%/yr)</span>
                <strong className="tabular-nums text-[#202B27]">{formatINR(endSavings)}</strong>
              </div>
              <ProgressBar
                value={endSavings}
                max={Math.max(endSavings, endInvested, amount)}
                tone="forest"
                heightClass="h-2.5"
              />
            </div>
            <div>
              <div className="flex justify-between text-[13px] mb-1">
                <span className="text-[#52605A]">Hypothetical scenario ({meta.pct}%)</span>
                <strong className="tabular-nums text-[#123D32]">{formatINR(endInvested)}</strong>
              </div>
              <ProgressBar
                value={endInvested}
                max={Math.max(endSavings, endInvested, amount)}
                tone={scenario === 'down' ? 'amber' : 'emerald'}
                heightClass="h-2.5"
              />
            </div>
          </div>

          <div className="rounded-xl bg-white border border-[#E2E8E3] p-4">
            <p className="text-[11.5px] font-semibold text-[#16A36A]">What you learned</p>
            <p className="mt-1 text-[13.5px] text-[#202B27] leading-relaxed">{meta.lesson}</p>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
};

/* ---------- 4. Interactive Financial Quiz ---------- */
export const VaultQuizView: React.FC<{
  bestScore: number;
  onSaveScore: (score: number) => void;
  onBack: () => void;
}> = ({ bestScore, onSaveScore, onBack }) => {
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const currentQ = QUIZ_QUESTIONS[idx];
  const answered = selected !== null;
  const isCorrect = selected === currentQ.correctIndex;

  const handleChoose = (optIdx: number) => {
    if (answered) return;
    setSelected(optIdx);
    if (optIdx === currentQ.correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = () => {
    if (idx + 1 >= QUIZ_QUESTIONS.length) {
      const finalScore = score;
      if (finalScore > bestScore) onSaveScore(finalScore);
      setFinished(true);
    } else {
      setIdx((i) => i + 1);
      setSelected(null);
    }
  };

  const handleRestart = () => {
    setIdx(0);
    setSelected(null);
    setScore(0);
    setFinished(false);
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <SubHeader
        title="Financial Quiz"
        subtitle={`Best score: ${bestScore} / ${QUIZ_QUESTIONS.length}`}
        onBack={onBack}
      />

      {!finished ? (
        <SurfaceCard className="p-6 space-y-5">
          <div className="flex items-center justify-between text-[12.5px] text-[#52605A] tabular-nums">
            <span>
              Question {idx + 1} of {QUIZ_QUESTIONS.length}
            </span>
            <span className="font-semibold text-[#123D32]">Score: {score}</span>
          </div>
          <ProgressBar
            value={idx + (answered ? 1 : 0)}
            max={QUIZ_QUESTIONS.length}
            tone="emerald"
            heightClass="h-2"
          />

          <h2 className="font-display text-[19px] font-bold text-[#123D32] leading-snug">
            {currentQ.question}
          </h2>

          <div className="space-y-2.5">
            {currentQ.options.map((opt, optIdx) => {
              let cls = 'bg-white border-[#E2E8E3] text-[#202B27] hover:bg-[#F8FAF7]';
              if (answered) {
                if (optIdx === currentQ.correctIndex) {
                  cls = 'bg-[#E8F5EE] border-[#16A36A] text-[#123D32] font-semibold';
                } else if (optIdx === selected) {
                  cls = 'bg-[#FDEEEC] border-[#D98B83] text-[#A63A31]';
                } else {
                  cls = 'bg-white border-[#ECF0ED] text-[#7B8781]';
                }
              }
              return (
                <button
                  key={optIdx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleChoose(optIdx)}
                  className={`w-full min-h-[48px] rounded-xl border px-4 py-3 text-left text-[14px] transition-colors ${cls}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {answered && (
            <div className="rounded-xl bg-[#F8FAF7] border border-[#E2E8E3] p-4 space-y-1.5">
              <p
                className={`text-[13px] font-bold ${
                  isCorrect ? 'text-[#16A36A]' : 'text-[#7C5208]'
                }`}
              >
                {isCorrect ? 'Correct!' : 'Good try — here is the simple answer:'}
              </p>
              <p className="text-[13.5px] text-[#202B27] leading-relaxed">
                {currentQ.explanation}
              </p>
            </div>
          )}

          {answered && (
            <button
              type="button"
              onClick={handleNext}
              className="w-full min-h-[46px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
            >
              {idx + 1 >= QUIZ_QUESTIONS.length ? 'See my score' : 'Next question'}
            </button>
          )}
        </SurfaceCard>
      ) : (
        <SurfaceCard className="p-8 text-center space-y-4">
          <div className="mx-auto h-16 w-16 rounded-full bg-[#E8F5EE] text-[#16A36A] flex items-center justify-center">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="font-display text-[24px] font-bold text-[#123D32]">
            You scored {score} / {QUIZ_QUESTIONS.length}
          </h2>
          <p className="text-[14px] text-[#52605A] max-w-sm mx-auto leading-relaxed">
            {score === QUIZ_QUESTIONS.length
              ? 'Awesome work! You have a strong grasp of beginner safety and investing basics.'
              : 'Every lesson helps build confidence. Revisit any topic in Investing made simple anytime.'}
          </p>
          <p className="text-[13px] font-semibold text-[#16A36A] tabular-nums">
            {clampPercent(score, QUIZ_QUESTIONS.length)}% quiz mastery
          </p>
          <div className="pt-2 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleRestart}
              className="min-h-[44px] px-5 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#123D32]"
            >
              Retake quiz
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-5 rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23]"
            >
              Back to PennyVault
            </button>
          </div>
        </SurfaceCard>
      )}
    </div>
  );
};

/* ---------- 5. Voice-Based Learning Preview (Planned Sarvam Flow) ---------- */
export const VaultVoiceLearnView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [stage, setStage] = useState<'ready' | 'listening' | 'answered'>('ready');
  const [activeItem, setActiveItem] = useState<VoiceLearnItem | null>(VOICE_LEARN_ITEMS[0]);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleSelectQuestion = (item: VoiceLearnItem) => {
    setActiveItem(item);
    setStage('listening');
    window.setTimeout(() => setStage('answered'), 650);
  };

  const handleSpeakToggle = () => {
    if (!activeItem || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(
      `${activeItem.localAnswer}. ${activeItem.englishMeaning}`
    );
    utter.lang = 'en-IN';
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <SubHeader
        title="Voice Learning"
        subtitle="Ask saving & investing questions in Telugu or English"
        onBack={onBack}
      />

      <SurfaceCard className="p-6 space-y-5">
        <div className="flex items-center justify-center gap-2 text-[11.5px] text-[#7B8781]">
          <span className={stage === 'listening' ? 'font-semibold text-[#123D32]' : ''}>
            Sarvam Saaras (STT)
          </span>
          <span aria-hidden="true">→</span>
          <span className={stage === 'answered' ? 'font-semibold text-[#123D32]' : ''}>
            Sarvam 105B
          </span>
          <span aria-hidden="true">→</span>
          <span className={isSpeaking ? 'font-semibold text-[#123D32]' : ''}>
            Sarvam Bulbul (TTS)
          </span>
        </div>

        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() =>
              stage === 'listening'
                ? setStage('ready')
                : handleSelectQuestion(activeItem || VOICE_LEARN_ITEMS[0])
            }
            aria-label={stage === 'listening' ? 'Stop preview' : 'Ask sample question'}
            className={`h-22 w-22 rounded-full flex items-center justify-center transition-all ${
              stage === 'listening'
                ? 'bg-[#A63A31] text-white scale-105'
                : 'bg-[#123D32] text-white hover:bg-[#0C2B23]'
            }`}
          >
            {stage === 'listening' ? (
              <Square className="h-6 w-6 fill-current" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>
          <p className="mt-3 text-[13.5px] text-[#52605A]">
            {stage === 'listening'
              ? 'Listening preview...'
              : 'Tap the mic or choose a question below to preview the answer'}
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {VOICE_LEARN_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectQuestion(item)}
              className={`px-3.5 py-2 rounded-xl text-[13px] font-medium transition-colors ${
                activeItem?.id === item.id && stage === 'answered'
                  ? 'bg-[#123D32] text-white'
                  : 'bg-[#F3F6F4] text-[#123D32] hover:bg-[#E8F5EE]'
              }`}
            >
              “{item.question}”
            </button>
          ))}
        </div>

        {activeItem && stage === 'answered' && (
          <div className="rounded-2xl bg-[#E8F5EE] border border-[#CFE6D8] p-5 space-y-3">
            <p className="text-[12px] font-semibold text-[#355A4D]">You asked: “{activeItem.question}”</p>
            <p className="text-[15.5px] font-semibold text-[#123D32] leading-relaxed">
              {activeItem.localAnswer}
            </p>
            <p className="pt-2 border-t border-[#CFE6D8] text-[13.5px] text-[#355A4D] leading-relaxed">
              {activeItem.englishMeaning}
            </p>
            <button
              type="button"
              onClick={handleSpeakToggle}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#123D32] hover:text-[#16A36A]"
            >
              {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {isSpeaking ? 'Stop audio' : 'Listen to explanation'}
            </button>
          </div>
        )}

        <p className="pt-3 border-t border-[#ECF0ED] text-[11.5px] text-[#7B8781] text-center leading-relaxed">
          Frontend preview only — live Sarvam AI voice integration is not yet connected.
        </p>
      </SurfaceCard>
    </div>
  );
};
