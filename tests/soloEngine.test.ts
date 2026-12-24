import { describe, expect, it } from 'vitest';
import {
  advanceToNextQuestion,
  createSoloGame,
  drawQuestionRun,
  getCurrentQuestion,
  lockAnswer,
  resolveLockedAnswer,
  selectAnswer,
  useAudienceJoker,
  useFiftyFiftyJoker,
  useFourthJoker,
  usePhoneJoker,
  walkAway,
  type AnswerIndex,
} from '../shared/src/index.js';

function seededRng(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('Solo-Regelwerk (Klassisch & Risiko)', () => {
  it('spielt eine komplette 15-Stufen-Runde bis zur 1.000.000 € korrekt durch', () => {
    const rng = seededRng(7);
    const { questions, swapPool } = drawQuestionRun(new Set(), rng);
    let state = createSoloGame(questions, 'classic', 'zusatz', swapPool);

    expect(state.availableJokers.fourth).toBe(false);

    for (let i = 0; i < 15; i += 1) {
      const q = getCurrentQuestion(state);
      state = selectAnswer(state, q.correctIndex);
      state = lockAnswer(state);
      expect(state.phase).toBe('locked');
      state = resolveLockedAnswer(state);

      if (i < 14) {
        expect(state.phase).toBe('reveal_correct');
        state = advanceToNextQuestion(state);
      } else {
        expect(state.phase).toBe('millionaire');
        expect(state.finalWinnings).toBe(1_000_000);
        expect(state.completedTiers).toBe(15);
      }
    }
  });

  it('unterscheidet Sicherheitsstufen exakt zwischen Klassisch (16.000 €) und Risiko (500 €)', () => {
    const rng = seededRng(13);
    const { questions, swapPool } = drawQuestionRun(new Set(), rng);

    const runToTier11AndFail = (variant: 'classic' | 'risk') => {
      let state = createSoloGame(questions, variant, 'zusatz', swapPool);
      // Answer tiers 1..10 correctly
      for (let i = 0; i < 10; i += 1) {
        const q = getCurrentQuestion(state);
        state = advanceToNextQuestion(resolveLockedAnswer(lockAnswer(selectAnswer(state, q.correctIndex))));
      }
      // Fail on tier 11 (32.000 €)
      const q11 = getCurrentQuestion(state);
      const wrongIdx = ((q11.correctIndex + 1) % 4) as AnswerIndex;
      state = resolveLockedAnswer(lockAnswer(selectAnswer(state, wrongIdx)));
      return state;
    };

    const classicResult = runToTier11AndFail('classic');
    expect(classicResult.phase).toBe('reveal_wrong');
    expect(classicResult.finalWinnings).toBe(16_000);

    const riskResult = runToTier11AndFail('risk');
    expect(riskResult.phase).toBe('reveal_wrong');
    expect(riskResult.finalWinnings).toBe(500);
  });

  it('sichert beim Aussteigen exakt die zuletzt gelöste Gewinnstufe', () => {
    const { questions, swapPool } = drawQuestionRun(new Set(), seededRng(19));
    let state = createSoloGame(questions, 'risk', 'zusatz', swapPool);

    // Solve 7 questions -> 2.000 €
    for (let i = 0; i < 7; i += 1) {
      const q = getCurrentQuestion(state);
      state = advanceToNextQuestion(resolveLockedAnswer(lockAnswer(selectAnswer(state, q.correctIndex))));
    }

    state = walkAway(state);
    expect(state.phase).toBe('walked_away');
    expect(state.finalWinnings).toBe(2_000);
  });

  it('alle 4 Joker (50:50, Publikum, Telefon, Zusatz & Tausch) funktionieren regelkonform', () => {
    const rng = seededRng(101);
    const { questions, swapPool } = drawQuestionRun(new Set(), rng);
    let state = createSoloGame(questions, 'risk', 'zusatz', swapPool);
    const q = getCurrentQuestion(state);

    // 50:50 eliminates exactly 2 wrong options
    state = useFiftyFiftyJoker(state, rng);
    expect(state.eliminatedIndices).toHaveLength(2);
    expect(state.eliminatedIndices).not.toContain(q.correctIndex);
    expect(state.availableJokers.fiftyFifty).toBe(false);

    // Audience poll sums to 100% and gives 0% to eliminated options
    state = useAudienceJoker(state, rng);
    expect(state.audienceResult).not.toBeNull();
    const sum = state.audienceResult!.percentages.reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
    for (const elim of state.eliminatedIndices) {
      expect(state.audienceResult!.percentages[elim]).toBe(0);
    }

    // Phone joker produces dialogue and valid suggestion
    state = usePhoneJoker(state, 'lukas', rng);
    expect(state.phoneResult?.dialogue.length).toBeGreaterThanOrEqual(2);
    expect(state.eliminatedIndices).not.toContain(state.phoneResult!.suggestedIndex);

    // 4th joker as Zusatzjoker
    state = useFourthJoker(state, rng);
    expect(state.zusatzResult?.guestName.length).toBeGreaterThan(2);
    expect(state.availableJokers.fourth).toBe(false);

    // 4th joker as Swap replaces the question cleanly
    let swapState = createSoloGame(questions, 'risk', 'swap', swapPool);
    const origId = getCurrentQuestion(swapState).id;
    swapState = useFourthJoker(swapState, rng);
    expect(swapState.swappedCurrent).toBe(true);
    expect(getCurrentQuestion(swapState).id).not.toBe(origId);
    expect(getCurrentQuestion(swapState).tier).toBe(1);
  });
});
