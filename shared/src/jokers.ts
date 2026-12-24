import {
  ANSWER_LETTERS,
  type AnswerIndex,
  type AudienceResult,
  type ConfidenceLevel,
  type PhoneExpert,
  type PhoneExpertId,
  type PhoneResult,
  type QuizQuestion,
  type ZusatzResult,
} from './types.js';

export type Rng = () => number;

export const PHONE_EXPERTS: readonly PhoneExpert[] = [
  {
    id: 'clara',
    name: 'Dr. Clara Brandt',
    role: 'Historikerin & Publizistin',
    specialtyLabel: 'Geschichte · Politik · Wirtschaft',
    specialties: ['geschichte', 'politik_wirtschaft'],
    bio: 'Kennt historische Epochen, Verträge, Weltpolitik und ökonomische Zusammenhänge im Schlaf.',
    initials: 'CB',
    accent: '#E5B85B',
  },
  {
    id: 'lukas',
    name: 'Prof. Lukas Weber',
    role: 'Physiker & Systemarchitekt',
    specialtyLabel: 'Wissenschaft · Natur · Technik',
    specialties: ['wissenschaft', 'natur', 'technik'],
    bio: 'Analytisch, präzise und sattelfest in Physik, Biologie, Chemie, Astronomie und Digitaltechnik.',
    initials: 'LW',
    accent: '#38BDF8',
  },
  {
    id: 'elena',
    name: 'Elena Rossi',
    role: 'Kulturredakteurin',
    specialtyLabel: 'Kultur & Kunst · Musik & Film',
    specialties: ['kultur', 'musik_film'],
    bio: 'Zuhause in Opernhäusern, Museen, Literaturklassikern, Kino-Geschichte und Popkultur.',
    initials: 'ER',
    accent: '#C084FC',
  },
  {
    id: 'jonas',
    name: 'Jonas Richter',
    role: 'Weltreisender & Sportjournalist',
    specialtyLabel: 'Geografie · Sport · Alltag & Sprache',
    specialties: ['geografie', 'sport', 'alltag_sprache'],
    bio: 'Reist rund um den Globus, kennt Hauptstädte, Rekorde, Redewendungen und überraschendes Alltagswissen.',
    initials: 'JR',
    accent: '#34D399',
  },
] as const;

export function getPhoneExpert(id: PhoneExpertId): PhoneExpert {
  return PHONE_EXPERTS.find((e) => e.id === id) ?? PHONE_EXPERTS[0];
}

const STUDIO_GUESTS: readonly { name: string; city: string }[] = [
  { name: 'Sabine M.', city: 'Hamburg' },
  { name: 'Markus K.', city: 'München' },
  { name: 'Tanja W.', city: 'Köln' },
  { name: 'Stefan B.', city: 'Stuttgart' },
  { name: 'Kathrin L.', city: 'Leipzig' },
  { name: 'Daniel H.', city: 'Frankfurt' },
  { name: 'Miriam S.', city: 'Wien' },
  { name: 'Tobias R.', city: 'Zürich' },
  { name: 'Anja P.', city: 'Berlin' },
  { name: 'Florian G.', city: 'Hannover' },
  { name: 'Nadine F.', city: 'Düsseldorf' },
  { name: 'Christian D.', city: 'Bremen' },
];

export function computeFiftyFifty(
  correctIndex: AnswerIndex,
  rng: Rng = Math.random,
): [AnswerIndex, AnswerIndex] {
  const wrongIndices = ([0, 1, 2, 3] as AnswerIndex[]).filter((i) => i !== correctIndex);
  // Shuffle wrongIndices with Fisher-Yates
  for (let i = wrongIndices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [wrongIndices[i], wrongIndices[j]] = [wrongIndices[j], wrongIndices[i]];
  }
  const eliminated: [AnswerIndex, AnswerIndex] = [wrongIndices[0], wrongIndices[1]];
  eliminated.sort((a, b) => a - b);
  return eliminated;
}

