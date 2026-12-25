import {
  ExpenseCategory,
  FinanceProfile,
  SavingsGoal,
  Transaction,
  UpcomingBill,
} from '../types/finance';
import { formatINR } from './format';
import { normalizeCategory } from './expenseEngine';

export interface SpendingInsightSummary {
  dailyAverage: number;
  topCategory: { category: ExpenseCategory; total: number; sharePct: number } | null;
  smallPurchaseCount: number;
  smallPurchaseTotal: number;
  insights: string[];
}

export interface HealthRatioItem {
  label: string;
  valueLabel: string;
  points: number;
  maxPoints: number;
}

export interface FinancialHealthSummary {
  fixedBurdenPct: number;
  budgetAdherencePct: number;
  emergencyProgressPct: number;
  savingsProgressPct: number;
  educationalScore: number | null;
  breakdown: HealthRatioItem[];
  disclaimer: string;
}

/**
 * Deterministic client-side mirror of backend/app/services/intelligence/*
 * so live mobile preview screens stay responsive and refresh immediately
 * after every confirmed transaction or profile update.
 */
export function computeSpendingInsights(
  transactions: Transaction[],
  referenceDate: Date = new Date()
): SpendingInsightSummary {
  const expenses = transactions.filter((t) => t.type === 'expense' && t.amount > 0);
  const byCategory = new Map<ExpenseCategory, number>();
  let total = 0;
  let smallCount = 0;
  let smallTotal = 0;

  for (const tx of expenses) {
    const cat = normalizeCategory(tx.category);
    byCategory.set(cat, (byCategory.get(cat) || 0) + tx.amount);
    total += tx.amount;
    if (tx.amount <= 200) {
      smallCount += 1;
      smallTotal += tx.amount;
    }
  }

  const daysElapsed = Math.max(1, referenceDate.getDate());
  const dailyAverage = Math.round(total / daysElapsed);

  let topCategory: SpendingInsightSummary['topCategory'] = null;
  for (const [category, amt] of byCategory.entries()) {
    if (!topCategory || amt > topCategory.total) {
      topCategory = {
        category,
        total: Math.round(amt),
        sharePct: total > 0 ? Math.round((amt / total) * 100) : 0,
      };
    }
  }

  const insights: string[] = [];
  if (topCategory) {
    insights.push(
      `Your highest spending category is ${topCategory.category} (${formatINR(topCategory.total)}, ${topCategory.sharePct}% of tracked expenses).`
    );
  } else {
    insights.push('Log a few expenses to unlock spending pattern insights.');
  }

  if (smallCount >= 3) {
    insights.push(
      `You made ${smallCount} small purchases (₹200 or less) totalling ${formatINR(smallTotal)}.`
    );
  }

  if (expenses.length > 0 && expenses.length < 7) {
    insights.push('Add more days of transactions to unlock week-over-week comparisons.');
  }

  return {
    dailyAverage,
    topCategory,
    smallPurchaseCount: smallCount,
    smallPurchaseTotal: Math.round(smallTotal),
    insights,
  };
}

export function computeFinancialHealth(
  profile: FinanceProfile,
  flexibleSpent: number,
  primaryGoal: SavingsGoal,
  unpaidBills: UpcomingBill[]
): FinancialHealthSummary {
  const income = Math.max(0, profile.monthlyIncome || 0);
  const fixed = Math.max(0, profile.fixedExpenses || 0);
  const flexibleBudget = Math.max(0, income - fixed - Math.max(0, profile.monthlySavingsGoal || 0));
  const reservedBills = unpaidBills
    .filter((b) => !b.paid && b.daysUntil <= 14)
    .reduce((sum, b) => sum + b.amount, 0);

  const fixedBurdenPct = income > 0 ? Math.round((fixed / income) * 100) : 0;
  const emergencyProgressPct =
    primaryGoal.target > 0
      ? Math.min(100, Math.round((primaryGoal.saved / primaryGoal.target) * 100))
      : 0;
  const savingsProgressPct = emergencyProgressPct;

  let budgetAdherencePct = 0;
  if (flexibleBudget > 0) {
    if (flexibleSpent <= flexibleBudget) {
      budgetAdherencePct = 100;
    } else {
      const overRatio = (flexibleSpent - flexibleBudget) / flexibleBudget;
      budgetAdherencePct = Math.max(0, Math.round(100 - overRatio * 100));
    }
  }

  const disclaimer =
    'Educational indicator based on your entered budget ratios — not a credit score (CIBIL) or formal financial assessment.';

  if (income <= 0) {
    return {
      fixedBurdenPct,
      budgetAdherencePct,
      emergencyProgressPct,
      savingsProgressPct,
      educationalScore: null,
      breakdown: [],
      disclaimer,
    };
  }

  const fixedPts = fixedBurdenPct <= 50 ? 30 : fixedBurdenPct <= 70 ? 18 : 6;
  const adherencePts = Math.round((budgetAdherencePct / 100) * 35);
  const emPts = Math.round((emergencyProgressPct / 100) * 25);
  const bufferPts = reservedBills <= Math.max(0, flexibleBudget - flexibleSpent) ? 10 : 4;
  const total = fixedPts + adherencePts + emPts + bufferPts;

  return {
    fixedBurdenPct,
    budgetAdherencePct,
    emergencyProgressPct,
    savingsProgressPct,
    educationalScore: total,
    breakdown: [
      {
        label: 'Fixed-obligation burden',
        valueLabel: `${fixedBurdenPct}% of income`,
        points: fixedPts,
        maxPoints: 30,
      },
      {
        label: 'Budget adherence',
        valueLabel: `${budgetAdherencePct}%`,
        points: adherencePts,
        maxPoints: 35,
      },
      {
        label: 'Safety cushion progress',
        valueLabel: `${emergencyProgressPct}%`,
        points: emPts,
        maxPoints: 25,
      },
      {
        label: 'Upcoming bill buffer',
        valueLabel: reservedBills > 0 ? formatINR(reservedBills) : 'Clear',
        points: bufferPts,
        maxPoints: 10,
      },
    ],
    disclaimer,
  };
}
