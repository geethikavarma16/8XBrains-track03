import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  FlaskConical,
  HelpCircle,
  Mic,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { SavingsGoal } from '../types/finance';
import { QUIZ_QUESTIONS, VAULT_LESSONS } from '../data/vaultContent';
import { clampPercent, formatINR } from '../utils/format';
import { ProgressBar, SurfaceCard } from './ui/Primitives';
import { VaultGoalsView } from './vault/VaultGoalsView';
import {
  VaultLessonsView,
  VaultQuizView,
  VaultSafetyView,
  VaultSimulatorView,
  VaultVoiceLearnView,
} from './vault/VaultLearnViews';

type VaultSubView = 'home' | 'goals' | 'learn' | 'safety' | 'simulator' | 'quiz' | 'voice';

interface PennyVaultScreenProps {
  goals: SavingsGoal[];
  monthlySavedThisMonth: number;
  monthlySavingsTarget: number;
  completedLessonIds: string[];
  quizBestScore: number;
  onAddGoalContribution: (goalId: string, amount: number) => void;
  onCreateGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onUpdateGoal: (goal: SavingsGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onToggleLessonComplete: (lessonId: string) => void;
  onSaveQuizScore: (score: number) => void;
}

export const PennyVaultScreen: React.FC<PennyVaultScreenProps> = ({
  goals,
  monthlySavedThisMonth,
  monthlySavingsTarget,
  completedLessonIds,
  quizBestScore,
  onAddGoalContribution,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
  onToggleLessonComplete,
  onSaveQuizScore,
}) => {
  const [view, setView] = useState<VaultSubView>('home');
  const [goalBucketFilter, setGoalBucketFilter] = useState<'all' | SavingsGoal['tier']>('all');
  const [initialLessonId, setInitialLessonId] = useState<string | null>(null);

  const openGoals = (bucket: 'all' | SavingsGoal['tier'] = 'all') => {
    setGoalBucketFilter(bucket);
    setView('goals');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLesson = (lessonId: string | null = null) => {
    setInitialLessonId(lessonId);
    setView('learn');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goSubView = (next: VaultSubView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sub-views with native-feeling Back navigation
  if (view === 'goals') {
    return (
      <VaultGoalsView
        goals={goals}
        initialBucketFilter={goalBucketFilter}
        onBack={() => goSubView('home')}
        onAddContribution={onAddGoalContribution}
        onCreateGoal={onCreateGoal}
        onUpdateGoal={onUpdateGoal}
        onDeleteGoal={onDeleteGoal}
      />
    );
  }
  if (view === 'learn') {
    return (
      <VaultLessonsView
        completedLessonIds={completedLessonIds}
        initialLessonId={initialLessonId}
        onToggleComplete={onToggleLessonComplete}
        onBack={() => goSubView('home')}
      />
    );
  }
  if (view === 'safety') {
    return <VaultSafetyView onBack={() => goSubView('home')} />;
  }
  if (view === 'simulator') {
    return <VaultSimulatorView onBack={() => goSubView('home')} />;
  }
  if (view === 'quiz') {
    return (
      <VaultQuizView
        bestScore={quizBestScore}
        onSaveScore={onSaveQuizScore}
        onBack={() => goSubView('home')}
      />
    );
  }
  if (view === 'voice') {
    return <VaultVoiceLearnView onBack={() => goSubView('home')} />;
  }

  // Derived home screen values (safe fallback if user skipped goal creation during onboarding)
  const fallbackSafetyGoal: SavingsGoal = {
    id: 'fallback-safety',
    tier: 'Safety Cushion',
    title: 'Emergency Fund',
    subtitle: 'Set a target to start tracking',
    saved: 0,
    target: Math.max(1000, monthlySavingsTarget * 3),
    monthlyContribution: monthlySavingsTarget,
    horizonLabel: 'Starter goal',
    description: 'Create your first savings goal inside PennyVault.',
  };
  const safetyGoal =
    goals.find((g) => g.tier === 'Safety Cushion') || goals[0] || fallbackSafetyGoal;
  const midTermGoal =
    goals.find((g) => g.tier === '3–5 Year Goals') ||
    goals[1] || {
      id: 'fallback-midterm',
      tier: '3–5 Year Goals',
      title: 'Medium-Term Goal',
      subtitle: 'Add a 3–5 year plan',
      saved: 0,
      target: 25000,
      monthlyContribution: 0,
      horizonLabel: '3–5 years',
      description: 'Plan education, travel, or laptop goals here.',
    };

  const monthlyPct = clampPercent(monthlySavedThisMonth, monthlySavingsTarget);
  const learnPct = clampPercent(completedLessonIds.length, VAULT_LESSONS.length);

  // Circular progress ring for Savings Overview Card
  const r = 38;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - monthlyPct / 100);

  // Personalized recommendations based strictly on user goals & completed lessons (no buy/sell advice!)
  const recommendations = [
    ...(clampPercent(safetyGoal.saved, safetyGoal.target) < 50
      ? [
          {
            id: 'why-emergency-first',
            title: 'Start with emergency funds',
            detail: `Your ${safetyGoal.title} is at ${clampPercent(safetyGoal.saved, safetyGoal.target)}%. Learn why protecting essentials comes first.`,
          },
        ]
      : []),
    {
      id: 'saving-vs-investing',
      title: 'Saving vs investing',
      detail: 'Understand when to keep rupees safe vs when long-term learning makes sense.',
    },
    {
      id: 'what-are-mutual-funds',
      title: 'Mutual fund basics',
      detail: 'See how pooled baskets work in plain English before risking real money.',
    },
    {
      id: 'what-is-diversification',
      title: 'Risk and diversification',
      detail: 'Learn why avoiding single-bet tips protects beginners.',
    },
  ].slice(0, 3);

  return (
    <div className="space-y-6">
      {/* Main Heading */}
      <div>
        <p className="text-[12.5px] font-semibold text-[#16A36A]">PennyVault</p>
        <h1 className="mt-1 font-display text-[26px] sm:text-[30px] font-bold tracking-tight text-[#123D32] leading-tight">
          Grow your money knowledge.
        </h1>
        <p className="mt-1 text-[14px] text-[#52605A]">
          Start small, learn consistently and build a stronger financial future.
        </p>
      </div>

      {/* A. Savings Overview Card with Circular Progress */}
      <section
        aria-label="Savings Overview"
        className="bg-[#123D32] text-white rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-[0_12px_30px_rgba(18,61,50,0.14)]"
      >
        <div className="space-y-3 min-w-0">
          <div>
            <p className="text-[12.5px] font-medium text-[#B8DFCE]">
              Total tracked savings · Not a bank deposit
            </p>
            <p className="mt-1 font-display text-[40px] sm:text-[46px] font-bold tracking-tight tabular-nums leading-none">
              {formatINR(safetyGoal.saved)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-[#D7EAE1] tabular-nums">
            <span>
              Monthly target:{' '}
              <strong className="font-semibold text-white">
                {formatINR(monthlySavingsTarget)}
              </strong>
            </span>
            <span>
              Saved this month:{' '}
              <strong className="font-semibold text-[#6CE0AC]">
                {formatINR(monthlySavedThisMonth)}
              </strong>
            </span>
          </div>

          <p className="text-[13.5px] text-[#B8DFCE] leading-relaxed">
            {monthlyPct >= 100
              ? 'You reached your monthly savings target!'
              : monthlyPct >= 50
                ? "You're halfway towards your monthly savings target!"
                : 'Every small rupee added builds steady momentum.'}
          </p>

          <button
            type="button"
            onClick={() => openGoals('all')}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-white text-[#123D32] text-[13.5px] font-semibold hover:bg-[#E8F5EE] inline-flex items-center gap-2 transition-colors"
          >
            View Savings
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* Circular Progress Indicator */}
        <div className="relative h-[98px] w-[98px] shrink-0 flex items-center justify-center self-start sm:self-center">
          <svg className="h-full w-full -rotate-90" viewBox="0 0 98 98" aria-hidden="true">
            <circle
              cx="49"
              cy="49"
              r={r}
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="8"
            />
            <circle
              cx="49"
              cy="49"
              r={r}
              fill="none"
              stroke="#58D69E"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={offset}
              className="transition-all duration-300"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-[19px] font-bold tabular-nums text-white leading-none">
              {monthlyPct}%
            </span>
            <span className="mt-0.5 text-[10px] text-[#B8DFCE]">monthly</span>
          </div>
        </div>
      </section>

      {/* B. Three Financial Goal Buckets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* 1. Safety Cushion */}
        <SurfaceCard className="p-5 bg-[#E8F5EE] border-[#CFE6D8] flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11.5px] font-semibold text-[#123D32]">01. Safety Cushion</p>
                <h2 className="mt-0.5 font-display text-[18px] font-bold text-[#123D32]">
                  {safetyGoal.title}
                </h2>
              </div>
              <ShieldCheck className="h-5 w-5 text-[#16A36A] shrink-0" />
            </div>
            <p className="mt-1.5 text-[13px] text-[#355A4D] leading-relaxed">
              Build an emergency fund gradually for unexpected situations.
            </p>
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="font-display text-[22px] font-bold text-[#123D32]">
                  {formatINR(safetyGoal.saved)}
                </span>
                <span className="text-[12.5px] text-[#355A4D]">
                  of {formatINR(safetyGoal.target)}
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={safetyGoal.saved}
                  max={safetyGoal.target}
                  tone="emerald"
                  heightClass="h-2"
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openGoals('Safety Cushion')}
            className="w-full min-h-[42px] rounded-xl bg-white border border-[#CFE6D8] text-[13.5px] font-semibold text-[#123D32] hover:bg-[#F5FBF7] inline-flex items-center justify-center gap-1.5"
          >
            Open bucket
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </SurfaceCard>

        {/* 2. 3–5 Year Goals */}
        <SurfaceCard className="p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11.5px] font-semibold text-[#16A36A]">02. 3–5 Year Goals</p>
                <h2 className="mt-0.5 font-display text-[18px] font-bold text-[#123D32]">
                  {midTermGoal.title}
                </h2>
              </div>
              <Compass className="h-5 w-5 text-[#123D32] shrink-0" />
            </div>
            <p className="mt-1.5 text-[13px] text-[#52605A] leading-relaxed">
              Education, travel, laptop, or medium-term planned purchases.
            </p>
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="font-display text-[22px] font-bold text-[#123D32]">
                  {formatINR(midTermGoal.saved)}
                </span>
                <span className="text-[12.5px] text-[#52605A]">
                  of {formatINR(midTermGoal.target)}
                </span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={midTermGoal.saved}
                  max={midTermGoal.target}
                  tone="forest"
                  heightClass="h-2"
                />
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openGoals('3–5 Year Goals')}
            className="w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white text-[13.5px] font-semibold text-[#123D32] hover:bg-[#E8F5EE] inline-flex items-center justify-center gap-1.5"
          >
            Manage goals ({goals.filter((g) => g.tier === '3–5 Year Goals').length})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </SurfaceCard>

        {/* 3. Long-Term Growth (Education only — zero fictional returns!) */}
        <SurfaceCard className="p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11.5px] font-semibold text-[#16A36A]">03. Long-Term Growth</p>
                <h2 className="mt-0.5 font-display text-[18px] font-bold text-[#123D32]">
                  Learn before investing
                </h2>
              </div>
              <TrendingUp className="h-5 w-5 text-[#123D32] shrink-0" />
            </div>
            <p className="mt-1.5 text-[13px] text-[#52605A] leading-relaxed">
              Investing education, risk awareness, and long-term planning basics.
            </p>
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-2 tabular-nums">
                <span className="font-display text-[22px] font-bold text-[#123D32]">
                  {completedLessonIds.length} / {VAULT_LESSONS.length}
                </span>
                <span className="text-[12.5px] text-[#52605A]">lessons done</span>
              </div>
              <div className="mt-2">
                <ProgressBar
                  value={completedLessonIds.length}
                  max={VAULT_LESSONS.length}
                  tone="emerald"
                  heightClass="h-2"
                />
              </div>
              <p className="mt-1.5 text-[11.5px] text-[#7B8781] tabular-nums">
                {learnPct}% learning progress · education only
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openLesson(null)}
            className="w-full min-h-[42px] rounded-xl border border-[#DCE3DE] bg-white text-[13.5px] font-semibold text-[#123D32] hover:bg-[#E8F5EE] inline-flex items-center justify-center gap-1.5"
          >
            Start learning
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </SurfaceCard>
      </div>

      {/* Interactive Learning Tools Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => openLesson(null)}
          className="rounded-2xl bg-white border border-[#E2E8E3] p-4 text-left hover:bg-[#E8F5EE] hover:border-[#CFE6D8] transition-colors flex flex-col gap-2.5 min-h-[112px]"
        >
          <BookOpen className="h-5 w-5 text-[#123D32]" />
          <div>
            <p className="font-display text-[14.5px] font-bold text-[#123D32]">
              Investing made simple
            </p>
            <p className="text-[12px] text-[#52605A]">9 beginner guides</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => goSubView('safety')}
          className="rounded-2xl bg-[#FEF7E7] border border-[#F3D79B] p-4 text-left hover:bg-[#FDEFC9] transition-colors flex flex-col gap-2.5 min-h-[112px]"
        >
          <ShieldAlert className="h-5 w-5 text-[#7C5208]" />
          <div>
            <p className="font-display text-[14.5px] font-bold text-[#4E3303]">
              Invest Smart. Stay Safe.
            </p>
            <p className="text-[12px] text-[#7C5208]">Scams &amp; F&amp;O risks</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => goSubView('simulator')}
          className="rounded-2xl bg-white border border-[#E2E8E3] p-4 text-left hover:bg-[#E8F5EE] hover:border-[#CFE6D8] transition-colors flex flex-col gap-2.5 min-h-[112px]"
        >
          <FlaskConical className="h-5 w-5 text-[#16A36A]" />
          <div>
            <p className="font-display text-[14.5px] font-bold text-[#123D32]">
              Practice Simulator
            </p>
            <p className="text-[12px] text-[#52605A]">Virtual ₹1,000 scenarios</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => goSubView('quiz')}
          className="rounded-2xl bg-white border border-[#E2E8E3] p-4 text-left hover:bg-[#E8F5EE] hover:border-[#CFE6D8] transition-colors flex flex-col gap-2.5 min-h-[112px]"
        >
          <HelpCircle className="h-5 w-5 text-[#123D32]" />
          <div>
            <p className="font-display text-[14.5px] font-bold text-[#123D32]">
              Financial Quiz
            </p>
            <p className="text-[12px] text-[#52605A] tabular-nums">
              Best: {quizBestScore}/{QUIZ_QUESTIONS.length}
            </p>
          </div>
        </button>
      </div>

      {/* Personalized Learning Recommendations + Voice Learning Banner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <SurfaceCard className="lg:col-span-7 p-6">
          <h2 className="font-display text-[18px] font-bold text-[#123D32]">
            Recommended for You
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[#52605A]">
            Based on your savings goals — general education only, never buy/sell advice.
          </p>
          <div className="mt-3 divide-y divide-[#ECF0ED]">
            {recommendations.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => openLesson(rec.id)}
                className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAFBF9] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[14.5px] font-semibold text-[#123D32]">{rec.title}</p>
                  <p className="mt-0.5 text-[12.5px] text-[#52605A] leading-snug">{rec.detail}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#7B8781] shrink-0" />
              </button>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-5 p-6 bg-[#F4FAF6] border-[#CFE6D8] flex flex-col justify-between gap-4">
          <div>
            <p className="text-[12px] font-semibold text-[#16A36A]">Telugu + English learning</p>
            <h2 className="mt-1 font-display text-[19px] font-bold text-[#123D32]">
              Ask a money question aloud
            </h2>
            <p className="mt-1.5 text-[13.5px] text-[#355A4D] leading-relaxed">
              Preview questions like <span className="font-semibold">“SIP ante enti?”</span> with
              simple Telugu-English explanations.
            </p>
          </div>
          <button
            type="button"
            onClick={() => goSubView('voice')}
            className="w-full min-h-[46px] rounded-xl bg-[#123D32] text-white text-[14px] font-semibold hover:bg-[#0C2B23] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Mic className="h-4 w-4" />
            Try Voice Learning
          </button>
        </SurfaceCard>
      </div>

      {/* Core Message & SEBI Educational Disclaimer */}
      <div className="pt-2 text-center space-y-1.5">
        <p className="font-display text-[14px] font-semibold text-[#123D32]">
          Save with purpose. Learn before investing. Grow with confidence.
        </p>
        <p className="text-[11.5px] text-[#7B8781] max-w-2xl mx-auto leading-relaxed">
          PennyVault is strictly an educational feature and does not offer real investments, broker
          accounts, guaranteed returns, or personalized advice. Consult a SEBI-registered investment
          adviser before making real investment decisions.
        </p>
      </div>
    </div>
  );
};
