import { describe, expect, it } from 'vitest';
import {
  ALL_CATEGORIES,
  CURATED_QUESTIONS,
  QUESTIONS_BY_TIER,
  drawQuestionRun,
  validateQuestionSet,
  type TierLevel,
} from '../shared/src/index.js';

describe('Kuratierte Fragenbank (MILLIONENFRAGE)', () => {
  it('enthält mindestens 600 redaktionell geprüfte Fragen ohne Validierungsfehler', () => {
    expect(CURATED_QUESTIONS.length).toBeGreaterThanOrEqual(600);
    const errors = validateQuestionSet(CURATED_QUESTIONS);
    expect(errors).toEqual([]);
  });

  it('deckt alle 15 Gewinnstufen mit mindestens 40 Fragen pro Stufe ab', () => {
    for (let t = 1; t <= 15; t += 1) {
      const tier = t as TierLevel;
      expect(QUESTIONS_BY_TIER[tier].length).toBeGreaterThanOrEqual(40);
    }
  });

  it('deckt alle 10 Wissenskategorien und alle 4 Antwort-Positionen (A-D) ausgewogen ab', () => {
    const byCat = new Map<string, number>();
    const byCorrect = [0, 0, 0, 0];

    for (const q of CURATED_QUESTIONS) {
      byCat.set(q.category, (byCat.get(q.category) ?? 0) + 1);
      byCorrect[q.correctIndex] += 1;
    }

    for (const cat of ALL_CATEGORIES) {
      expect(byCat.get(cat) ?? 0).toBeGreaterThanOrEqual(45);
    }

    for (const count of byCorrect) {
      expect(count).toBeGreaterThanOrEqual(130);
    }
  });

  it('drawQuestionRun wählt 15 aufsteigende Stufen und respektiert Anti-Wiederholung', () => {
    const firstRun = drawQuestionRun();
    expect(firstRun.questions).toHaveLength(15);
    firstRun.questions.forEach((q, idx) => {
      expect(q.tier).toBe(idx + 1);
      expect((firstRun.swapPool[q.tier] ?? []).length).toBeGreaterThanOrEqual(10);
    });

    const seen = new Set(firstRun.questions.map((q) => q.id));
    const secondRun = drawQuestionRun(seen);
    for (const q of secondRun.questions) {
      expect(seen.has(q.id)).toBe(false);
    }
  });
});
