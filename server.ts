import 'dotenv/config';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface PauseHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

interface FinanceSnapshot {
  safeToSpendToday: number;
  remainingFlexibleBudget: number;
  availableBankBalance: number;
  monthlyIncome: number;
  fixedExpenses: number;
  emergencySaved: number;
  emergencyTarget: number;
  monthlyRecurringTotal: number;
  unusedSubscriptionsCount: number;
}

function safeFormatSnapshot(snap: Partial<FinanceSnapshot> | undefined): FinanceSnapshot {
  return {
    safeToSpendToday: Number(snap?.safeToSpendToday) || 550,
    remainingFlexibleBudget: Number(snap?.remainingFlexibleBudget) || 16500,
    availableBankBalance: Number(snap?.availableBankBalance) || 24800,
    monthlyIncome: Number(snap?.monthlyIncome) || 35000,
    fixedExpenses: Number(snap?.fixedExpenses) || 18500,
    emergencySaved: Number(snap?.emergencySaved) || 14200,
    emergencyTarget: Number(snap?.emergencyTarget) || 50000,
    monthlyRecurringTotal: Number(snap?.monthlyRecurringTotal) || 2347,
    unusedSubscriptionsCount: Number(snap?.unusedSubscriptionsCount) || 2,
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    aiConfigured: Boolean(getGeminiClient()),
    sarvamConfigured: Boolean(getSarvamKey()),
  });
});

