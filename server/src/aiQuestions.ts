import { GoogleGenAI } from '@google/genai';
import {
  ALL_CATEGORIES,
  drawQuestionRun,
  type AnswerIndex,
  type CategoryId,
  type QuizQuestion,
  type TierLevel,
} from '@millionenfrage/shared';

const AI_MODEL = 'gemini-helium';

export type AiKeySource = 'server' | 'client';

export function isAiEnabled(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
}

export function resolveApiKey(
  overrideApiKey?: string,
  preferOverride = false,
): { apiKey: string; source: AiKeySource } | null {
  const serverKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const clientKey = sanitizeOverrideKey(overrideApiKey);

  if (preferOverride && clientKey) {
    return { apiKey: clientKey, source: 'client' };
  }
  if (serverKey) {
    return { apiKey: serverKey, source: 'server' };
  }
  if (clientKey) {
    return { apiKey: clientKey, source: 'client' };
  }
  return null;
}

function sanitizeOverrideKey(raw?: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length < 10 || trimmed.length > 240) return null;
  // Reject control characters or whitespace inside API keys
  if (/\s/.test(trimmed)) return null;
  return trimmed;
}

export interface FormattedGeminiError {
  status: number;
  message: string;
}

function extractErrorDetails(err: unknown): { text: string; statusHint: number } {
  const parts: string[] = [];
  let statusHint = NaN;

  if (err instanceof Error) {
    parts.push(err.message);
    if (err.cause) {
      parts.push(err.cause instanceof Error ? err.cause.message : String(err.cause));
    }
  } else if (err !== null && err !== undefined) {
    parts.push(String(err));
  }

  if (typeof err === 'object' && err !== null) {
    const obj = err as {
      status?: unknown;
      statusCode?: unknown;
      body?: unknown;
    };
    const candidateStatus = Number(obj.status ?? obj.statusCode);
    if (Number.isFinite(candidateStatus)) {
      statusHint = candidateStatus;
    }
    if (typeof obj.body === 'string' && obj.body.trim()) {
      parts.push(obj.body);
    } else if (obj.body && typeof obj.body === 'object') {
      try {
        parts.push(JSON.stringify(obj.body));
      } catch {
        // ignore non-serializable error bodies
      }
    }
  }

  return { text: parts.join('\n'), statusHint };
}

export function formatGeminiError(err: unknown): FormattedGeminiError {
  const { text, statusHint } = extractErrorDetails(err);
  const lower = text.toLowerCase();

  if (
    statusHint === 401 ||
    statusHint === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api_key_expired') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('permission_denied') ||
    lower.includes('unauthenticated') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return {
      status: 401,
      message:
        'Der Gemini API-Key ist ungültig oder hat keine Berechtigung. Bitte prüfe deinen Schlüssel in Google AI Studio.',
    };
  }

  if (
    statusHint === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('429')
  ) {
    return {
      status: 429,
      message:
        'Das kostenlose Anfrage-Limit der Gemini API ist vorübergehend erreicht. Bitte warte kurz und versuche es erneut.',
    };
  }

  if (
    lower.includes('fetch failed') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('timeout') ||
    lower.includes('network')
  ) {
    return {
      status: 502,
      message: 'Verbindung zur Gemini API fehlgeschlagen. Bitte prüfe die Internetverbindung.',
    };
  }

  if (statusHint === 404 || lower.includes('not_found') || lower.includes('model')) {
    return {
      status: 502,
      message:
        'Das Gemini-Modell ist aktuell nicht erreichbar. Bitte prüfe deinen Key oder versuche es gleich noch einmal.',
    };
  }

  return {
    status: 500,
    message: 'KI-Anfrage fehlgeschlagen. Bitte prüfe deinen API-Key und versuche es erneut.',
  };
}

interface RawAiQuestion {
  tier?: number;
  category?: string;
  prompt?: string;
  answers?: string[];
  correctIndex?: number;
  fact?: string;
}

interface RawAiPayload {
  title?: string;
  questions?: RawAiQuestion[];
}

const QUESTION_RUN_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Kurzer, eleganter deutscher Titel für das 15-Fragen-Show-Set.',
    },
    questions: {
      type: 'array',
      description: 'Genau 15 deutsche Quizfragen, exakt eine je Schwierigkeitsstufe 1 bis 15.',
      items: {
        type: 'object',
        properties: {
          tier: { type: 'integer', minimum: 1, maximum: 15 },
          category: {
            type: 'string',
            enum: [...ALL_CATEGORIES],
          },
          prompt: { type: 'string' },
          answers: {
            type: 'array',
            items: { type: 'string' },
            minItems: 4,
            maxItems: 4,
          },
          correctIndex: { type: 'integer', minimum: 0, maximum: 3 },
          fact: { type: 'string' },
        },
        required: ['tier', 'category', 'prompt', 'answers', 'correctIndex', 'fact'],
      },
    },
  },
  required: ['title', 'questions'],
};

export interface AiQuestionRunResult {
  title: string;
  questions: QuizQuestion[];
  swapPool: Partial<Record<TierLevel, QuizQuestion[]>>;
  generatedCount: number;
  source: AiKeySource;
}

