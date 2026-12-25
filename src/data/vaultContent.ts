import { SavingsGoal } from '../types/finance';

export interface VaultLesson {
  id: string;
  title: string;
  shortDesc: string;
  readTime: string;
  level: 'Beginner' | 'Intermediate';
  iconKey:
    | 'sprout'
    | 'scale'
    | 'layers'
    | 'calendar'
    | 'trending'
    | 'shield'
    | 'pie'
    | 'clock'
    | 'umbrella';
  paragraphs: string[];
  exampleInr: string;
  takeaway: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface SafetyTopic {
  id: string;
  title: string;
  warning: string;
  howToSpot: string;
}

export interface VoiceLearnItem {
  id: string;
  question: string;
  localAnswer: string;
  englishMeaning: string;
}

export const INITIAL_VAULT_GOALS: SavingsGoal[] = [
  {
    id: 'goal-1',
    tier: 'Safety Cushion',
    title: 'Emergency Fund',
    subtitle: 'For unexpected medical, job, or family needs',
    saved: 14200,
    target: 50000,
    monthlyContribution: 5000,
    horizonLabel: 'Priority 1 · Keep easily accessible',
    targetDate: '2027-08-01',
    description:
      'Build an emergency fund gradually so unexpected bills never push you into high-interest debt.',
  },
  {
    id: 'goal-2',
    tier: '3–5 Year Goals',
    title: 'Higher Education',
    subtitle: 'Tuition, certification, or coaching costs',
    saved: 8000,
    target: 40000,
    monthlyContribution: 2000,
    horizonLabel: '3–5 year horizon',
    targetDate: '2028-06-01',
    description:
      'Setting aside small monthly amounts for courses or exams reduces the need for education loans.',
  },
  {
    id: 'goal-3',
    tier: '3–5 Year Goals',
    title: 'New Laptop',
    subtitle: 'Work & study upgrade',
    saved: 9500,
    target: 45000,
    monthlyContribution: 2500,
    horizonLabel: 'Medium-term planned buy',
    targetDate: '2028-01-15',
    description:
      'Saving ahead helps you buy outright instead of taking long EMIs with hidden fees.',
  },
  {
    id: 'goal-4',
    tier: '3–5 Year Goals',
    title: 'Vacation',
    subtitle: 'Family or friends trip',
    saved: 4200,
    target: 20000,
    monthlyContribution: 1500,
    horizonLabel: '1–2 year planned goal',
    targetDate: '2027-11-01',
    description:
      'Travel feels even better when the whole trip is paid from money you set aside in advance.',
  },
];

export const VAULT_LESSONS: VaultLesson[] = [
  {
    id: 'what-is-investing',
    title: 'What is investing?',
    shortDesc: 'Putting money into assets that may grow in value over time, with risk involved.',
    readTime: '2 min read',
    level: 'Beginner',
    iconKey: 'sprout',
    paragraphs: [
      'Investing means putting money to work in things like mutual funds, shares, or bonds hoping they grow over many years.',
      'Unlike a savings account where your balance stays steady, invested money can move up or down depending on the market.',
    ],
    exampleInr: 'If you keep ₹1,000 in cash for 10 years, it stays ₹1,000. Invested money may grow — or dip — based on risk and time.',
    takeaway: 'Investing is for long-term goals where you can stay patient through ups and downs.',
  },
  {
    id: 'saving-vs-investing',
    title: 'Saving vs investing',
    shortDesc: 'Safety and quick access vs long-term growth and market risk.',
    readTime: '2 min read',
    level: 'Beginner',
    iconKey: 'scale',
    paragraphs: [
      'Saving keeps money safe for short-term needs like rent, exams, or emergencies. You know exactly how much is there.',
      'Investing aims to beat inflation over longer periods (5+ years), but values fluctuate and returns are never guaranteed.',
    ],
    exampleInr: 'Keep your ₹14,200 Emergency Fund in savings — not in risky investments that could drop right when you need cash.',
    takeaway: 'Save for what you need soon; learn to invest for goals far away.',
  },
  {
    id: 'what-are-mutual-funds',
    title: 'What are mutual funds?',
    shortDesc: 'A pooled basket of many companies or bonds managed professionally.',
    readTime: '3 min read',
    level: 'Beginner',
    iconKey: 'layers',
    paragraphs: [
      'A mutual fund collects money from thousands of people and spreads it across many companies or government bonds.',
      'This way, beginners do not need to guess a single winning company stock on their own.',
    ],
    exampleInr: 'Even with ₹500, a mutual fund unit can hold tiny slices of dozens of Indian businesses at once.',
    takeaway: 'Mutual funds help spread risk, though market-linked funds can still fall in value.',
  },
  {
    id: 'what-is-sip',
    title: 'What is SIP?',
    shortDesc: 'Investing a fixed rupee amount regularly instead of guessing the right day.',
    readTime: '2 min read',
    level: 'Beginner',
    iconKey: 'calendar',
    paragraphs: [
      'SIP stands for Systematic Investment Plan. You commit a small fixed amount every month or week automatically.',
      'When prices are lower, your fixed amount buys more units; when prices are higher, it buys fewer. This builds a calm habit.',
    ],
    exampleInr: 'Starting a ₹500 or ₹1,000 monthly SIP teaches consistency without stressing over daily headlines.',
    takeaway: 'SIP is a disciplined method to invest — not a guaranteed-return product.',
  },
  {
    id: 'what-are-stocks',
    title: 'What are stocks?',
    shortDesc: 'Owning a tiny share of a real business and its ups and downs.',
    readTime: '3 min read',
    level: 'Beginner',
    iconKey: 'trending',
    paragraphs: [
      'Buying a stock (equity share) makes you a small part-owner of a public company.',
      'If the company grows over years, share prices may rise. If it struggles, share prices can fall sharply.',
    ],
    exampleInr: 'Owning 1 share worth ₹1,000 means if the company drops 20%, that share is worth ₹800 on paper.',
    takeaway: 'Individual stocks carry higher risk than diversified baskets.',
  },
  {
    id: 'risk-and-return',
    title: 'What is risk and return?',
    shortDesc: 'Why higher potential profit always brings a higher chance of loss.',
    readTime: '2 min read',
    level: 'Beginner',
    iconKey: 'shield',
    paragraphs: [
      'In personal finance, potential reward and risk travel together. If someone offers high profit with zero risk, be cautious.',
      'Understanding how much temporary loss you can sleep peacefully with is more important than chasing quick gains.',
    ],
    exampleInr: 'A ₹5,000 deposit earns predictable low interest; market investments fluctuate and can drop before recovering.',
    takeaway: 'Never risk money you need for next month’s rent, fees, or groceries.',
  },
  {
    id: 'what-is-diversification',
    title: 'What is diversification?',
    shortDesc: 'Avoiding putting all your rupees into one single basket.',
    readTime: '2 min read',
    level: 'Beginner',
    iconKey: 'pie',
    paragraphs: [
      'Diversification means spreading money across different types of assets and sectors instead of betting everything on one idea.',
      'If one area performs poorly, other parts of your plan help cushion the overall impact.',
    ],
    exampleInr: 'Instead of putting ₹10,000 into one hyped tip, splitting savings and diversified buckets reduces single-point risk.',
    takeaway: 'Diversification lowers extreme surprises, though it cannot remove all risk.',
  },
  {
    id: 'what-is-compounding',
    title: 'What is compounding?',
    shortDesc: 'When earlier growth starts earning its own growth over time.',
    readTime: '3 min read',
    level: 'Beginner',
    iconKey: 'clock',
    paragraphs: [
      'Compounding happens when you leave earnings invested so future growth builds on a larger base each year.',
      'Time is the biggest ingredient — starting with small amounts early gives compounding more years to work.',
    ],
    exampleInr: 'A hypothetical ₹1,000 growing 10% in year 1 becomes ₹1,100. In year 2, 10% applies to ₹1,100, not just ₹1,000 (illustrative only).',
    takeaway: 'Patience and consistency matter far more than chasing overnight jumps.',
  },
  {
    id: 'why-emergency-first',
    title: 'Why emergency savings matter before investing',
    shortDesc: 'Your safety shield so you never have to sell investments at a loss.',
    readTime: '2 min read',
    level: 'Beginner',
    iconKey: 'umbrella',
    paragraphs: [
      'Life brings sudden expenses — medical bills, laptop repairs, or a job gap. Without a Safety Cushion, you may be forced to sell investments during a dip or borrow at 36%+ interest.',
      'Aim to build 3 to 6 months of essential expenses before taking bigger market risks.',
    ],
    exampleInr: 'Your ₹14,200 Emergency Fund is already protecting you — every ₹500 added strengthens that shield.',
    takeaway: 'Safety Cushion first. Long-term growth second.',
  },
];

export const SAFETY_TOPICS: SafetyTopic[] = [
  {
    id: 'guaranteed-returns',
    title: 'Guaranteed-return promises',
    warning: 'No legitimate stock, mutual fund, or trading app can guarantee high monthly profits.',
    howToSpot: 'Walk away if anyone promises “fixed 15%–30% monthly return” or “double your money fast.”',
  },
  {
    id: 'fake-apps',
    title: 'Fake investment applications',
    warning: 'Scammers build look-alike trading apps showing fake rising balances to trap deposits.',
    howToSpot: 'Only use well-known platforms verified directly on official app stores and SEBI registries.',
  },
  {
    id: 'unregistered-advisors',
    title: 'Unregistered investment advisors',
    warning: 'Random callers or influencers asking you to copy “sure-shot tips” may not be regulated.',
    howToSpot: 'Verify whether an adviser is registered with SEBI before paying fees or trusting advice.',
  },
  {
    id: 'ponzi-schemes',
    title: 'Ponzi & referral schemes',
    warning: 'Early payouts come from new joiners’ money rather than real business profits.',
    howToSpot: 'Red flag when earnings depend on recruiting friends or family into the scheme.',
  },
  {
    id: 'social-scams',
    title: 'Social-media investment scams',
    warning: 'Telegram, WhatsApp, and Instagram groups often post edited profit screenshots.',
    howToSpot: 'Treat unsolicited “VIP signal groups” and urgent countdown offers as high risk.',
  },
  {
    id: 'fno-risk',
    title: 'High-risk Futures & Options (F&O) trading',
    warning: 'Leverage amplifies both gains and losses rapidly — many beginners lose their capital quickly.',
    howToSpot: 'Do not treat F&O trading like a salary or guaranteed side income.',
  },
  {
    id: 'borrowed-money',
    title: 'Borrowing money to invest',
    warning: 'Using personal loans, instant-loan apps, or credit cards to invest adds fixed debt to uncertain returns.',
    howToSpot: 'Never invest money you owe or money needed for essentials like rent and fees.',
  },
];

export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    question: 'What is an emergency fund?',
    options: [
      'Money saved strictly for festival shopping',
      'Easily accessible savings set aside for unexpected expenses',
      'A high-risk stock tip from social media',
      'A credit card limit you can withdraw anytime',
    ],
    correctIndex: 1,
    explanation:
      'An emergency fund is safe, accessible money kept for surprises like medical bills, repairs, or income gaps so you avoid debt.',
  },
  {
    id: 'q2',
    question: 'What does SIP stand for?',
    options: [
      'Simple Instant Profit',
      'Secure Income Plan',
      'Systematic Investment Plan',
      'Standard Interest Policy',
    ],
    correctIndex: 2,
    explanation:
      'SIP stands for Systematic Investment Plan — investing a fixed amount regularly to build discipline. Returns are not guaranteed.',
  },
  {
    id: 'q3',
    question: 'Does investing always guarantee returns?',
    options: [
      'Yes, all investments always go up every month',
      'No, investment values can go up or down and carry risk',
      'Yes, if someone promises it in a Telegram group',
      'Only if you invest with a credit card',
    ],
    correctIndex: 1,
    explanation:
      'Market-linked investments fluctuate. Higher potential return always comes with higher risk of temporary or permanent loss.',
  },
  {
    id: 'q4',
    question: 'Why is diversification important?',
    options: [
      'It guarantees zero chance of ever losing money',
      'It helps avoid relying on a single company or idea',
      'It lets you skip building an emergency fund',
      'It doubles your money in 30 days',
    ],
    correctIndex: 1,
    explanation:
      'Spreading money across different assets lowers the risk that one poor performer hurts everything you saved.',
  },
  {
    id: 'q5',
    question: 'What should you do before investing borrowed money?',
    options: [
      'Borrow more to increase potential profit',
      'Invest immediately in F&O options',
      'Pause and avoid it — debt stays fixed while returns are uncertain',
      'Share your UPI PIN to receive bonus tips',
    ],
    correctIndex: 2,
    explanation:
      'Loan EMIs and interest must be repaid even if the investment drops. Use surplus money after protecting your essentials.',
  },
];

