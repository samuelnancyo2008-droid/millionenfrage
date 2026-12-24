import {
  computeAudiencePoll,
  computeFiftyFifty,
  computePhoneCall,
  computeZusatzJoker,
  type Rng,
} from './jokers.js';
import { getCurrentWinnings, getGuaranteedAmount } from './ladder.js';
import type {
  AnswerIndex,
  FourthJokerMode,
  PhoneExpertId,
  QuizQuestion,
  SoloGameState,
  SoloVariant,
  TierLevel,
} from './types.js';

export function createSoloGame(
  questions: QuizQuestion[],
  variant: SoloVariant,
  fourthJokerMode: FourthJokerMode,
  swapPool: Partial<Record<TierLevel, QuizQuestion[]>> = {},
  topicLabel?: string,
): SoloGameState {
  if (questions.length !== 15) {
    throw new Error(`Solo game requires exactly 15 questions, received ${questions.length}.`);
  }

  return {
    variant,
    fourthJokerMode,
    questions: [...questions],
    swapPool,
    currentIndex: 0,
    completedTiers: 0,
    phase: 'question',
    selectedIndex: null,
    eliminatedIndices: [],
    availableJokers: {
      fiftyFifty: true,
      audience: true,
      phone: true,
      fourth: variant === 'risk',
    },
    usedJokersOnCurrent: [],
    jokersUsedTotal: 0,
    audienceResult: null,
    phoneResult: null,
    zusatzResult: null,
    swappedCurrent: false,
    finalWinnings: 0,
    records: [],
    topicLabel,
  };
}

export function getCurrentQuestion(state: SoloGameState): QuizQuestion {
  return state.questions[state.currentIndex];
}

export function selectAnswer(state: SoloGameState, index: AnswerIndex): SoloGameState {
  if (state.phase !== 'question') return state;
  if (state.eliminatedIndices.includes(index)) return state;
  return {
    ...state,
    selectedIndex: index,
  };
}

export function clearSelectedAnswer(state: SoloGameState): SoloGameState {
  if (state.phase !== 'question') return state;
  return {
    ...state,
    selectedIndex: null,
  };
}

export function lockAnswer(state: SoloGameState): SoloGameState {
  if (state.phase !== 'question' || state.selectedIndex === null) return state;
  return {
    ...state,
    phase: 'locked',
  };
}

export function resolveLockedAnswer(state: SoloGameState): SoloGameState {
  if (state.phase !== 'locked' || state.selectedIndex === null) return state;
  const question = getCurrentQuestion(state);
  const isCorrect = state.selectedIndex === question.correctIndex;

  const record = {
    questionId: question.id,
    tier: question.tier,
    category: question.category,
    correct: isCorrect,
    usedJokers: [...state.usedJokersOnCurrent],
  };

  if (isCorrect) {
    const completedTiers = state.currentIndex + 1;
    const isMillionaire = completedTiers >= 15;
    return {
      ...state,
      completedTiers,
      phase: isMillionaire ? 'millionaire' : 'reveal_correct',
      finalWinnings: isMillionaire ? 1_000_000 : getCurrentWinnings(completedTiers),
      records: [...state.records, record],
    };
  }

  const guaranteed = getGuaranteedAmount(state.completedTiers, state.variant);
  return {
    ...state,
    phase: 'reveal_wrong',
    finalWinnings: guaranteed,
    records: [...state.records, record],
  };
}

export function advanceToNextQuestion(state: SoloGameState): SoloGameState {
  if (state.phase !== 'reveal_correct') return state;
  if (state.currentIndex >= 14) {
    return {
      ...state,
      phase: 'millionaire',
      finalWinnings: 1_000_000,
    };
  }

  return {
    ...state,
    currentIndex: state.currentIndex + 1,
    phase: 'question',
    selectedIndex: null,
    eliminatedIndices: [],
    usedJokersOnCurrent: [],
    audienceResult: null,
    phoneResult: null,
    zusatzResult: null,
    swappedCurrent: false,
  };
}

