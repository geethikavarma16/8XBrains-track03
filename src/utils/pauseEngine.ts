import {
  FinanceSnapshot,
  OwnedItem,
  PauseLanguage,
  PauseOutcome,
  PauseVerdict,
  TrueCostInfo,
} from '../types/finance';
import { formatINR } from './format';

export interface PauseDraftState {
  item: string;
  amount: number | null;
  hasSimilar: 'yes' | 'no' | 'unsure' | null;
  existingNote: string;
  needType: 'need' | 'want' | 'impulse' | null;
  reason: string;
  isCreditOrEmi: boolean;
  tenureMonths: number | null;
  knownCharges: number | null;
  wantsCheaperOption: boolean;
}

export const EMPTY_PAUSE_DRAFT: PauseDraftState = {
  item: '',
  amount: null,
  hasSimilar: null,
  existingNote: '',
  needType: null,
  reason: '',
  isCreditOrEmi: false,
  tenureMonths: null,
  knownCharges: null,
  wantsCheaperOption: false,
};

/** Extract rupee amount cleanly from English or Tenglish text. */
export function extractAmount(text: string): number | null {
  const match = text.match(/(?:₹|rs\.?\s*|inr\s*)(\d{1,3}(?:,\d{3})+|\d{1,7})\b/i);
  if (match) {
    const val = Math.round(Number(match[1].replace(/,/g, '')));
    return Number.isFinite(val) && val > 0 ? val : null;
  }
  const plain = text.match(/\b(\d{1,3}(?:,\d{3})+|\d{2,7})\s*(?:rupees?|rs\.?|bucks|k)?\b/i);
  if (plain) {
    const raw = Number(plain[1].replace(/,/g, ''));
    const multiplier = /\bk\b/i.test(plain[0]) && raw < 100 ? 1000 : 1;
    const val = Math.round(raw * multiplier);
    if (val >= 10 && val <= 1000000) return val;
  }
  return null;
}

/** Extract clean purchase item noun phrase without inventing anything. */
export function extractItemName(text: string): string {
  const lower = text.toLowerCase();
  const knownItems: { pattern: RegExp; label: string }[] = [
    { pattern: /lipstick/, label: 'Lipstick' },
    { pattern: /handbag|purse|tote/, label: 'Handbag' },
    { pattern: /headphone|earbud|earphone|airpod/, label: 'Headphones / Earbuds' },
    { pattern: /sneaker|shoe|heel|sandal/, label: 'Shoes' },
    { pattern: /kurta|dress|saree|shirt|jeans|jacket|hoodie|top/, label: 'Clothing' },
    { pattern: /smartwatch|watch/, label: 'Watch' },
    { pattern: /phone|iphone|mobile|smartphone/, label: 'Phone' },
    { pattern: /laptop|tablet|ipad/, label: 'Laptop / Tablet' },
    { pattern: /perfume|fragrance|skincare|serum|cream/, label: 'Skincare / Beauty' },
    { pattern: /keyboard|mouse|speaker/, label: 'Gadget accessory' },
    { pattern: /biryani|pizza|food|coffee|swiggy|zomato|lunch|dinner/, label: 'Food order' },
  ];
  for (const entry of knownItems) {
    if (entry.pattern.test(lower)) return entry.label;
  }

  const buyMatch = text.match(
    /(?:buy|get|order|purchase|considering)\s+(?:a|an|this|some|new)?\s*([a-zA-Z][a-zA-Z\s]{2,26}?)(?:\s+(?:for|at|on|under|worth|costing|₹|rs)|[.?!,]|$)/i
  );
  if (buyMatch?.[1]) {
    const cleaned = buyMatch[1].trim();
    if (cleaned.length >= 2 && !/^(it|this|that|something)$/i.test(cleaned)) {
      return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    }
  }
  return '';
}

/** Deterministic True Cost calculation for credit / EMI / BNPL. */
export function computeTrueCost(
  price: number,
  tenureMonths: number | null,
  knownCharges: number | null,
  remainingFlexibleBudget: number
): TrueCostInfo {
  const months = tenureMonths && tenureMonths > 0 ? tenureMonths : 3;
  const chargesUnknown = knownCharges === null || !Number.isFinite(knownCharges);
  const totalRepayment = chargesUnknown ? price : price + Math.max(0, knownCharges);
  const monthlyInstallment = Math.round(totalRepayment / months);
  return {
    productPrice: price,
    isCreditOrEmi: true,
    tenureMonths: months,
    monthlyInstallment,
    knownCharges: chargesUnknown ? null : Math.max(0, knownCharges),
    totalRepayment: chargesUnknown ? undefined : totalRepayment,
    chargesUnknown,
    remainingBudgetAfterEmi: Math.max(0, remainingFlexibleBudget - monthlyInstallment),
  };
}