export const VOICE_LEARN_ITEMS: VoiceLearnItem[] = [
  {
    id: 'vl-sip',
    question: 'SIP ante enti?',
    localAnswer:
      'SIP ante Systematic Investment Plan. Ante, meeru regular ga oka fixed amount invest cheyyadam. Kaani returns guarantee kaadu.',
    englishMeaning:
      'SIP means Systematic Investment Plan — putting a fixed amount regularly to build a habit. Market returns are never guaranteed.',
  },
  {
    id: 'vl-ef',
    question: 'Emergency fund enduku avasaram?',
    localAnswer:
      'Unexpected hospital bill leda job gap vachinappudu, loans teeskukunda help chese safe dabbu idi. Mundu ee cushion build cheyyali.',
    englishMeaning:
      'It is safe cash kept for sudden medical bills or income gaps so you do not have to take high-interest loans. Build this before investing.',
  },
  {
    id: 'vl-fno',
    question: 'F&O trading lo risk enti?',
    localAnswer:
      'F&O chala high-risk trading. Profit kanipinche anta fast ga loss kuda ravachu. Beginners deenni guaranteed income ga chudakudadu.',
    englishMeaning:
      'Futures & Options carry very high risk and losses can happen rapidly. Beginners should never treat trading as guaranteed income.',
  },
  {
    id: 'vl-diff',
    question: 'Saving mariyu investing madhya difference enti?',
    localAnswer:
      'Saving ante short-term safety kosam dabbu daachadam. Investing ante long-term growth kosam risk tho market lo pettadam.',
    englishMeaning:
      'Saving focuses on safety for near-term needs. Investing aims for long-term growth with market ups and downs.',
  },
];