export function computeAudiencePoll(
  question: QuizQuestion,
  eliminatedIndices: readonly AnswerIndex[] = [],
  rng: Rng = Math.random,
): AudienceResult {
  const activeIndices = ([0, 1, 2, 3] as AnswerIndex[]).filter(
    (idx) => !eliminatedIndices.includes(idx),
  );
  const wrongActive = activeIndices.filter((idx) => idx !== question.correctIndex);

  // Calibrate audience accuracy realistically by difficulty tier (1..15)
  const tier = question.tier;
  let correctBase: number;
  let spread: number;

  if (tier <= 4) {
    correctBase = 84 - tier * 2;
    spread = 8;
  } else if (tier <= 8) {
    correctBase = 68 - (tier - 5) * 4;
    spread = 10;
  } else if (tier <= 12) {
    correctBase = 48 - (tier - 9) * 3;
    spread = 12;
  } else {
    correctBase = 36 - (tier - 13) * 3;
    spread = 14;
  }

  // If 50:50 already narrowed it down to 2 answers, the audience gets noticeably sharper
  if (activeIndices.length === 2) {
    correctBase = Math.min(92, correctBase + 16);
  }

  // Rare realistic twist on very high tiers (12+): audience can slightly favor a plausible distractor
  const audienceMiss = tier >= 12 && rng() < (tier - 10) * 0.055;
  let correctShare = Math.round(correctBase + (rng() - 0.5) * 2 * spread);
  correctShare = Math.max(18, Math.min(95, correctShare));

  const percentages: [number, number, number, number] = [0, 0, 0, 0];

  if (wrongActive.length === 0) {
    percentages[question.correctIndex] = 100;
    return { percentages, topChoice: question.correctIndex };
  }

  if (audienceMiss && wrongActive.length > 0) {
    // Swap leader to one wrong option so high-tier polls stay authentically tense
    const distractor = wrongActive[Math.floor(rng() * wrongActive.length)];
    const leaderShare = Math.min(54, Math.max(34, correctShare + 6));
    const trueShare = Math.max(20, leaderShare - Math.round(4 + rng() * 10));
    percentages[distractor] = leaderShare;
    percentages[question.correctIndex] = trueShare;
    const remainingWrong = wrongActive.filter((idx) => idx !== distractor);
    distributeRemainder(percentages, remainingWrong, 100 - leaderShare - trueShare, rng);
  } else {
    percentages[question.correctIndex] = correctShare;
    distributeRemainder(percentages, wrongActive, 100 - correctShare, rng);
  }

  // Determine top choice
  let topChoice: AnswerIndex = activeIndices[0];
  for (const idx of activeIndices) {
    if (percentages[idx] > percentages[topChoice]) {
      topChoice = idx;
    }
  }

  return { percentages, topChoice };
}

function distributeRemainder(
  target: [number, number, number, number],
  indices: AnswerIndex[],
  remainder: number,
  rng: Rng,
): void {
  if (indices.length === 0 || remainder <= 0) return;
  if (indices.length === 1) {
    target[indices[0]] += remainder;
    return;
  }

  const weights = indices.map(() => 0.35 + rng());
  const sumWeights = weights.reduce((a, b) => a + b, 0);
  let assigned = 0;

  for (let i = 0; i < indices.length; i += 1) {
    if (i === indices.length - 1) {
      target[indices[i]] += Math.max(0, remainder - assigned);
    } else {
      const val = Math.floor((weights[i] / sumWeights) * remainder);
      target[indices[i]] += val;
      assigned += val;
    }
  }
}

export function computePhoneCall(
  question: QuizQuestion,
  expertId: PhoneExpertId,
  eliminatedIndices: readonly AnswerIndex[] = [],
  rng: Rng = Math.random,
): PhoneResult {
  const expert = getPhoneExpert(expertId);
  const isSpecialty = expert.specialties.includes(question.category);
  const activeWrong = ([0, 1, 2, 3] as AnswerIndex[]).filter(
    (idx) => idx !== question.correctIndex && !eliminatedIndices.includes(idx),
  );

  // Calibrated probability of expert picking the correct answer
  let accuracy: number;
  if (question.tier <= 5) {
    accuracy = isSpecialty ? 0.98 : 0.9;
  } else if (question.tier <= 10) {
    accuracy = isSpecialty ? 0.91 : 0.74;
  } else if (question.tier <= 13) {
    accuracy = isSpecialty ? 0.82 : 0.58;
  } else {
    accuracy = isSpecialty ? 0.72 : 0.45;
  }

  if (activeWrong.length === 1) {
    accuracy = Math.min(0.98, accuracy + 0.12);
  }

  const getsItRight = rng() < accuracy;
  const suggestedIndex: AnswerIndex =
    getsItRight || activeWrong.length === 0
      ? question.correctIndex
      : activeWrong[Math.floor(rng() * activeWrong.length)];

  const letter = ANSWER_LETTERS[suggestedIndex];
  const answerText = question.answers[suggestedIndex];

  let confidence: ConfidenceLevel;
  if (getsItRight && (question.tier <= 6 || (isSpecialty && question.tier <= 11))) {
    confidence = 'sehr_sicher';
  } else if (getsItRight && (isSpecialty || question.tier <= 11)) {
    confidence = 'ziemlich_sicher';
  } else if (question.tier <= 12) {
    confidence = 'tendenz';
  } else {
    confidence = 'unsicher';
  }

  const dialogue = buildExpertDialogue(expert, letter, answerText, confidence, isSpecialty, rng);

  return {
    expertId: expert.id,
    expertName: expert.name,
    expertRole: expert.role,
    suggestedIndex,
    confidence,
    dialogue,
  };
}