/** Deterministic rule engine returning one of the 4 Pause verdicts. */
export function evaluateVerdict(
  draft: PauseDraftState,
  snapshot: FinanceSnapshot,
  language: PauseLanguage
): PauseVerdict {
  const item = draft.item || 'this item';
  const amount = Math.max(0, Math.round(draft.amount || 0));
  const afterToday = snapshot.safeToSpendToday - amount;
  const afterFlex = Math.max(0, snapshot.remainingFlexibleBudget - amount);
  const pctOfSafeToday = Math.round((amount / Math.max(1, snapshot.safeToSpendToday)) * 100);
  const goalGap = Math.max(0, snapshot.emergencyTarget - snapshot.emergencySaved);

  const trueCost = draft.isCreditOrEmi
    ? computeTrueCost(
        amount,
        draft.tenureMonths,
        draft.knownCharges,
        snapshot.remainingFlexibleBudget
      )
    : undefined;

  let outcome: PauseOutcome;
  if (draft.wantsCheaperOption && draft.needType === 'need') {
    outcome = 'cheaper_alt';
  } else if (draft.hasSimilar === 'yes' && draft.needType !== 'need') {
    outcome = 'skip_save';
  } else if (draft.needType === 'need' && !draft.isCreditOrEmi && amount <= snapshot.safeToSpendToday * 1.4 && amount <= snapshot.remainingFlexibleBudget) {
    outcome = 'good_to_buy';
  } else if (draft.isCreditOrEmi || draft.needType === 'impulse' || amount >= 2000) {
    outcome = 'wait_24h';
  } else if (afterToday < 0 && draft.needType !== 'need') {
    outcome = 'skip_save';
  } else if (draft.wantsCheaperOption) {
    outcome = 'cheaper_alt';
  } else if (draft.needType === 'need') {
    outcome = 'good_to_buy';
  } else {
    outcome = 'wait_24h';
  }

  const invText =
    draft.hasSimilar === 'yes'
      ? draft.existingNote || `You already have a similar ${item.toLowerCase()} you use.`
      : draft.hasSimilar === 'no'
        ? `No similar ${item.toLowerCase()} recorded in your current items.`
        : 'Existing inventory not confirmed yet.';

  const safeCompare =
    amount <= snapshot.safeToSpendToday
      ? `${formatINR(amount)} fits inside your ${formatINR(snapshot.safeToSpendToday)} daily guide (${pctOfSafeToday}% of today).`
      : `${formatINR(amount)} is ${formatINR(amount - snapshot.safeToSpendToday)} above your ${formatINR(snapshot.safeToSpendToday)} daily guide.`;

  const goalImpact =
    outcome === 'good_to_buy'
      ? `Remaining flexible budget stays ${formatINR(afterFlex)}. Emergency Fund remains ${formatINR(snapshot.emergencySaved)}.`
      : `Keeping ${formatINR(amount)} covers ${Math.min(100, Math.round((amount / Math.max(1, goalGap)) * 100))}% of your remaining Emergency Fund gap (${formatINR(goalGap)}).`;

  const copies: Record<
    PauseOutcome,
    {
      title: string;
      action: string;
      en: string;
      tenglish: string;
      te: string;
      reasons: string[];
      savings: number;
    }
  > = {
    skip_save: {
      title: 'Skip & Save',
      action: `Protect ${formatINR(amount)} in a savings goal`,
      en: `Let's think about it for a moment. You already have similar items or this is above today's guide, so keeping ${formatINR(amount)} moves your Emergency Fund forward.`,
      tenglish: `Konchem wait cheddam! Mee daggara already similar item undi. Ee ${formatINR(amount)} ni save chesthe, nee Emergency Fund goal ki help avuthundi.`,
      te: `కొంచెం ఆలోచిద్దాం! మీ దగ్గర ఇప్పటికే ఇలాంటి వస్తువు ఉంది. ఈ ${formatINR(amount)} ఆదా చేస్తే మీ Emergency Fund లక్ష్యానికి సహాయపడుతుంది.`,
      reasons: [
        draft.hasSimilar === 'yes' ? 'You already own a similar item.' : 'Not marked as an urgent need.',
        `${formatINR(amount)} compared to ${formatINR(snapshot.safeToSpendToday)} Safe to Spend Today.`,
        'Skipping keeps your flexible monthly budget calm.',
      ],
      savings: amount,
    },
    cheaper_alt: {
      title: 'Cheaper Swap',
      action: 'Compare a lower-priced option you find',
      en: `Before spending ${formatINR(amount)}, compare it with a lower-cost option you have verified yourself. PennyWise does not invent product prices or store links.`,
      tenglish: `${formatINR(amount)} kharchu chese mundu, meeku telisina cheaper option tho compare cheyyandi. Fake prices memu chupinchamu.`,
      te: `${formatINR(amount)} ఖర్చు చేసే ముందు, మీకు తెలిసిన తక్కువ ధర ఎంపికతో పోల్చి చూడండి. మేము కల్పిత ధరలు చూపించము.`,
      reasons: [
        'Compare only real prices you see yourself.',
        'See exact rupee savings before deciding.',
        'Keep the utility while spending less.',
      ],
      savings: 0,
    },
    wait_24h: {
      title: 'Wait 24 Hours',
      action: 'Set a gentle 24-hour reminder',
      en: draft.isCreditOrEmi
        ? `Because this involves credit/EMI or a higher price (${formatINR(amount)}), a calm 24-hour pause helps check the true repayment cost without rush.`
        : `This feels like a non-urgent or higher-value buy (${formatINR(amount)}). Waiting 24 hours lets you see if you still want it tomorrow.`,
      tenglish: `Idi urgent kaadu anipistundi. 24 hours wait chesi chuddam — repu kuda kavali anipisthe appudu decide cheddam.`,
      te: `ఇది అత్యవసరం కానట్లు కనిపిస్తోంది. 24 గంటలు వేచి చూద్దాం — రేపు కూడా అవసరం అనిపిస్తే అప్పుడు నిర్ణయించుకోవచ్చు.`,
      reasons: [
        draft.isCreditOrEmi
          ? 'Involves credit card, EMI, or BNPL commitment.'
          : 'Higher-value or impulse-style purchase.',
        `Today's Safe to Spend is ${formatINR(snapshot.safeToSpendToday)}.`,
        'Most impulse urges fade naturally after one night.',
      ],
      savings: amount,
    },
    good_to_buy: {
      title: 'Good Buy',
      action: 'Continue thoughtfully if you still want it',
      en: `This covers a real need and fits within your current flexible budget (${formatINR(afterFlex)} left after this purchase). No rush either way.`,
      tenglish: `Idi mee real need ki match avuthundi, mariyu mee budget lo fit avuthundi. Purchase tarvata ${formatINR(afterFlex)} flexible budget untundi.`,
      te: `ఇది మీ నిజమైన అవసరానికి సరిపోతుంది మరియు మీ బడ్జెట్‌లోనే ఉంది. కొనుగోలు తర్వాత ${formatINR(afterFlex)} ఫ్లెక్సిబుల్ బడ్జెట్ మిగులుతుంది.`,
      reasons: [
        'Marked as a genuine need.',
        `Leaves ${formatINR(afterFlex)} in your flexible monthly budget.`,
        draft.hasSimilar === 'no' ? 'No duplicate item recorded.' : 'Fits comfortably within your plan.',
      ],
      savings: 0,
    },
  };

  const c = copies[outcome];
  const localText =
    language === 'te' ? c.te : language === 'tenglish' ? c.tenglish : c.en;

  return {
    outcome,
    title: c.title,
    item,
    amount,
    existingInventory: invText,
    safeToSpendComparison: safeCompare,
    potentialSavings: c.savings,
    recommendedAction: c.action,
    savingsGoalImpact: goalImpact,
    remainingBudgetAfterPurchase: afterFlex,
    summaryLocal: localText,
    summaryEn: c.en,
    reasonPoints: c.reasons,
    trueCost,
  };
}

