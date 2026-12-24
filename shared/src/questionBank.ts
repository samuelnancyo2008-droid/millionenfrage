import { TIER_1_TO_5_QUESTIONS } from './questions/tier1to5.js';
import { TIER_1_TO_5_EXTRA_QUESTIONS } from './questions/tier1to5Extra.js';
import { TIER_6_TO_10_QUESTIONS } from './questions/tier6to10.js';
import { TIER_6_TO_10_EXTRA_QUESTIONS } from './questions/tier6to10Extra.js';
import { TIER_11_TO_15_QUESTIONS } from './questions/tier11to15.js';
import { TIER_11_TO_15_EXTRA_QUESTIONS } from './questions/tier11to15Extra.js';
import type { PublicQuizQuestion, QuizQuestion, TierLevel } from './types.js';
import type { Rng } from './jokers.js';

export const CURATED_QUESTIONS: readonly QuizQuestion[] = [
  ...TIER_1_TO_5_QUESTIONS,
  ...TIER_1_TO_5_EXTRA_QUESTIONS,
  ...TIER_6_TO_10_QUESTIONS,
  ...TIER_6_TO_10_EXTRA_QUESTIONS,
  ...TIER_11_TO_15_QUESTIONS,
  ...TIER_11_TO_15_EXTRA_QUESTIONS,
];

export const QUESTIONS_BY_TIER: Record<TierLevel, QuizQuestion[]> = buildTierMap(CURATED_QUESTIONS);

function buildTierMap(list: readonly QuizQuestion[]): Record<TierLevel, QuizQuestion[]> {
  const map: Record<TierLevel, QuizQuestion[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
    8: [],
    9: [],
    10: [],
    11: [],
    12: [],
    13: [],
    14: [],
    15: [],
  };

  for (const q of list) {
    map[q.tier].push(q);
  }
  return map;
}

export function toPublicQuestion(q: QuizQuestion): PublicQuizQuestion {
  return {
    id: q.id,
    tier: q.tier,
    category: q.category,
    prompt: q.prompt,
    answers: [...q.answers] as [string, string, string, string],
  };
}

export interface DrawnQuestionRun {
  questions: QuizQuestion[];
  swapPool: Partial<Record<TierLevel, QuizQuestion[]>>;
}

/**
 * Selects 15 questions (1 per tier 1..15) prioritizing unseen IDs from seenIds
 * and encouraging category variety across adjacent tiers. Also builds a swap pool.
 */
export function drawQuestionRun(
  seenIds: ReadonlySet<string> = new Set(),
  rng: Rng = Math.random,
  source: readonly QuizQuestion[] = CURATED_QUESTIONS,
): DrawnQuestionRun {
  const byTier = source === CURATED_QUESTIONS ? QUESTIONS_BY_TIER : buildTierMap(source);
  const selected: QuizQuestion[] = [];
  const swapPool: Partial<Record<TierLevel, QuizQuestion[]>> = {};

  for (let t = 1; t <= 15; t += 1) {
    const tier = t as TierLevel;
    const pool = byTier[tier];
    if (!pool || pool.length === 0) {
      throw new Error(`No questions available for tier ${tier}.`);
    }

    const unseen = pool.filter((q) => !seenIds.has(q.id));
    const candidates = unseen.length > 0 ? unseen : pool;

    // Softly prefer a category different from the previous tier for lively variety
    const prevCategory = selected.length > 0 ? selected[selected.length - 1].category : null;
    const varied = prevCategory
      ? candidates.filter((q) => q.category !== prevCategory)
      : candidates;
    const finalPool = varied.length > 0 ? varied : candidates;

    const chosen = finalPool[Math.floor(rng() * finalPool.length)];
    selected.push(chosen);

    // Put remaining unseen (or all other) questions of this tier into swapPool
    const otherUnseen = pool.filter((q) => q.id !== chosen.id && !seenIds.has(q.id));
    const otherAll = pool.filter((q) => q.id !== chosen.id);
    swapPool[tier] = otherUnseen.length > 0 ? otherUnseen : otherAll;
  }

  return { questions: selected, swapPool };
}

export function validateQuestionSet(questions: readonly QuizQuestion[]): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  const tierCounts = new Map<number, number>();

  for (const q of questions) {
    if (!q.id || seenIds.has(q.id)) {
      errors.push(`Duplicate or empty id: ${q.id}`);
    }
    seenIds.add(q.id);

    if (q.tier < 1 || q.tier > 15) {
      errors.push(`Invalid tier ${q.tier} on ${q.id}`);
    }
    tierCounts.set(q.tier, (tierCounts.get(q.tier) ?? 0) + 1);

    if (!q.prompt || q.prompt.trim().length < 10) {
      errors.push(`Prompt too short on ${q.id}`);
    }
    if (!Array.isArray(q.answers) || q.answers.length !== 4) {
      errors.push(`Answers must have length 4 on ${q.id}`);
    } else {
      const normalized = new Set(q.answers.map((a) => a.trim().toLowerCase()));
      if (normalized.size !== 4) {
        errors.push(`Duplicate answers on ${q.id}`);
      }
    }
    if (![0, 1, 2, 3].includes(q.correctIndex)) {
      errors.push(`Invalid correctIndex on ${q.id}`);
    }
    if (!q.fact || q.fact.trim().length < 10) {
      errors.push(`Missing fact on ${q.id}`);
    }
  }

  return errors;
}
