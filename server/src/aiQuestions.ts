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

export function isAiEnabled(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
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
}

export async function generateAiQuestionRun(topicPrompt = ''): Promise<AiQuestionRunResult> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error(
      'KI-Fragen-Generator ist auf diesem Server nicht aktiviert (GEMINI_API_KEY fehlt).',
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

  const ai = new GoogleGenAI({ apiKey });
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

  // Ensure every single tier 1..15 is populated (graceful fallback if a tier was skipped)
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
  };
}