app.post('/api/pause/chat', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI service is not configured. Please check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const history: PauseHistoryItem[] = Array.isArray(req.body?.history) ? req.body.history : [];
    const snapshot = safeFormatSnapshot(req.body?.financeSnapshot);
    const languageMode: string = req.body?.languageMode === 'english' ? 'english' : 'bilingual';
    const currentItem: string = typeof req.body?.currentItem === 'string' ? req.body.currentItem : '';
    const currentAmount: number | null =
      typeof req.body?.currentAmount === 'number' && Number.isFinite(req.body.currentAmount)
        ? req.body.currentAmount
        : null;
    const userTurnCount = history.filter((m) => m.role === 'user').length;
    const requestVerdictNow = Boolean(req.body?.requestVerdictNow);

    const systemInstruction = `You are PennyWise Pause Assistant — a warm, non-judgmental, intelligent Indian personal finance companion built for students, young adults, and salaried Indians.
You help users pause and think calmly before spending money. Never shame, lecture, or guilt-trip the user.

User's live financial context (INR):
- Safe-to-Spend Today: ₹${snapshot.safeToSpendToday}
- Remaining flexible monthly budget: ₹${snapshot.remainingFlexibleBudget}
- Available bank balance: ₹${snapshot.availableBankBalance} (includes fixed bills & savings, so do NOT confuse this with spendable money)
- Monthly income: ₹${snapshot.monthlyIncome}, Fixed expenses: ₹${snapshot.fixedExpenses}
- Emergency savings (Safety Cushion): ₹${snapshot.emergencySaved} / ₹${snapshot.emergencyTarget}

Already tracked purchase context:
- Item: ${currentItem || 'not yet confirmed'}
- Amount: ${currentAmount !== null ? `₹${currentAmount}` : 'not yet confirmed'}
- User turns so far: ${userTurnCount}

Conversation rules:
1. Ask ONLY ONE short, friendly, relevant question at a time (maximum 2 concise sentences per bubble).
2. Good question progression:
   - Turn 1 (first purchase mention): ask how many similar items they already own (inventory check).
   - Turn 2: ask whether it is a genuine need or mostly a want/impulse right now.
   - Turn 3: ask what specific reason/occasion prompted it, OR deliver the final verdict if enough clarity exists.
3. If the user has answered at least 3 turns, OR if requestVerdictNow is true, OR the user clearly asks for the verdict, set isFinalVerdict to true and return a complete verdict object. Otherwise set isFinalVerdict to false and verdict to null.
4. Always provide:
   - "teText": Natural, friendly Tenglish / conversational Telugu written in English letters (e.g. "Bagundi! Kani meedaggara already enni handbags unnayi?" or short Telugu phrase) — warm Hyderabad/Andhra friendly tone, never robotic or stiff. If languageMode is "english", still put a short natural Tenglish summary or friendly opener.
   - "enText": Crisp, simple English translation/explanation underneath.
5. Extract detectedItem (short noun phrase like "Handbag", "Running Shoes", "Wireless Earbuds") and detectedAmount (numeric integer in INR, or null if none mentioned). Set needsAmountConfirmation to true whenever a NEW amount is detected for the first time or changed by the user.
6. When isFinalVerdict is true, choose exactly one verdict outcome:
   - "skip_save" (Skip & Save)
   - "cheaper_alt" (Find a Cheaper Alternative)
   - "wait_24h" (Wait 24 Hours)
   - "good_to_buy" (Good to Buy)
   Keep all verdict fields realistic, honest, warm, and mathematically grounded in ₹${snapshot.safeToSpendToday} Safe-to-Spend Today and ₹${snapshot.emergencySaved}/₹${snapshot.emergencyTarget} Safety Cushion.
   Provide 2 to 3 short quickReplies so the user can tap or reply naturally.`;

    const formattedTranscript = history
      .slice(-10)
      .map((item) => `${item.role === 'user' ? 'User' : 'PennyWise'}: ${item.text}`)
      .join('\n');

    const promptText = `${formattedTranscript}\n${
      requestVerdictNow ? '(The user is ready for your final decision verdict now.)' : ''
    }\nRespond with the structured JSON object.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptText,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            teText: {
              type: 'string',
              description: 'Friendly Telugu/Tenglish conversational message in Latin script (max 2 short sentences).',
            },
            enText: {
              type: 'string',
              description: 'Clear English translation directly matching teText.',
            },
            detectedItem: {
              type: 'string',
              description: 'Short purchase item name if known, empty string otherwise.',
            },
            detectedAmount: {
              type: ['integer', 'null'],
              description: 'Detected rupee purchase amount as integer, or null if unknown.',
            },
            needsAmountConfirmation: {
              type: 'boolean',
              description: 'True when an amount was newly detected or modified and should be confirmed by the user.',
            },
            quickReplies: {
              type: 'array',
              items: { type: 'string' },
              description: '2 to 3 short tap-friendly answers to the current question (empty array on final verdict).',
            },
            isFinalVerdict: {
              type: 'boolean',
              description: 'True only when delivering the final 4-option purchase decision verdict.',
            },
            verdict: {
              type: ['object', 'null'],
              properties: {
                outcome: {
                  type: 'string',
                  enum: ['skip_save', 'cheaper_alt', 'wait_24h', 'good_to_buy'],
                },
                title: { type: 'string' },
                item: { type: 'string' },
                amount: { type: 'integer' },
                existingInventory: { type: 'string' },
                safeToSpendComparison: { type: 'string' },
                potentialSavings: { type: 'integer' },
                recommendedAction: { type: 'string' },
                savingsGoalImpact: { type: 'string' },
                summaryTe: { type: 'string' },
                summaryEn: { type: 'string' },
              },
              required: [
                'outcome',
                'title',
                'item',
                'amount',
                'existingInventory',
                'safeToSpendComparison',
                'potentialSavings',
                'recommendedAction',
                'savingsGoalImpact',
                'summaryTe',
                'summaryEn',
              ],
            },
          },
          required: [
            'teText',
            'enText',
            'detectedItem',
            'detectedAmount',
            'needsAmountConfirmation',
            'quickReplies',
            'isFinalVerdict',
            'verdict',
          ],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Received an empty response from the AI assistant. Please try again.' });
      return;
    }

    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected error while reaching AI assistant.';
    console.error('[pause/chat] error:', message);
    res.status(502).json({ error: 'Could not reach the AI assistant right now. Please retry.' });
  }
});

app.post('/api/voice/parse', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Voice AI assistant is not configured. Please check GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  try {
    const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    if (!transcript) {
      res.status(400).json({ error: 'Please say or type a message first.' });
      return;
    }
    const snapshot = safeFormatSnapshot(req.body?.financeSnapshot);

    const systemInstruction = `You are PennyWise's bilingual Telugu-English voice assistant (designed for India's Save More Money track).
Classify the user's spoken or typed message into one of three intents:
1. "log_expense": User already spent money or wants to log a cash/UPI expense (e.g., "Chai ki ₹40 karchu ayindi", "Paid 180 auto cash", "Spent 250 on lunch via UPI").
2. "pause_purchase": User is CONSIDERING buying something and wants advice before spending (e.g., "I want to buy a handbag for ₹600", "₹1500 shoes konala odda?", "Thinking about ordering biryani for ₹380").
3. "question": User asks about their budget, Safe-to-Spend, savings goal, recurring leaks, or general personal finance advice.

