import type { LightingEra, SoloVariant, TierLevel } from './types.js';

export interface LadderStep {
  tier: TierLevel;
  amount: number;
  label: string;
  era: LightingEra;
  suspenseMs: number;
  mpBasePoints: number;
}

export const MONEY_LADDER: readonly LadderStep[] = [
  { tier: 1, amount: 50, label: '50 €', era: 'opening', suspenseMs: 600, mpBasePoints: 100 },
  { tier: 2, amount: 100, label: '100 €', era: 'opening', suspenseMs: 650, mpBasePoints: 150 },
  { tier: 3, amount: 200, label: '200 €', era: 'opening', suspenseMs: 700, mpBasePoints: 200 },
  { tier: 4, amount: 300, label: '300 €', era: 'opening', suspenseMs: 750, mpBasePoints: 250 },
  { tier: 5, amount: 500, label: '500 €', era: 'opening', suspenseMs: 900, mpBasePoints: 350 },
  { tier: 6, amount: 1_000, label: '1.000 €', era: 'rising', suspenseMs: 950, mpBasePoints: 450 },
  { tier: 7, amount: 2_000, label: '2.000 €', era: 'rising', suspenseMs: 1_050, mpBasePoints: 550 },
  { tier: 8, amount: 4_000, label: '4.000 €', era: 'rising', suspenseMs: 1_150, mpBasePoints: 700 },
  { tier: 9, amount: 8_000, label: '8.000 €', era: 'rising', suspenseMs: 1_250, mpBasePoints: 850 },
  { tier: 10, amount: 16_000, label: '16.000 €', era: 'rising', suspenseMs: 1_450, mpBasePoints: 1_050 },
  { tier: 11, amount: 32_000, label: '32.000 €', era: 'highstakes', suspenseMs: 1_550, mpBasePoints: 1_250 },
  { tier: 12, amount: 64_000, label: '64.000 €', era: 'highstakes', suspenseMs: 1_650, mpBasePoints: 1_500 },
  { tier: 13, amount: 125_000, label: '125.000 €', era: 'highstakes', suspenseMs: 1_800, mpBasePoints: 1_800 },
  { tier: 14, amount: 500_000, label: '500.000 €', era: 'highstakes', suspenseMs: 1_950, mpBasePoints: 2_150 },
  { tier: 15, amount: 1_000_000, label: '1.000.000 €', era: 'million', suspenseMs: 2_200, mpBasePoints: 2_600 },
] as const;

export function getLadderStep(tier: TierLevel): LadderStep {
  return MONEY_LADDER[tier - 1];
}

export function isSafetyTier(tier: TierLevel, variant: SoloVariant): boolean {
  if (tier === 5) return true;
  if (tier === 10 && variant === 'classic') return true;
  return false;
}

export function getCurrentWinnings(completedTiers: number): number {
  if (completedTiers <= 0) return 0;
  const clamped = Math.min(completedTiers, 15);
  return MONEY_LADDER[clamped - 1].amount;
}

export function getGuaranteedAmount(completedTiers: number, variant: SoloVariant): number {
  if (variant === 'classic' && completedTiers >= 10) return 16_000;
  if (completedTiers >= 5) return 500;
  return 0;
}

export function formatEuro(amount: number): string {
  return `${amount.toLocaleString('de-DE')} €`;
}

export function formatPoints(points: number): string {
  return `${points.toLocaleString('de-DE')} Pkt.`;
}