export function walkAway(state: SoloGameState): SoloGameState {
  if (state.phase !== 'question') return state;
  const secured = getCurrentWinnings(state.completedTiers);
  return {
    ...state,
    phase: 'walked_away',
    finalWinnings: secured,
  };
}

export function useFiftyFiftyJoker(state: SoloGameState, rng: Rng = Math.random): SoloGameState {
  if (state.phase !== 'question' || !state.availableJokers.fiftyFifty) return state;
  const question = getCurrentQuestion(state);
  const eliminated = computeFiftyFifty(question.correctIndex, rng);
  const selectedStillValid =
    state.selectedIndex !== null && !eliminated.includes(state.selectedIndex);

  return {
    ...state,
    eliminatedIndices: eliminated,
    selectedIndex: selectedStillValid ? state.selectedIndex : null,
    availableJokers: { ...state.availableJokers, fiftyFifty: false },
    usedJokersOnCurrent: [...state.usedJokersOnCurrent, 'fiftyFifty'],
    jokersUsedTotal: state.jokersUsedTotal + 1,
  };
}

export function useAudienceJoker(state: SoloGameState, rng: Rng = Math.random): SoloGameState {
  if (state.phase !== 'question' || !state.availableJokers.audience) return state;
  const question = getCurrentQuestion(state);
  const audienceResult = computeAudiencePoll(question, state.eliminatedIndices, rng);

  return {
    ...state,
    audienceResult,
    availableJokers: { ...state.availableJokers, audience: false },
    usedJokersOnCurrent: [...state.usedJokersOnCurrent, 'audience'],
    jokersUsedTotal: state.jokersUsedTotal + 1,
  };
}

export function usePhoneJoker(
  state: SoloGameState,
  expertId: PhoneExpertId,
  rng: Rng = Math.random,
): SoloGameState {
  if (state.phase !== 'question' || !state.availableJokers.phone) return state;
  const question = getCurrentQuestion(state);
  const phoneResult = computePhoneCall(question, expertId, state.eliminatedIndices, rng);

  return {
    ...state,
    phoneResult,
    availableJokers: { ...state.availableJokers, phone: false },
    usedJokersOnCurrent: [...state.usedJokersOnCurrent, 'phone'],
    jokersUsedTotal: state.jokersUsedTotal + 1,
  };
}

export function useFourthJoker(state: SoloGameState, rng: Rng = Math.random): SoloGameState {
  if (state.phase !== 'question' || !state.availableJokers.fourth) return state;
  const question = getCurrentQuestion(state);

  if (state.fourthJokerMode === 'swap') {
    const candidates = (state.swapPool[question.tier] ?? []).filter((q) => q.id !== question.id);
    if (candidates.length > 0) {
      const replacement = candidates[Math.floor(rng() * candidates.length)];
      const nextQuestions = [...state.questions];
      nextQuestions[state.currentIndex] = replacement;
      return {
        ...state,
        questions: nextQuestions,
        selectedIndex: null,
        eliminatedIndices: [],
        audienceResult: null,
        phoneResult: null,
        zusatzResult: null,
        swappedCurrent: true,
        availableJokers: { ...state.availableJokers, fourth: false },
        usedJokersOnCurrent: [...state.usedJokersOnCurrent, 'fourth'],
        jokersUsedTotal: state.jokersUsedTotal + 1,
      };
    }
  }

  // Default or fallback if no swap question available: Zusatzjoker
  const zusatzResult = computeZusatzJoker(question, state.eliminatedIndices, rng);
  return {
    ...state,
    zusatzResult,
    availableJokers: { ...state.availableJokers, fourth: false },
    usedJokersOnCurrent: [...state.usedJokersOnCurrent, 'fourth'],
    jokersUsedTotal: state.jokersUsedTotal + 1,
  };
}
