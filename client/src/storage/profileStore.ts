import {
  ALL_CATEGORIES,
  CURATED_QUESTIONS,
  type AvatarId,
  type CategoryId,
  type FourthJokerMode,
  type SoloAnswerRecord,
  type SoloVariant,
} from '@millionenfrage/shared';

export interface CategoryStat {
  answered: number;
  correct: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  unlockedAt?: string;
}

export const ACHIEVEMENT_CATALOG: readonly Omit<AchievementDef, 'unlockedAt'>[] = [
  {
    id: 'first_safe',
    title: 'Sicherheitsnetz erreicht',
    description: 'Zum ersten Mal die 500 €-Marke geknackt.',
  },
  {
    id: 'second_safe',
    title: 'Fünfstellig im Studio',
    description: 'Die 16.000 €-Hürde erfolgreich gemeistert.',
  },
  {
    id: 'no_joker_16k',
    title: 'Eiskalter Kopf',
    description: 'Bis 16.000 € gelangt, ohne einen einzigen Joker einzusetzen.',
  },
  {
    id: 'risk_master',
    title: 'Risiko-Nervenkitzel',
    description: 'In der Risiko-Variante mindestens 32.000 € gewonnen.',
  },
  {
    id: 'millionaire',
    title: 'Die Millionenfrage geknackt',
    description: 'Alle 15 Stufen gelöst und 1.000.000 € abgeräumt.',
  },
  {
    id: 'multiplayer_win',
    title: 'Show-Champion',
    description: 'Ein Online-Show-Duell gegen Freunde gewonnen.',
  },
  {
    id: 'encyclopedia_50',
    title: 'Wissensdurst',
    description: 'Mindestens 50 Fragen korrekt beantwortet.',
  },
];

export interface UserSettings {
  muted: boolean;
  fastMode: boolean;
  haptics: boolean;
  defaultFourthJoker: FourthJokerMode;
}

export interface CareerStats {
  gamesPlayed: number;
  millionaireWins: number;
  totalWinnings: number;
  bestClassic: number;
  bestRisk: number;
  totalCorrect: number;
  totalAnswered: number;
  bestSoloStreak: number;
  multiplayerGames: number;
  multiplayerWins: number;
  categoryStats: Record<CategoryId, CategoryStat>;
  unlockedAchievements: Record<string, string>;
}

export interface PlayerProfileData {
  name: string;
  avatar: AvatarId;
  settings: UserSettings;
  stats: CareerStats;
  seenQuestionIds: string[];
}

const STORAGE_KEY = 'millionenfrage_profile_v1';

function createEmptyCategoryStats(): Record<CategoryId, CategoryStat> {
  const rec = {} as Record<CategoryId, CategoryStat>;
  for (const cat of ALL_CATEGORIES) {
    rec[cat] = { answered: 0, correct: 0 };
  }
  return rec;
}

export function createDefaultProfile(): PlayerProfileData {
  return {
    name: 'Kandidat',
    avatar: 'crown',
    settings: {
      muted: false,
      fastMode: false,
      haptics: true,
      defaultFourthJoker: 'zusatz',
    },
    stats: {
      gamesPlayed: 0,
      millionaireWins: 0,
      totalWinnings: 0,
      bestClassic: 0,
      bestRisk: 0,
      totalCorrect: 0,
      totalAnswered: 0,
      bestSoloStreak: 0,
      multiplayerGames: 0,
      multiplayerWins: 0,
      categoryStats: createEmptyCategoryStats(),
      unlockedAchievements: {},
    },
    seenQuestionIds: [],
  };
}

export function loadProfile(): PlayerProfileData {
  if (typeof window === 'undefined') return createDefaultProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfileData>;
    const def = createDefaultProfile();
    return {
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 20) : def.name,
      avatar: parsed.avatar ?? def.avatar,
      settings: {
        ...def.settings,
        ...(parsed.settings ?? {}),
      },
      stats: {
        ...def.stats,
        ...(parsed.stats ?? {}),
        categoryStats: {
          ...def.stats.categoryStats,
          ...(parsed.stats?.categoryStats ?? {}),
        },
        unlockedAchievements: {
          ...(parsed.stats?.unlockedAchievements ?? {}),
        },
      },
      seenQuestionIds: Array.isArray(parsed.seenQuestionIds) ? parsed.seenQuestionIds : [],
    };
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfileData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues
  }
}