function buildExpertDialogue(
  expert: PhoneExpert,
  letter: string,
  answerText: string,
  confidence: ConfidenceLevel,
  isSpecialty: boolean,
  rng: Rng,
): string[] {
  const greeting =
    rng() > 0.5
      ? `Hallo! ${expert.name} hier – gib mir kurz eine Sekunde zum Nachdenken …`
      : `Grüß dich! Gute Frage, lass mich das direkt einordnen …`;

  if (confidence === 'sehr_sicher') {
    const body = isSpecialty
      ? `Das ist genau mein Fachgebiet! Da musst du überhaupt nicht zögern: Es ist ganz klar ${letter} – „${answerText}“.`
      : `Da bin ich mir wirklich zu 95 Prozent sicher. Logg ruhig ${letter} („${answerText}“) ein!`;
    return [greeting, body];
  }

  if (confidence === 'ziemlich_sicher') {
    const body = isSpecialty
      ? `Wenn ich meine Unterlagen im Kopf durchgehe, spricht alles für ${letter} – „${answerText}“. Ich bin mir ziemlich sicher.`
      : `Ich kenne den Zusammenhang ganz gut und würde ziemlich sicher auf ${letter} („${answerText}“) setzen.`;
    return [greeting, body];
  }

  if (confidence === 'tendenz') {
    const body = `Knifflig! Ganz beschwören kann ich es nicht, aber meine klare Tendenz geht zu ${letter} – „${answerText}“.`;
    return [greeting, body, 'Wenn es um viel Geld geht, hör aber auch auf dein Bauchgefühl.'];
  }

  return [
    greeting,
    `Puh, das ist wirklich eine harte Nuss außerhalb meiner Komfortzone.`,
    `Wenn ich raten müsste, würde ich am ehesten ${letter} („${answerText}“) tippen – aber leider ohne Garantie!`,
  ];
}

export function computeZusatzJoker(
  question: QuizQuestion,
  eliminatedIndices: readonly AnswerIndex[] = [],
  rng: Rng = Math.random,
): ZusatzResult {
  const guest = STUDIO_GUESTS[Math.floor(rng() * STUDIO_GUESTS.length)];
  const activeWrong = ([0, 1, 2, 3] as AnswerIndex[]).filter(
    (idx) => idx !== question.correctIndex && !eliminatedIndices.includes(idx),
  );

  // Studio volunteer stands up ONLY if they think they know it -> slightly sharper than raw average crowd!
  let accuracy = 0.94;
  if (question.tier >= 6 && question.tier <= 10) accuracy = 0.86;
  else if (question.tier >= 11 && question.tier <= 13) accuracy = 0.76;
  else if (question.tier >= 14) accuracy = 0.66;

  if (activeWrong.length === 1) accuracy = Math.min(0.97, accuracy + 0.1);

  const right = rng() < accuracy;
  const suggestedIndex: AnswerIndex =
    right || activeWrong.length === 0
      ? question.correctIndex
      : activeWrong[Math.floor(rng() * activeWrong.length)];

  const letter = ANSWER_LETTERS[suggestedIndex];
  const answerText = question.answers[suggestedIndex];

  const confidence: Exclude<ConfidenceLevel, 'unsicher'> =
    right && question.tier <= 8
      ? 'sehr_sicher'
      : right && question.tier <= 13
        ? 'ziemlich_sicher'
        : 'tendenz';

  const statement =
    confidence === 'sehr_sicher'
      ? `Ich bin sofort aufgestanden, weil ich das zufällig genau weiß: Es ist ${letter} – „${answerText}“. Da lege ich mich fest!`
      : confidence === 'ziemlich_sicher'
        ? `Ich habe vor Kurzem darüber gelesen und bin mir ziemlich sicher, dass ${letter} („${answerText}“) die gesuchte Antwort ist.`
        : `Ganz hundertprozentig sicher bin ich nicht, aber ich schließe die anderen eher aus und tippe auf ${letter} – „${answerText}“.`;

  return {
    guestName: guest.name,
    guestCity: guest.city,
    suggestedIndex,
    confidence,
    statement,
  };
}