export async function validateGeminiApiKey(
  overrideApiKey?: string,
): Promise<{ source: AiKeySource }> {
  const resolved = resolveApiKey(overrideApiKey, Boolean(overrideApiKey?.trim()));
  if (!resolved) {
    throw new Error('Kein Gemini API-Key angegeben.');
  }

  const ai = new GoogleGenAI({ apiKey: resolved.apiKey });
  await ai.interactions.create({
    model: AI_MODEL,
    input: 'Antworte nur mit OK.',
    store: false,
  });

  return { source: resolved.source };
}

export async function generateAiQuestionRun(
  topicPrompt = '',
  overrideApiKey?: string,
): Promise<AiQuestionRunResult> {
  const resolved = resolveApiKey(overrideApiKey, false);
  if (!resolved) {
    throw new Error(
      'Kein Gemini API-Key vorhanden. Hinterlege GEMINI_API_KEY auf Render oder gib deinen eigenen Key direkt in der App ein.',
    );
  }

  const trimmedTopic = topicPrompt.trim().slice(0, 120);
  const topicInstruction = trimmedTopic
    ? `Erstelle ein Themen-Spezial zum Thema: „${trimmedTopic}“. Alle 15 Fragen sollen sich klar, kreativ und abwechslungsreich auf dieses Thema beziehen.`
    : 'Erstelle eine klassische, breit gefächerte Allgemeinwissen-Sendung über möglichst viele verschiedene Kategorien.';

  const prompt = [
    'Du bist Chefredakteur der deutschen Samstagabend-Quizshow „MILLIONENFRAGE“ (im Stil von „Wer wird Millionär?“).',
    topicInstruction,
    '',
    'Strenge Qualitätsregeln:',
    '- Schreibe fehlerfreies, elegantes Deutsch.',
    '- Erzeuge exakt 15 Fragen, genau eine pro Stufe (tier 1 = 50 € charmant-leicht, tier 5 = 500 € solides Alltagswissen, tier 10 = 16.000 € anspruchsvoll, tier 15 = 1.000.000 € echte Experten-Nuss).',
    '- Jede Frage muss exakt 4 kurze, eindeutige Antwortmöglichkeiten haben (keine Duplikate) und genau 1 unstrittig korrekte Antwort (correctIndex 0..3).',
    '- Variiere correctIndex gleichmäßig über 0, 1, 2 und 3.',
    '- Verrate die Antwort niemals bereits im Fragetext.',
    '- Ergänze zu jeder Frage einen kurzen, faszinierenden „Wusstest du schon?“-Fakt (1–2 Sätze) in `fact`.',
  ].join('\n');

  const ai = new GoogleGenAI({ apiKey: resolved.apiKey });
  const interaction = await ai.interactions.create({
    model: AI_MODEL,
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: QUESTION_RUN_SCHEMA,
    },
  });

  const rawText = interaction.output_text;
  if (!rawText) {
    throw new Error('Die Gemini API hat keine JSON-Antwort zurückgeliefert.');
  }

  let parsed: RawAiPayload;
  try {
    parsed = JSON.parse(rawText) as RawAiPayload;
  } catch {
    throw new Error('Die Antwort der KI konnte nicht als gültiges JSON gelesen werden.');
  }

  const fallbackRun = drawQuestionRun();
  const byTier = new Map<TierLevel, QuizQuestion>();
  const runStamp = Date.now().toString(36);
  let generatedCount = 0;

  for (const item of parsed.questions ?? []) {
    const tierNum = Number(item.tier);
    if (!Number.isInteger(tierNum) || tierNum < 1 || tierNum > 15) continue;
    const tier = tierNum as TierLevel;
    if (byTier.has(tier)) continue;

    if (!item.prompt || item.prompt.trim().length < 10) continue;
    if (!Array.isArray(item.answers) || item.answers.length !== 4) continue;
    const answers = item.answers.map((a) => String(a ?? '').trim()) as [
      string,
      string,
      string,
      string,
    ];
    if (answers.some((a) => a.length === 0)) continue;
    if (new Set(answers.map((a) => a.toLowerCase())).size !== 4) continue;

    const correctIdx = Number(item.correctIndex);
    if (![0, 1, 2, 3].includes(correctIdx)) continue;

    const cat = ALL_CATEGORIES.includes(item.category as CategoryId)
      ? (item.category as CategoryId)
      : 'alltag_sprache';

    byTier.set(tier, {
      id: `ai_${runStamp}_t${tier}`,
      tier,
      category: cat,
      prompt: item.prompt.trim(),
      answers,
      correctIndex: correctIdx as AnswerIndex,
      fact:
        item.fact && item.fact.trim().length >= 8
          ? item.fact.trim()
          : `Die richtige Antwort lautet „${answers[correctIdx]}“.`,
    });
    generatedCount += 1;
  }

  if (generatedCount < 8) {
    throw new Error('Die KI hat zu wenige gültige Fragen geliefert. Bitte erneut versuchen.');
  }

  const finalQuestions: QuizQuestion[] = [];
  for (let t = 1; t <= 15; t += 1) {
    const tier = t as TierLevel;
    finalQuestions.push(byTier.get(tier) ?? fallbackRun.questions[t - 1]);
  }

  const title =
    parsed.title && parsed.title.trim().length > 0
      ? parsed.title.trim()
      : trimmedTopic
        ? `KI-Spezial: ${trimmedTopic}`
        : 'KI-Live-Sendung';

  return {
    title,
    questions: finalQuestions,
    swapPool: fallbackRun.swapPool,
    generatedCount,
    source: resolved.source,
  };
}