export interface SoloRunSummaryInput {
  variant: SoloVariant;
  finalWinnings: number;
  completedTiers: number;
  records: SoloAnswerRecord[];
}

export function recordSoloRun(
  profile: PlayerProfileData,
  summary: SoloRunSummaryInput,
): { updated: PlayerProfileData; newlyUnlocked: string[] } {
  const next: PlayerProfileData = structuredClone(profile);
  const s = next.stats;
  s.gamesPlayed += 1;
  s.totalWinnings += summary.finalWinnings;

  if (summary.variant === 'classic' && summary.finalWinnings > s.bestClassic) {
    s.bestClassic = summary.finalWinnings;
  }
  if (summary.variant === 'risk' && summary.finalWinnings > s.bestRisk) {
    s.bestRisk = summary.finalWinnings;
  }
  if (summary.completedTiers >= 15) {
    s.millionaireWins += 1;
  }

  let runCorrect = 0;
  let jokersBeforeTier10 = 0;
  const seenSet = new Set(next.seenQuestionIds);

  for (const r of summary.records) {
    s.totalAnswered += 1;
    if (r.correct) {
      s.totalCorrect += 1;
      runCorrect += 1;
    }
    const catStat = s.categoryStats[r.category] ?? { answered: 0, correct: 0 };
    catStat.answered += 1;
    if (r.correct) catStat.correct += 1;
    s.categoryStats[r.category] = catStat;

    if (r.tier <= 10) {
      jokersBeforeTier10 += r.usedJokers.length;
    }
    if (!r.questionId.startsWith('ai_')) {
      seenSet.add(r.questionId);
    }
  }

  if (runCorrect > s.bestSoloStreak) {
    s.bestSoloStreak = runCorrect;
  }

  // Keep anti-repeat history bounded cleanly (auto-rotates dynamically at ~92% of curated pool)
  const rotationLimit = Math.floor(CURATED_QUESTIONS.length * 0.92);
  next.seenQuestionIds = seenSet.size >= rotationLimit ? [...seenSet].slice(-90) : [...seenSet];

  const newlyUnlocked: string[] = [];
  const unlock = (id: string) => {
    if (!s.unlockedAchievements[id]) {
      s.unlockedAchievements[id] = new Date().toISOString();
      newlyUnlocked.push(id);
    }
  };

  if (summary.completedTiers >= 5) unlock('first_safe');
  if (summary.completedTiers >= 10) unlock('second_safe');
  if (summary.completedTiers >= 10 && jokersBeforeTier10 === 0) unlock('no_joker_16k');
  if (summary.variant === 'risk' && summary.finalWinnings >= 32_000) unlock('risk_master');
  if (summary.completedTiers >= 15) unlock('millionaire');
  if (s.totalCorrect >= 50) unlock('encyclopedia_50');

  saveProfile(next);
  return { updated: next, newlyUnlocked };
}

export function recordMultiplayerFinish(
  profile: PlayerProfileData,
  won: boolean,
  correctCount: number,
): PlayerProfileData {
  const next: PlayerProfileData = structuredClone(profile);
  next.stats.multiplayerGames += 1;
  if (won) {
    next.stats.multiplayerWins += 1;
    if (!next.stats.unlockedAchievements.multiplayer_win) {
      next.stats.unlockedAchievements.multiplayer_win = new Date().toISOString();
    }
  }
  next.stats.totalCorrect += correctCount;
  next.stats.totalAnswered += 15;
  if (next.stats.totalCorrect >= 50 && !next.stats.unlockedAchievements.encyclopedia_50) {
    next.stats.unlockedAchievements.encyclopedia_50 = new Date().toISOString();
  }
  saveProfile(next);
  return next;
}
