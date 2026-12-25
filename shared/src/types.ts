export type AnswerIndex = 0 | 1 | 2 | 3;

export const ANSWER_LETTERS: readonly ['A', 'B', 'C', 'D'] = ['A', 'B', 'C', 'D'] as const;

export type TierLevel =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15;

export type LightingEra = 'opening' | 'rising' | 'highstakes' | 'million';

export type CategoryId =
  | 'geschichte'
  | 'wissenschaft'
  | 'geografie'
  | 'kultur'
  | 'musik_film'
  | 'sport'
  | 'politik_wirtschaft'
  | 'natur'
  | 'technik'
  | 'alltag_sprache';

export const CATEGORY_META: Record<
  CategoryId,
  { label: string; shortLabel: string; accent: string }
> = {
  geschichte: { label: 'Geschichte', shortLabel: 'Geschichte', accent: '#E5B85B' },
  wissenschaft: { label: 'Wissenschaft', shortLabel: 'Wissenschaft', accent: '#38BDF8' },
  geografie: { label: 'Geografie', shortLabel: 'Geografie', accent: '#34D399' },
  kultur: { label: 'Kultur & Kunst', shortLabel: 'Kultur', accent: '#C084FC' },
  musik_film: { label: 'Musik & Film', shortLabel: 'Musik & Film', accent: '#F472B6' },
  sport: { label: 'Sport', shortLabel: 'Sport', accent: '#FB923C' },
  politik_wirtschaft: { label: 'Politik & Wirtschaft', shortLabel: 'Politik', accent: '#60A5FA' },
  natur: { label: 'Natur & Tiere', shortLabel: 'Natur', accent: '#4ADE80' },
  technik: { label: 'Technik & Digital', shortLabel: 'Technik', accent: '#22D3EE' },
  alltag_sprache: { label: 'Alltag & Sprache', shortLabel: 'Alltag', accent: '#FBBF24' },
};

export const ALL_CATEGORIES: readonly CategoryId[] = Object.keys(CATEGORY_META) as CategoryId[];

export interface QuizQuestion {
  id: string;
  tier: TierLevel;
  category: CategoryId;
  prompt: string;
  answers: [string, string, string, string];
  correctIndex: AnswerIndex;
  fact: string;
}

export type PublicQuizQuestion = Omit<QuizQuestion, 'correctIndex' | 'fact'>;

export type SoloVariant = 'classic' | 'risk';

export type FourthJokerMode = 'zusatz' | 'swap';

export type JokerId = 'fiftyFifty' | 'audience' | 'phone' | 'fourth';

export type PhoneExpertId = 'clara' | 'lukas' | 'elena' | 'jonas';

export interface PhoneExpert {
  id: PhoneExpertId;
  name: string;
  role: string;
  specialtyLabel: string;
  specialties: CategoryId[];
  bio: string;
  initials: string;
  accent: string;
}

export type ConfidenceLevel = 'sehr_sicher' | 'ziemlich_sicher' | 'tendenz' | 'unsicher';

export interface AudienceResult {
  percentages: [number, number, number, number];
  topChoice: AnswerIndex;
}

export interface PhoneResult {
  expertId: PhoneExpertId;
  expertName: string;
  expertRole: string;
  suggestedIndex: AnswerIndex;
  confidence: ConfidenceLevel;
  dialogue: string[];
}

export interface ZusatzResult {
  guestName: string;
  guestCity: string;
  suggestedIndex: AnswerIndex;
  confidence: Exclude<ConfidenceLevel, 'unsicher'>;
  statement: string;
}

export type AvatarId =
  | 'crown'
  | 'diamond'
  | 'star'
  | 'shield'
  | 'flame'
  | 'compass'
  | 'owl'
  | 'bolt';

export interface SoloAnswerRecord {
  questionId: string;
  tier: TierLevel;
  category: CategoryId;
  correct: boolean;
  usedJokers: JokerId[];
}

export type SoloPhase =
  | 'question'
  | 'locked'
  | 'reveal_correct'
  | 'reveal_wrong'
  | 'walked_away'
  | 'millionaire';

export interface SoloGameState {
  variant: SoloVariant;
  fourthJokerMode: FourthJokerMode;
  questions: QuizQuestion[]; // 15 questions, index 0..14
  swapPool: Partial<Record<TierLevel, QuizQuestion[]>>;
  currentIndex: number; // 0..14
  completedTiers: number; // 0..15
  phase: SoloPhase;
  selectedIndex: AnswerIndex | null;
  eliminatedIndices: AnswerIndex[];
  availableJokers: Record<JokerId, boolean>;
  usedJokersOnCurrent: JokerId[];
  jokersUsedTotal: number;
  audienceResult: AudienceResult | null;
  phoneResult: PhoneResult | null;
  zusatzResult: ZusatzResult | null;
  swappedCurrent: boolean;
  finalWinnings: number;
  records: SoloAnswerRecord[];
  topicLabel?: string;
}

