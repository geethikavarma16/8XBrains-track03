import {
  ExpenseCategory,
  IncomeSource,
  PaymentMethod,
  Transaction,
} from '../types/finance';

export const CANONICAL_EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills & Utilities',
  'Education',
  'Health',
  'Entertainment',
  'Travel',
  'Personal Care',
  'Other',
];

export const INCOME_SOURCES: IncomeSource[] = [
  'Salary',
  'Internship stipend',
  'Freelance income',
  'Allowance',
  'Business income',
  'Other income',
];

export type VoiceLang = 'en' | 'te' | 'tenglish';

export interface ParsedTransactionDraft {
  transaction_type: 'expense' | 'income';
  amount: number | null;
  currency: 'INR';
  description: string | null;
  category: ExpenseCategory;
  income_source: IncomeSource | null;
  payment_method: PaymentMethod;
  payment_method_detected: boolean;
  transaction_date: string; // YYYY-MM-DD
  confidence: 'high' | 'medium' | 'low';
  needs_clarification: boolean;
  clarification_question: string | null;
  looks_like_purchase_check: boolean;
}

export function getIsoToday(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateLabelFromIso(iso?: string): string {
  if (!iso) return 'Today';
  const today = getIsoToday();
  if (iso === today) return 'Today';
  const dt = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return iso;
  const now = new Date();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (
    dt.getFullYear() === yesterday.getFullYear() &&
    dt.getMonth() === yesterday.getMonth() &&
    dt.getDate() === yesterday.getDate()
  ) {
    return 'Yesterday';
  }
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function normalizeCategory(raw?: string | null): ExpenseCategory {
  if (!raw) return 'Other';
  const clean = raw.trim().toLowerCase();
  if (clean === 'food' || clean === 'food & dining' || clean === 'dining' || clean === 'meal') {
    return 'Food & Dining';
  }
  if (clean === 'groceries' || clean === 'grocery') return 'Groceries';
  if (clean === 'transport' || clean === 'commute' || clean === 'ride') return 'Transport';
  if (clean === 'shopping' || clean === 'clothes') return 'Shopping';
  if (clean === 'bills' || clean === 'bills & utilities' || clean === 'utilities') {
    return 'Bills & Utilities';
  }
  if (clean === 'education' || clean === 'study' || clean === 'fees') return 'Education';
  if (clean === 'health' || clean === 'medical' || clean === 'pharmacy') return 'Health';
  if (clean === 'entertainment' || clean === 'movie' || clean === 'movies') return 'Entertainment';
  if (clean === 'travel' || clean === 'trip' || clean === 'flight' || clean === 'hotel') {
    return 'Travel';
  }
  if (clean === 'personal care' || clean === 'grooming' || clean === 'skincare' || clean === 'salon') {
    return 'Personal Care';
  }
  return 'Other';
}

function parseAmount(text: string): number | null {
  const match = text.match(/(?:₹|rs\.?\s*|rupees?\s*|inr\s*)?(\d{1,7}(?:,\d{2,3})*)/i);
  if (!match) return null;
  const parsed = Number(match[1].replace(/,/g, ''));
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
}

function parseDateFromText(lower: string): string {
  const today = new Date();
  if (/(yesterday|ninna|రాత్రి|నిన్న)/.test(lower)) {
    const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    return `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  }
  return getIsoToday();
}

/**
 * Deterministic validation & extraction mirroring /backend/app/services/sarvam/.
 * Never invents missing values (returns needs_clarification when amount or description is missing).
 */
export function parseExpenseTextLocal(input: string, lang: VoiceLang = 'en'): ParsedTransactionDraft {
  const text = input.trim();
  const lower = text.toLowerCase();

  const amount = parseAmount(text);
  const transaction_date = parseDateFromText(lower);

  const isIncome =
    /(received|earned|got paid|salary|stipend|internship|freelance|allowance|pocket money|credited|bonus|vachindi|వచ్చింది|జీతం)/.test(
      lower
    ) && !/(spent|paid|bought|purchase|karchu|ichanu|ఖర్చు)/.test(lower);

  const looks_like_purchase_check =
    /(want to buy|should i buy|thinking of buying|konala|odda|buy or not|can i afford)/.test(lower);

  let payment_method: PaymentMethod = 'UPI';
  let payment_method_detected = false;
  if (/(cash|నగదు)/.test(lower)) {
    payment_method = 'Cash';
    payment_method_detected = true;
  } else if (/(card|credit|debit|కార్డు)/.test(lower)) {
    payment_method = 'Card';
    payment_method_detected = true;
  } else if (/(bank|transfer|neft|imps|account)/.test(lower)) {
    payment_method = 'Bank';
    payment_method_detected = true;
  } else if (/(upi|gpay|google pay|phonepe|paytm|bhim)/.test(lower)) {
    payment_method = 'UPI';
    payment_method_detected = true;
  }

  let category: ExpenseCategory = 'Other';
  let description: string | null = null;
  let income_source: IncomeSource | null = null;

  if (isIncome) {
    if (/(internship|stipend)/.test(lower)) {
      income_source = 'Internship stipend';
      description = 'Internship stipend';
    } else if (/(salary|జీతం)/.test(lower)) {
      income_source = 'Salary';
      description = 'Salary';
    } else if (/(freelance|client|project)/.test(lower)) {
      income_source = 'Freelance income';
      description = 'Freelance income';
    } else if (/(allowance|pocket money|parents|dad|mom)/.test(lower)) {
      income_source = 'Allowance';
      description = 'Allowance';
    } else if (/(business|shop|sales)/.test(lower)) {
      income_source = 'Business income';
      description = 'Business income';
    } else {
      income_source = 'Other income';
      description = null;
    }
  } else {
    if (/(lunch|dinner|breakfast|food|tiffin|chai|tea|coffee|snack|biryani|meal|pizza|dosa|idli|cafe|bhonam|భోజనం|లంచ్|టిఫిన్|టీ)/.test(lower)) {
      category = 'Food & Dining';
      const m = lower.match(/(lunch|dinner|breakfast|tiffin|chai|coffee|snack|biryani|pizza|dosa|idli|cafe|tea|food|meal)/);
      description = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Food & Dining';
    } else if (/(grocer|milk|vegetable|veggie|fruit|supermarket|mart|rice|kirana|కూరగాయలు|పాలు)/.test(lower)) {
      category = 'Groceries';
      description = /(milk|పాలు)/.test(lower)
        ? 'Milk & dairy'
        : /(vegetable|veggie|కూరగాయలు)/.test(lower)
          ? 'Vegetables'
          : 'Groceries';
    } else if (/(auto|cab|uber|ola|rapido|metro|bus|petrol|fuel|ride|transport|commute|ఆటో|బస్సు|పెట్రోల్)/.test(lower)) {
      category = 'Transport';
      const m = lower.match(/(auto|cab|uber|ola|rapido|metro|bus|petrol|fuel|ride)/);
      description = m ? `${m[1].charAt(0).toUpperCase() + m[1].slice(1)} ride` : 'Transport';
    } else if (/(travel|train|flight|ticket|hotel|trip|vacation)/.test(lower)) {
      category = 'Travel';
      const m = lower.match(/(train|flight|ticket|hotel|trip|vacation)/);
      description = m ? `${m[1].charAt(0).toUpperCase() + m[1].slice(1)} booking` : 'Travel';
    } else if (/(shirt|dress|bag|handbag|shoe|shop|amazon|myntra|clothes|watch|electronics|shopping)/.test(lower)) {
      category = 'Shopping';
      const m = lower.match(/(handbag|bag|shirt|dress|shoes|shoe|watch|clothes)/);
      description = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Shopping';
    } else if (/(bill|electric|internet|wifi|recharge|mobile|rent|broadband|water|gas|కరెంట్|బిల్లు)/.test(lower)) {
      category = 'Bills & Utilities';
      const m = lower.match(/(electricity|electric|internet|wifi|recharge|mobile|rent|broadband|water|gas)/);
      description = m ? `${m[1].charAt(0).toUpperCase() + m[1].slice(1)} bill` : 'Bill payment';
    } else if (/(book|course|tuition|college|exam|fee|stationery|notebook|class|education)/.test(lower)) {
      category = 'Education';
      const m = lower.match(/(book|course|tuition|college|exam|fee|stationery|notebook|class)/);
      description = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Education';
    } else if (/(medicine|doctor|pharmacy|health|tablet|hospital|clinic|checkup)/.test(lower)) {
      category = 'Health';
      description = 'Pharmacy / Health';
    } else if (/(movie|netflix|spotify|game|concert|cinema|outing)/.test(lower)) {
      category = 'Entertainment';
      const m = lower.match(/(movie|netflix|spotify|game|concert|cinema|outing)/);
      description = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Entertainment';
    } else if (/(haircut|salon|skincare|soap|shampoo|cosmetic|lipstick|grooming|personal care)/.test(lower)) {
      category = 'Personal Care';
      const m = lower.match(/(haircut|salon|skincare|soap|shampoo|cosmetic|lipstick|grooming)/);
      description = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Personal Care';
    }
  }

  // Only treat generic phrases as unclear when we couldn't extract a real description
  const hasOnlyGeneric = /^(i\s+)?(spent|paid|bought|received|got)(\s+(rs\.?|rupees?|₹|\d+|for|something|money|on|using|upi|cash|card|yesterday|today))*\s*\.?$/i.test(
    text
  );
  if (hasOnlyGeneric) {
    description = null;
  }

  let needs_clarification = false;
  let clarification_question: string | null = null;
  let confidence: 'high' | 'medium' | 'low' = 'high';

  if (amount === null) {
    needs_clarification = true;
    confidence = 'low';
    if (lang === 'tenglish') {
      clarification_question = isIncome
        ? 'Meeku entha amount vachindi?'
        : 'Meeru entha pay chesaru?';
    } else if (lang === 'te') {
      clarification_question = isIncome
        ? 'మీకు ఎంత మొత్తం వచ్చింది?'
        : 'మీరు ఎంత చెల్లించారు?';
    } else {
      clarification_question = isIncome
        ? 'How much did you receive?'
        : 'How much did you pay?';
    }
  } else if (!description) {
    needs_clarification = true;
    confidence = 'medium';
    if (lang === 'tenglish') {
      clarification_question = isIncome
        ? `₹${amount} ekkada nundi vachindi?`
        : `₹${amount} deniki spend chesaru?`;
    } else if (lang === 'te') {
      clarification_question = isIncome
        ? `₹${amount} ఎక్కడి నుండి వచ్చింది?`
        : `₹${amount} దేనికి ఖర్చు చేశారు?`;
    } else {
      clarification_question = isIncome
        ? `Where did you receive ₹${amount} from?`
        : `What did you spend ₹${amount} on?`;
    }
  }

  return {
    transaction_type: isIncome ? 'income' : 'expense',
    amount,
    currency: 'INR',
    description,
    category: isIncome ? 'Other' : category,
    income_source: isIncome ? income_source : null,
    payment_method,
    payment_method_detected,
    transaction_date,
    confidence,
    needs_clarification,
    clarification_question,
    looks_like_purchase_check,
  };
}

export function findDuplicateTransaction(
  candidate: {
    type: 'expense' | 'income';
    amount: number;
    title: string;
    category: ExpenseCategory;
    dateLabel: string;
    isoDate?: string;
  },
  existing: Transaction[],
  excludeId?: string
): Transaction | null {
  const candTitle = candidate.title.trim().toLowerCase();
  const candCat = normalizeCategory(candidate.category);
  const now = Date.now();
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  for (const tx of existing) {
    if (excludeId && tx.id === excludeId) continue;
    if (tx.type !== candidate.type) continue;
    if (Math.round(tx.amount) !== Math.round(candidate.amount)) continue;

    const sameDay =
      (candidate.isoDate && tx.isoDate && tx.isoDate === candidate.isoDate) ||
      tx.dateLabel === candidate.dateLabel ||
      (typeof tx.createdAtMs === 'number' && now - tx.createdAtMs <= ONE_DAY_MS);

    if (!sameDay) continue;

    const txTitle = tx.title.trim().toLowerCase();
    const txCat = normalizeCategory(tx.category);
    if (
      (candTitle && txTitle && (candTitle === txTitle || txTitle.includes(candTitle) || candTitle.includes(txTitle))) ||
      (candidate.type === 'expense' && candCat === txCat)
    ) {
      return tx;
    }
  }
  return null;
}

export function isTransactionInPeriod(
  tx: Transaction,
  period: 'all' | 'today' | 'week' | 'month'
): boolean {
  if (period === 'all') return true;
  if (period === 'today') {
    return tx.dateLabel === 'Today' || tx.isoDate === getIsoToday();
  }
  if (!tx.isoDate) {
    // Support legacy seed dates (e.g., "24 Dec", "Yesterday", "Today")
    if (tx.dateLabel === 'Today' || tx.dateLabel === 'Yesterday') return true;
    if (period === 'month') return true;
    const match = tx.dateLabel.match(/^(\d{1,2})\s+[A-Za-z]+/);
    if (match) {
      const day = Number(match[1]);
      return Math.abs(new Date().getDate() - day) <= 7;
    }
    return true;
  }
  const dt = new Date(`${tx.isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return true;
  const now = new Date();
  const diffDays = (now.getTime() - dt.getTime()) / (1000 * 60 * 60 * 24);
  if (period === 'week') return diffDays >= -1 && diffDays <= 7;
  return dt.getFullYear() === now.getFullYear() && dt.getMonth() === now.getMonth();
}

export function computeCategoryBreakdown(
  transactions: Transaction[]
): { category: ExpenseCategory; amount: number; count: number }[] {
  const map = new Map<ExpenseCategory, { amount: number; count: number }>();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (!isTransactionInPeriod(tx, 'month')) continue;
    const cat = normalizeCategory(tx.category);
    const prev = map.get(cat) || { amount: 0, count: 0 };
    map.set(cat, { amount: prev.amount + tx.amount, count: prev.count + 1 });
  }
  return Array.from(map.entries())
    .map(([category, stats]) => ({ category, ...stats }))
    .sort((a, b) => b.amount - a.amount);
}