Live user financial context:
- Safe-to-Spend Today: ₹${snapshot.safeToSpendToday}
- Remaining flexible monthly budget: ₹${snapshot.remainingFlexibleBudget}
- Available bank balance: ₹${snapshot.availableBankBalance}
- Emergency savings (Safety Cushion): ₹${snapshot.emergencySaved} / ₹${snapshot.emergencyTarget}
- Active recurring monthly total: ₹${snapshot.monthlyRecurringTotal} (${snapshot.unusedSubscriptionsCount} unused subscriptions flagged)

Rules:
- Keep responses warm, concise (max 2 sentences), non-judgmental, and helpful.
- Always supply both "teText" (natural friendly Tenglish in Latin script) and "enText" (simple English translation).
- For "log_expense", extract title, amount (integer INR), category (one of: Food, Transport, Shopping, Groceries, Bills, Health, Entertainment, Other), and paymentMethod (Cash, UPI, or Card).
- For "pause_purchase", extract title (item name) and amount (integer INR or null).
- For "question", answer directly using the live financial context numbers above.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `User said: "${transcript}"`,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intent: {
              type: 'string',
              enum: ['log_expense', 'pause_purchase', 'question'],
            },
            teText: { type: 'string' },
            enText: { type: 'string' },
            title: { type: 'string' },
            amount: { type: ['integer', 'null'] },
            category: {
              type: 'string',
              enum: ['Food', 'Transport', 'Shopping', 'Groceries', 'Bills', 'Health', 'Entertainment', 'Other'],
            },
            paymentMethod: {
              type: 'string',
              enum: ['Cash', 'UPI', 'Card'],
            },
          },
          required: ['intent', 'teText', 'enText', 'title', 'amount', 'category', 'paymentMethod'],
        },
      },
    });

    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.status(502).json({ error: 'Received an empty response. Please try again.' });
      return;
    }

    res.json(JSON.parse(raw));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected error parsing voice request.';
    console.error('[voice/parse] error:', message);
    res.status(502).json({ error: 'Could not process your request right now. Please retry.' });
  }
});

