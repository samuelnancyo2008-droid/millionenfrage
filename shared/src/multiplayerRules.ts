import { getLadderStep } from './ladder.js';
import type { MultiplayerAward, MultiplayerPlayerPublic, TierLevel } from './types.js';

export interface RoundScoreInput {
  tier: TierLevel;
  correct: boolean;
  previousStreak: number;
  responseMs: number | null;
  timerSeconds: number;
}

export interface RoundScoreOutput {
  pointsEarned: number;
  speedBonus: number;
  streakAfter: number;
  multiplier: number;
}

export function getStreakMultiplier(streak: number): number {
  if (streak >= 5) return 1.5;
  if (streak === 4) return 1.35;
  if (streak === 3) return 1.2;
  if (streak === 2) return 1.1;
  return 1.0;
}

export function calculateMultiplayerRoundScore(input: RoundScoreInput): RoundScoreOutput {
  if (!input.correct) {
    return {
      pointsEarned: 0,
      speedBonus: 0,
      streakAfter: 0,
      multiplier: 1.0,
    };
  }

  const step = getLadderStep(input.tier);
  const streakAfter = input.previousStreak + 1;
  const multiplier = getStreakMultiplier(streakAfter);
  const baseWithStreak = Math.round(step.mpBasePoints * multiplier);

  const totalMs = Math.max(1000, input.timerSeconds * 1000);
  const elapsed = input.responseMs !== null ? Math.min(totalMs, Math.max(0, input.responseMs)) : totalMs;
  const remainingRatio = Math.max(0, 1 - elapsed / totalMs);
  // Up to 20% speed bonus for crisp, confident answers
  const speedBonus = Math.round(step.mpBasePoints * 0.2 * remainingRatio);

  return {
    pointsEarned: baseWithStreak + speedBonus,
    speedBonus,
    streakAfter,
    multiplier,
  };
}

export function sortMultiplayerStandings(
  players: readonly MultiplayerPlayerPublic[],
): MultiplayerPlayerPublic[] {
  return [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    const avgA = a.answeredCount > 0 ? a.totalResponseMs / a.answeredCount : Number.MAX_SAFE_INTEGER;
    const avgB = b.answeredCount > 0 ? b.totalResponseMs / b.answeredCount : Number.MAX_SAFE_INTEGER;
    return avgA - avgB;
  });
}

export function computeMultiplayerAwards(
  players: readonly MultiplayerPlayerPublic[],
): MultiplayerAward[] {
  if (players.length === 0) return [];
  const ranked = sortMultiplayerStandings(players);
  const awards: MultiplayerAward[] = [];

  const champ = ranked[0];
  awards.push({
    id: 'champion',
    title: 'Show-Champion',
    subtitle: `${champ.score.toLocaleString('de-DE')} Punkte · ${champ.correctCount}/15 richtig`,
    playerId: champ.playerId,
    playerName: champ.name,
  });

  // Fastest average response time among players with at least 3 answers
  const speedCandidates = players.filter((p) => p.answeredCount >= 1);
  if (speedCandidates.length > 0) {
    const fastest = [...speedCandidates].sort(
      (a, b) => a.totalResponseMs / a.answeredCount - b.totalResponseMs / b.answeredCount,
    )[0];
    const avgSec = (fastest.totalResponseMs / fastest.answeredCount / 1000).toFixed(1);
    awards.push({
      id: 'speedster',
      title: 'Blitzdenker',
      subtitle: `Ø ${avgSec} Sek. pro Antwort`,
      playerId: fastest.playerId,
      playerName: fastest.name,
    });
  }

  // Longest streak
  const streakLeader = [...players].sort((a, b) => b.bestStreak - a.bestStreak)[0];
  if (streakLeader.bestStreak >= 2) {
    awards.push({
      id: 'streak',
      title: 'Nerven aus Stahl',
      subtitle: `${streakLeader.bestStreak} richtige Antworten in Folge`,
      playerId: streakLeader.playerId,
      playerName: streakLeader.name,
    });
  }

  return awards;
}