// --- Multiplayer Types ---

export type MultiplayerTimerSeconds = 20 | 30 | 45 | 60;

export interface MultiplayerRoomSettings {
  timerSeconds: MultiplayerTimerSeconds;
  fourthJokerMode: FourthJokerMode;
  topicPrompt: string; // empty = kuratiert
  useAiPack: boolean;
}

export type MultiplayerPhase = 'lobby' | 'question' | 'reveal' | 'podium';

export interface MultiplayerPlayerPublic {
  playerId: string;
  name: string;
  avatar: AvatarId;
  isHost: boolean;
  connected: boolean;
  score: number;
  correctCount: number;
  streak: number;
  bestStreak: number;
  totalResponseMs: number;
  answeredCount: number;
  hasLockedCurrent: boolean;
  jokersLeft: Record<JokerId, boolean>;
  jokersUsedCount: number;
  lastRoundDelta: number;
  lastAnswerIndex: AnswerIndex | null;
  lastAnswerCorrect: boolean | null;
}

export interface MultiplayerRevealPayload {
  questionIndex: number;
  tier: TierLevel;
  correctIndex: AnswerIndex;
  fact: string;
  playerResults: Array<{
    playerId: string;
    answerIndex: AnswerIndex | null;
    correct: boolean;
    pointsEarned: number;
    speedBonus: number;
    streakAfter: number;
    totalScore: number;
    responseMs: number | null;
    swappedCorrectIndex?: AnswerIndex;
    swappedFact?: string;
  }>;
}

export interface MultiplayerAward {
  id: string;
  title: string;
  subtitle: string;
  playerId: string;
  playerName: string;
}

export interface MultiplayerRoomView {
  roomCode: string;
  phase: MultiplayerPhase;
  settings: MultiplayerRoomSettings;
  players: MultiplayerPlayerPublic[];
  questionIndex: number; // 0..14
  totalQuestions: number;
  currentQuestion: PublicQuizQuestion | null;
  questionEndsAt: number | null; // epoch ms
  serverNow: number; // epoch ms for device clock skew compensation
  reveal: MultiplayerRevealPayload | null;
  awards: MultiplayerAward[];
  aiPackActive: boolean;
  aiPackTitle?: string;
}

export interface PrivateJokerState {
  questionIndex: number;
  lockedAnswer: AnswerIndex | null;
  eliminatedIndices: AnswerIndex[];
  audienceResult: AudienceResult | null;
  phoneResult: PhoneResult | null;
  zusatzResult: ZusatzResult | null;
  swappedQuestion: PublicQuizQuestion | null;
}

export interface RoomJoinAck {
  ok: boolean;
  error?: string;
  roomCode?: string;
  playerId?: string;
  sessionToken?: string;
  room?: MultiplayerRoomView;
}

export interface JokerUseAck {
  ok: boolean;
  error?: string;
  privateState?: PrivateJokerState;
}

export interface ClientToServerEvents {
  'room:create': (
    payload: { name: string; avatar: AvatarId; settings?: Partial<MultiplayerRoomSettings> },
    ack: (res: RoomJoinAck) => void,
  ) => void;
  'room:join': (
    payload: { roomCode: string; name: string; avatar: AvatarId },
    ack: (res: RoomJoinAck) => void,
  ) => void;
  'room:reconnect': (
    payload: { roomCode: string; sessionToken: string },
    ack: (res: RoomJoinAck) => void,
  ) => void;
  'room:updateSettings': (
    payload: { settings: Partial<MultiplayerRoomSettings> },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'room:start': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
  'room:lockAnswer': (
    payload: { answerIndex: AnswerIndex },
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'room:useJoker': (
    payload: { jokerId: JokerId; expertId?: PhoneExpertId },
    ack: (res: JokerUseAck) => void,
  ) => void;
  'room:nextQuestion': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
  'room:playAgain': (ack?: (res: { ok: boolean; error?: string }) => void) => void;
  'room:leave': () => void;
}

export interface ServerToClientEvents {
  'room:state': (room: MultiplayerRoomView) => void;
  'room:privateJoker': (state: PrivateJokerState) => void;
  'room:closed': (payload: { reason: string }) => void;
}