const CANONICAL_CATEGORIES = [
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

function getSarvamKey(): string | null {
  const raw = process.env.SARVAM_API_KEY?.trim() || '';
  const key = raw.replace(/^['"]|['"]$/g, '').trim();
  if (!key || key === 'MY_SARVAM_API_KEY') return null;
  return key;
}

function normalizeServerCategory(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const map: Record<string, string> = {
    food: 'Food & Dining',
    'food & dining': 'Food & Dining',
    groceries: 'Groceries',
    grocery: 'Groceries',
    transport: 'Transport',
    shopping: 'Shopping',
    bills: 'Bills & Utilities',
    'bills & utilities': 'Bills & Utilities',
    education: 'Education',
    health: 'Health',
    entertainment: 'Entertainment',
    travel: 'Travel',
    'personal care': 'Personal Care',
    other: 'Other',
  };
  return map[str] || 'Other';
}

const SARVAM_BASE_URL = (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, '');
const SARVAM_STT_MODEL = process.env.SARVAM_STT_MODEL || 'saaras:v4';
const SARVAM_LLM_MODEL = process.env.SARVAM_LLM_MODEL || 'sarvam-105b';
const SARVAM_TTS_MODEL = process.env.SARVAM_TTS_MODEL || 'bulbul:v3';
const SARVAM_DEFAULT_SPEAKER = (process.env.SARVAM_TTS_SPEAKER || 'priya').toLowerCase();
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_TTS_CHARS = 2500;
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/webm',
  'video/webm',
]);
const ALLOWED_TTS_SPEAKERS = new Set([
  'shubh', 'aditya', 'rahul', 'rohan', 'amit', 'dev', 'ratan', 'varun', 'manan', 'sumit',
  'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tarun', 'sunny', 'mani', 'gokul', 'vijay',
  'mohit', 'rehan', 'soham', 'ritu', 'priya', 'neha', 'pooja', 'simran', 'kavya', 'ishita',
  'shreya', 'roopa', 'tanya', 'shruti', 'suhani', 'kavitha', 'rupali',
]);
const ALLOWED_TTS_LANGS = new Set([
  'en-IN', 'hi-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'gu-IN', 'pa-IN', 'od-IN',
]);

app.post(
  '/api/expense/transcribe',
  express.json({ limit: '15mb' }),
  async (req: Request, res: Response) => {
    const sarvamKey = getSarvamKey();
    if (!sarvamKey) {
      res.status(503).json({
        connected: false,
        code: 'sarvam_not_configured',
        error: 'Sarvam Saaras STT is not configured yet. Using browser speech recognition preview.',
      });
      return;
    }

    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeTypeRaw = typeof req.body?.mimeType === 'string' ? req.body.mimeType : 'audio/webm';
    const mimeType = mimeTypeRaw.split(';')[0].trim().toLowerCase() || 'audio/webm';
    const filename =
      typeof req.body?.filename === 'string' && req.body.filename.trim()
        ? req.body.filename.trim().replace(/[^a-zA-Z0-9._-]/g, '_')
        : 'expense.webm';
    const languageCode =
      typeof req.body?.languageCode === 'string' && req.body.languageCode.trim()
        ? req.body.languageCode.trim()
        : 'unknown';
    const mode =
      typeof req.body?.mode === 'string' &&
      ['transcribe', 'translate', 'verbatim', 'translit', 'codemix'].includes(req.body.mode)
        ? req.body.mode
        : 'codemix';

    if (!audioBase64) {
      res.status(400).json({
        connected: false,
        code: 'empty_audio',
        error: 'No audio was received. Please record again or enter your expense manually.',
      });
      return;
    }
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      res.status(400).json({
        connected: false,
        code: 'unsupported_audio',
        error: `Unsupported audio format (${mimeType}). Please record a standard voice clip.`,
      });
      return;
    }

    const audioBuffer = Buffer.from(audioBase64, 'base64');
    if (audioBuffer.length === 0 || audioBuffer.length > MAX_AUDIO_BYTES) {
      res.status(413).json({
        connected: false,
        code: 'audio_too_large',
        error: 'Recording is too large. Please keep voice notes under 30 seconds (max 10 MB).',
      });
      return;
    }

    try {
      const formData = new FormData();
      formData.append('model', SARVAM_STT_MODEL);
      formData.append('language_code', languageCode);
      formData.append('mode', mode);
      formData.append('file', new Blob([audioBuffer], { type: mimeType }), filename);

      const response = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
        method: 'POST',
        headers: { 'api-subscription-key': sarvamKey },
        body: formData,
        signal: AbortSignal.timeout(20000),
      });

      if (response.status === 401 || response.status === 403) {
        res.status(502).json({
          connected: false,
          code: 'sarvam_auth_error',
          error: 'Sarvam API credentials were rejected. Check SARVAM_API_KEY on the server.',
        });
        return;
      }
      if (response.status === 429) {
        res.status(429).json({
          connected: false,
          code: 'sarvam_rate_limited',
          error: 'Voice AI is busy right now. Please wait a few seconds and try again.',
        });
        return;
      }
      if (!response.ok) {
        res.status(502).json({
          connected: false,
          code: 'sarvam_unavailable',
          error: 'Sorry, speech recognition failed. Please try again or enter your expense manually.',
        });
        return;
      }

      const payload = (await response.json()) as { transcript?: string; language_code?: string };
      const transcript = (payload.transcript || '').trim();
      if (!transcript) {
        res.status(400).json({
          connected: true,
          code: 'empty_transcript',
          error: 'No speech was detected. Please speak clearly or enter your expense manually.',
        });
        return;
      }

      res.json({
        connected: true,
        provider: 'sarvam',
        model: SARVAM_STT_MODEL,
        transcript,
        languageCode: payload.language_code || languageCode,
      });
    } catch (err: unknown) {
      const isTimeout = err instanceof Error && err.name === 'TimeoutError';
      console.error('[expense/transcribe sarvam] error:', isTimeout ? 'timeout' : 'upstream_error');
      res.status(isTimeout ? 504 : 502).json({
        connected: false,
        code: isTimeout ? 'sarvam_timeout' : 'sarvam_network_error',
        error: isTimeout
          ? 'Speech recognition timed out. Please try again or type your expense.'
          : 'Could not reach Sarvam AI right now. Please try again or type your expense.',
      });
    }
  }
);