/**
 * Deterministic one-question-at-a-time conversation engine.
 * Never repeats details already extracted from text or user memory!
 */
export function runPauseTurn(
  userText: string,
  prevDraft: PauseDraftState,
  snapshot: FinanceSnapshot,
  ownedItems: OwnedItem[],
  useMemory: boolean,
  language: PauseLanguage
): {
  nextDraft: PauseDraftState;
  localText: string;
  enText: string;
  quickReplies: string[];
  verdict: PauseVerdict | null;
} {
  const lower = userText.toLowerCase();
  const next: PauseDraftState = { ...prevDraft };

  // 1. Capture item if not yet known
  const foundItem = extractItemName(userText);
  if (foundItem && !next.item) {
    next.item = foundItem;
  }

  // Check if user wants cheaper alternative comparison
  if (/(cheaper|less expensive|alternative|swap|budget option)/.test(lower)) {
    next.wantsCheaperOption = true;
  }

  // Check credit/EMI/BNPL keywords
  if (/(emi|credit card|bnpl|no cost|installment|pay later|simpl|lazypay)/.test(lower)) {
    next.isCreditOrEmi = true;
    const monthsMatch = lower.match(/(\d{1,2})\s*(?:months?|mo|emis?)/);
    if (monthsMatch) {
      next.tenureMonths = Number(monthsMatch[1]);
    }
  }

  // 2. Capture amount if present
  const foundAmount = extractAmount(userText);
  if (foundAmount !== null && next.amount === null) {
    next.amount = foundAmount;
  } else if (foundAmount !== null && prevDraft.amount !== null && /(actually|change|make it|cost is|price is)/.test(lower)) {
    next.amount = foundAmount;
  }

  // 3. Capture ownership / duplicate answer if item known
  if (next.hasSimilar === null && prevDraft.item && prevDraft.amount !== null) {
    if (/\b(yes|yeah|yep|already|have two|have one|have 1|have 2|have 3|own|got one|unni|unnayi)\b/.test(lower)) {
      next.hasSimilar = 'yes';
      next.existingNote = userText.trim();
    } else if (/\b(no|nope|don't have|do not have|first one|broken|finished|ran out|ledu)\b/.test(lower)) {
      next.hasSimilar = 'no';
    }
  }

  // Check personal memory for matching owned items ONLY if user gave consent
  if (useMemory && next.item && next.hasSimilar === null) {
    const match = ownedItems.find((o) =>
      next.item.toLowerCase().includes(o.name.toLowerCase()) ||
      o.name.toLowerCase().includes(next.item.toLowerCase())
    );
    if (match) {
      next.hasSimilar = 'yes';
      next.existingNote = `From your memory: ${match.countLabel} ${match.name.toLowerCase()}.`;
    }
  }

  // 4. Capture need vs want / impulse
  if (next.needType === null) {
    if (/(just liked|browsing|sale|offer|impulse|pretty|cool|cute|shade|treat|want|mood|craving)/.test(lower)) {
      next.needType = /(sale|offer|impulse|browsing)/.test(lower) ? 'impulse' : 'want';
      next.reason = userText.trim();
    } else if (/(really need|broken|essential|urgent|office|exam|college|daily use|necessary|must)/.test(lower)) {
      next.needType = 'need';
      next.reason = userText.trim();
    }
  }

  // Helper to localize short questions cleanly
  const pick = (en: string, tenglish: string, te: string) => ({
    enText: en,
    localText: language === 'te' ? te : language === 'tenglish' ? tenglish : en,
  });

  // Handle "Help me avoid impulse spending" opener warmly
  if (/avoid impulse/.test(lower) && !next.item) {
    const c = pick(
      'Happy to help! Tell me one thing you are tempted to buy today, and we will walk through it together.',
      'Chala manchi idea! Eeroju em konali anipistundo cheppandi, kalisi calm ga chuddam.',
      'చాలా మంచి ఆలోచన! ఈరోజు ఏం కొనాలని అనిపిస్తుందో చెప్పండి, కలిసి ప్రశాంతంగా చూద్దాం.'
    );
    return {
      nextDraft: next,
      ...c,
      quickReplies: ['I want to buy a lipstick', 'Headphones for ₹2,500', 'Sneakers on sale for ₹1,800'],
      verdict: null,
    };
  }

  // Question 1: Missing item
  if (!next.item) {
    const c = pick(
      'Hey! What are you thinking of buying today?',
      'Hey! Eeroju em konali ani alochistunnaru?',
      'హేయ్! ఈరోజు మీరు ఏం కొనాలని ఆలోచిస్తున్నారు?'
    );
    return {
      nextDraft: next,
      ...c,
      quickReplies: ['I want to buy a lipstick', 'Headphones for ₹2,500', 'A handbag for ₹600'],
      verdict: null,
    };
  }

  // Question 2: Missing amount
  if (next.amount === null) {
    const c = pick(
      'Nice! How much does it cost?',
      `Bagundi! Deeni price entha (${next.item})?`,
      `బాగుంది! ఈ ${next.item} ధర ఎంత?`
    );
    return {
      nextDraft: next,
      ...c,
      quickReplies: ['₹600', '₹1,200', '₹2,500 on EMI'],
      verdict: null,
    };
  }

  // Question 3: Existing similar item (skipped automatically if memory already matched!)
  if (next.hasSimilar === null) {
    const c = pick(
      `Do you already have a similar ${next.item.toLowerCase()} that you use?`,
      `Mee daggara already ide lanti ${next.item.toLowerCase()} unda?`,
      `మీ దగ్గర ఇప్పటికే ఇలాంటి ${next.item} ఉందా?`
    );
    return {
      nextDraft: next,
      ...c,
      quickReplies: ['Yes, I already have two', 'Yes, I have one', 'No, I don’t have one'],
      verdict: null,
    };
  }

  // Question 4: Need vs Want / Browsing
  if (next.needType === null) {
    const prefix =
      next.existingNote && next.existingNote.startsWith('From your memory:')
        ? `I remember you already have ${next.existingNote.replace('From your memory: ', '').replace(/\.$/, '')}. `
        : 'Got it! ';
    const c = pick(
      `${prefix}Is this something you really need, or something you liked while browsing?`,
      `${prefix}Idi meeku nijanga avasarama, leda browse chesthunnappudu nachinda?`,
      `${prefix}ఇది మీకు నిజంగా అవసరమా, లేక బ్రౌజ్ చేస్తున్నప్పుడు నచ్చిందా?`
    );
    return {
      nextDraft: next,
      ...c,
      quickReplies: ['I just liked the shade / look', 'Saw it on sale while browsing', 'Yes, I really need it'],
      verdict: null,
    };
  }

  // All key info collected -> Produce deterministic Verdict!
  const verdict = evaluateVerdict(next, snapshot, language);
  return {
    nextDraft: next,
    localText: verdict.summaryLocal,
    enText: verdict.summaryEn,
    quickReplies: [],
    verdict,
  };
}

/** Build any of the 4 sample verdict cards on demand for clear previewing. */
export function buildSampleVerdict(
  outcome: PauseOutcome,
  snapshot: FinanceSnapshot,
  language: PauseLanguage
): PauseVerdict {
  const sampleMap: Record<PauseOutcome, PauseDraftState> = {
    skip_save: {
      item: 'Lipstick',
      amount: 1200,
      hasSimilar: 'yes',
      existingNote: 'You already own two similar lipsticks.',
      needType: 'want',
      reason: 'Liked the shade while browsing.',
      isCreditOrEmi: false,
      tenureMonths: null,
      knownCharges: null,
      wantsCheaperOption: false,
    },
    cheaper_alt: {
      item: 'Everyday Tote Bag',
      amount: 1499,
      hasSimilar: 'no',
      existingNote: '',
      needType: 'need',
      reason: 'Current bag zipper broke.',
      isCreditOrEmi: false,
      tenureMonths: null,
      knownCharges: null,
      wantsCheaperOption: true,
    },
    wait_24h: {
      item: 'Wireless Headphones',
      amount: 2500,
      hasSimilar: 'no',
      existingNote: '',
      needType: 'impulse',
      reason: 'Spotted an EMI banner during a sale.',
      isCreditOrEmi: true,
      tenureMonths: 3,
      knownCharges: null,
      wantsCheaperOption: false,
    },
    good_to_buy: {
      item: 'Desk Lamp (Study)',
      amount: 450,
      hasSimilar: 'no',
      existingNote: '',
      needType: 'need',
      reason: 'Old lamp stopped working.',
      isCreditOrEmi: false,
      tenureMonths: null,
      knownCharges: null,
      wantsCheaperOption: false,
    },
  };
  return evaluateVerdict(sampleMap[outcome], snapshot, language);
}