app.post('/api/expense/parse', async (req: Request, res: Response) => {
  const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
  const language = typeof req.body?.language === 'string' ? req.body.language : 'en';
  if (!transcript) {
    res.status(400).json({ error: 'Please provide an expense sentence first.' });
    return;
  }

  const sarvamKey = getSarvamKey();
  const ai = getGeminiClient();

  if (sarvamKey) {
    try {
      const response = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
        method: 'POST',
        headers: {
          'api-subscription-key': sarvamKey,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          model: SARVAM_LLM_MODEL,
          temperature: 0,
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'pennywise_transaction_extraction',
              strict: true,
              schema: {
                type: 'object',
                properties: {
                  transaction_type: { type: 'string', enum: ['expense', 'income'] },
                  amount: { type: ['number', 'null'] },
                  currency: { type: 'string', enum: ['INR'] },
                  description: { type: ['string', 'null'] },
                  category: { type: 'string', enum: CANONICAL_CATEGORIES },
                  income_source: { type: ['string', 'null'] },
                  payment_method: {
                    type: ['string', 'null'],
                    enum: ['UPI', 'Cash', 'Card', 'Bank', null],
                  },
                  transaction_date: { type: ['string', 'null'] },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                },
                required: [
                  'transaction_type',
                  'amount',
                  'currency',
                  'description',
                  'category',
                  'income_source',
                  'payment_method',
                  'transaction_date',
                  'confidence',
                ],
                additionalProperties: false,
              },
            },
          },
          messages: [
            {
              role: 'system',
              content: `Extract a personal finance transaction from English, Telugu, or Tenglish text (language preference: ${language}). Return strict JSON. Never invent missing amounts, descriptions, dates, or payment methods — use null instead. Category must be one of: ${CANONICAL_CATEGORIES.join(', ')}.`,
            },
            { role: 'user', content: transcript },
          ],
        }),
      });
      if (response.ok) {
        const json = (await response.json()) as { choices?: { message?: { content?: string } }[] };
        const content = json.choices?.[0]?.message?.content;
        if (content) {
          const parsed = JSON.parse(content) as Record<string, unknown>;
          const cleanAmount =
            typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount > 0
              ? Math.round(parsed.amount)
              : null;
          const cleanDesc =
            typeof parsed.description === 'string' && parsed.description.trim()
              ? parsed.description.trim()
              : null;
          const validMethod =
            parsed.payment_method === 'UPI' ||
            parsed.payment_method === 'Cash' ||
            parsed.payment_method === 'Card' ||
            parsed.payment_method === 'Bank'
              ? parsed.payment_method
              : null;
          const cleanDate =
            typeof parsed.transaction_date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(parsed.transaction_date.trim())
              ? parsed.transaction_date.trim()
              : null;
          res.json({
            provider: 'sarvam-105b',
            transaction_type: parsed.transaction_type === 'income' ? 'income' : 'expense',
            amount: cleanAmount,
            currency: 'INR',
            description: cleanDesc,
            category: parsed.transaction_type === 'income' ? 'Other' : normalizeServerCategory(parsed.category),
            income_source: typeof parsed.income_source === 'string' ? parsed.income_source : null,
            payment_method: validMethod,
            transaction_date: cleanDate,
            confidence:
              parsed.confidence === 'high' || parsed.confidence === 'low'
                ? parsed.confidence
                : 'medium',
          });
          return;
        }
      } else {
        console.warn('[expense/parse sarvam] status:', response.status);
      }
    } catch (err) {
      console.error(
        '[expense/parse sarvam] error:',
        err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : 'upstream_error'
      );
    }
  }

  if (!ai) {
    res.json({ fallback: true, provider: 'local' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Language preference: ${language}\nUser text: "${transcript}"`,
      system_instruction: `You are PennyWise's structured transaction extractor (mirroring Sarvam 105B).
Parse English, Telugu, or Tenglish (mixed Telugu-English) text into strict JSON.
CRITICAL RULES:
- Never invent missing amounts, descriptions, dates, or payment methods. If missing/unclear, return null.
- Detect income vs expense accurately (e.g., internship stipend, salary, freelance, allowance = "income").
- Choose category strictly from: ${CANONICAL_CATEGORIES.join(', ')}.`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            transaction_type: { type: 'string', enum: ['expense', 'income'] },
            amount: { type: ['integer', 'null'] },
            currency: { type: 'string', enum: ['INR'] },
            description: { type: ['string', 'null'] },
            category: { type: 'string', enum: CANONICAL_CATEGORIES },
            income_source: { type: ['string', 'null'] },
            payment_method: { type: ['string', 'null'] },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          },
          required: [
            'transaction_type',
            'amount',
            'currency',
            'description',
            'category',
            'income_source',
            'payment_method',
            'confidence',
          ],
        },
      },
    });
    const raw = interaction.output_text?.trim();
    if (!raw) {
      res.json({ fallback: true, provider: 'local' });
      return;
    }
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    res.json({
      provider: 'gemini-proxy',
      transaction_type: parsed.transaction_type === 'income' ? 'income' : 'expense',
      amount:
        typeof parsed.amount === 'number' && Number.isFinite(parsed.amount) && parsed.amount > 0
          ? Math.round(parsed.amount)
          : null,
      currency: 'INR',
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim()
          : null,
      category: normalizeServerCategory(parsed.category),
      income_source: typeof parsed.income_source === 'string' ? parsed.income_source : null,
      payment_method:
        typeof parsed.payment_method === 'string' && parsed.payment_method.trim()
          ? parsed.payment_method.trim()
          : null,
      confidence:
        parsed.confidence === 'high' || parsed.confidence === 'low' ? parsed.confidence : 'medium',
    });
  } catch (err) {
    console.error('[expense/parse] error:', err instanceof Error ? err.message : 'unknown');
    res.json({ fallback: true, provider: 'local' });
  }
});

app.post('/api/expense/tts', async (req: Request, res: Response) => {
  const sarvamKey = getSarvamKey();
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const requestedLang = typeof req.body?.language === 'string' ? req.body.language.trim() : 'en-IN';
  const targetLanguage = ALLOWED_TTS_LANGS.has(requestedLang) ? requestedLang : 'en-IN';
  const requestedSpeaker =
    typeof req.body?.speaker === 'string' ? req.body.speaker.trim().toLowerCase() : SARVAM_DEFAULT_SPEAKER;
  const speaker = ALLOWED_TTS_SPEAKERS.has(requestedSpeaker) ? requestedSpeaker : 'shubh';

  if (!text) {
    res.status(400).json({ connected: false, error: 'Please provide text to speak.' });
    return;
  }
  if (text.length > MAX_TTS_CHARS) {
    res.status(400).json({
      connected: false,
      error: `Voice reply text is too long (max ${MAX_TTS_CHARS} characters).`,
    });
    return;
  }
  if (!sarvamKey) {
    res.status(503).json({
      connected: false,
      code: 'sarvam_not_configured',
      error: 'Sarvam Bulbul TTS is not configured. Using text-only mode.',
    });
    return;
  }

  try {
    const response = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
      method: 'POST',
      headers: {
        'api-subscription-key': sarvamKey,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        text,
        language_code: targetLanguage,
        speaker,
        model: SARVAM_TTS_MODEL,
      }),
    });
    if (response.status === 429) {
      res.status(429).json({
        connected: false,
        code: 'sarvam_rate_limited',
        error: 'Voice playback is busy right now. You can read the text reply instead.',
      });
      return;
    }
    if (!response.ok) {
      res.status(502).json({
        connected: false,
        code: 'sarvam_tts_failed',
        error: 'Could not generate voice audio. You can continue reading the text reply.',
      });
      return;
    }
    const payload = (await response.json()) as { audios?: string[] };
    const audioBase64 = payload.audios?.[0] || '';
    if (!audioBase64) {
      res.status(502).json({
        connected: false,
        code: 'empty_audio',
        error: 'No voice audio was returned. You can continue reading the text reply.',
      });
      return;
    }
    res.json({
      connected: true,
      provider: 'sarvam',
      model: SARVAM_TTS_MODEL,
      speaker,
      languageCode: targetLanguage,
      mimeType: 'audio/wav',
      audioBase64,
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    res.status(isTimeout ? 504 : 502).json({
      connected: false,
      code: isTimeout ? 'sarvam_timeout' : 'sarvam_network_error',
      error: 'Voice audio could not be loaded. You can continue reading the text reply.',
    });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PennyWise server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
