import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Home,
  Lightbulb,
  Loader2,
  LogOut,
  PhoneCall,
  RotateCcw,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  ANSWER_LETTERS,
  formatPoints,
  getLadderStep,
  sortMultiplayerStandings,
  type AnswerIndex,
  type JokerId,
  type LightingEra,
  type MultiplayerRoomView,
  type PhoneExpertId,
  type PrivateJokerState,
} from '@millionenfrage/shared';
import type { MpConnectionState } from '../App';
import { soundEngine } from '../audio/soundEngine';
import { prizeZoomVariants, SPRING_ZOOM } from '../motion/motion';
import { AnswerLozenge, type AnswerVisualState } from './AnswerLozenge';
import { PlayerAvatar } from './Emblem';
import { JokerDock } from './JokerDock';
import { JokerModal, type ActiveJokerOverlay } from './JokerModal';
import { QuestionBanner } from './QuestionBanner';

interface MultiplayerGameViewProps {
  room: MultiplayerRoomView;
  myPlayerId: string;
  privateJoker: PrivateJokerState | null;
  connectionState: MpConnectionState;
  mpError: string | null;
  onEraChange: (era: LightingEra, isLockedSuspense: boolean) => void;
  onLockAnswer: (answerIndex: AnswerIndex) => Promise<{ ok: boolean; error?: string }>;
  onUseJoker: (jokerId: JokerId, expertId?: PhoneExpertId) => Promise<PrivateJokerState | null>;
  onNextQuestion: () => void;
  onPlayAgain: () => void;
  onLeave: () => void;
  onPodiumReached: (won: boolean, correctCount: number) => void;
}

export const MultiplayerGameView: React.FC<MultiplayerGameViewProps> = ({
  room,
  myPlayerId,
  privateJoker,
  connectionState,
  mpError,
  onEraChange,
  onLockAnswer,
  onUseJoker,
  onNextQuestion,
  onPlayAgain,
  onLeave,
  onPodiumReached,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<AnswerIndex | null>(null);
  const [lockingIn, setLockingIn] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [jokerOverlay, setJokerOverlay] = useState<ActiveJokerOverlay>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const clockOffsetRef = useRef(0);
  const lastBeepSecRef = useRef<number | null>(null);
  const podiumRecordedRef = useRef(false);

  const me = room.players.find((p) => p.playerId === myPlayerId);
  const hostPlayer = room.players.find((p) => p.isHost);
  const isHost = Boolean(me?.isHost);
  const standings = useMemo(() => sortMultiplayerStandings(room.players), [room.players]);

  const activePrivate =
    privateJoker && privateJoker.questionIndex === room.questionIndex ? privateJoker : null;
  const effectiveQuestion = activePrivate?.swappedQuestion ?? room.currentQuestion;
  const tier = effectiveQuestion?.tier ?? ((room.questionIndex + 1) as 1);
  const step = getLadderStep(tier);

  // Compensate for smartphone device clock skew using server timestamp
  useEffect(() => {
    if (typeof room.serverNow === 'number' && Number.isFinite(room.serverNow)) {
      clockOffsetRef.current = room.serverNow - Date.now();
    }
  }, [room.serverNow, room.questionIndex, room.phase]);

  useEffect(() => {
    setSelectedIndex(null);
    setLockingIn(false);
    setJokerOverlay(null);
    lastBeepSecRef.current = null;
  }, [room.questionIndex, room.phase]);

  // Restore visibly highlighted locked answer after a mid-question reconnect
  useEffect(() => {
    if (
      room.phase === 'question' &&
      me?.hasLockedCurrent &&
      selectedIndex === null &&
      activePrivate &&
      activePrivate.lockedAnswer !== null &&
      activePrivate.lockedAnswer !== undefined
    ) {
      setSelectedIndex(activePrivate.lockedAnswer);
    }
  }, [room.phase, me?.hasLockedCurrent, selectedIndex, activePrivate]);

  useEffect(() => {
    if (!confirmLeave) return;
    const t = setTimeout(() => setConfirmLeave(false), 4000);
    return () => clearTimeout(t);
  }, [confirmLeave]);

  useEffect(() => {
    if (room.phase !== 'question' || !room.questionEndsAt) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(id);
  }, [room.phase, room.questionEndsAt]);

  const syncedNowMs = nowMs + clockOffsetRef.current;
  const remainingMs =
    room.phase === 'question' && room.questionEndsAt
      ? Math.max(0, room.questionEndsAt - syncedNowMs)
      : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalTimerMs = room.settings.timerSeconds * 1000;
  const timerPct = Math.min(100, (remainingMs / totalTimerMs) * 100);

  useEffect(() => {
    const era: LightingEra = room.phase === 'podium' ? 'million' : step.era;
    onEraChange(era, room.phase === 'question' && Boolean(me?.hasLockedCurrent));
    if (room.phase === 'question') {
      soundEngine.startStudioBed(era);
    } else {
      soundEngine.stopStudioBed();
    }
  }, [room.phase, step.era, me?.hasLockedCurrent, onEraChange]);

  useEffect(() => {
    return () => soundEngine.stopStudioBed();
  }, []);

  useEffect(() => {
    if (room.phase !== 'question' || me?.hasLockedCurrent) return;
    if (remainingSec > 0 && remainingSec <= 5 && lastBeepSecRef.current !== remainingSec) {
      lastBeepSecRef.current = remainingSec;
      soundEngine.playTimerTick(remainingSec <= 2);
    }
  }, [room.phase, remainingSec, me?.hasLockedCurrent]);

  useEffect(() => {
    if (room.phase === 'reveal' && room.reveal) {
      const myRes = room.reveal.playerResults.find((r) => r.playerId === myPlayerId);
      if (myRes?.correct) {
        soundEngine.playCorrect(step.tier);
      } else {
        soundEngine.playWrong();
      }
    } else if (room.phase === 'podium') {
      soundEngine.playMillionaireFanfare();
      if (!podiumRecordedRef.current && me) {
        podiumRecordedRef.current = true;
        const won = standings[0]?.playerId === myPlayerId;
        onPodiumReached(won, me.correctCount);
      }
    } else if (room.phase === 'question') {
      podiumRecordedRef.current = false;
    }
  }, [room.phase, room.reveal, myPlayerId, step.tier, me, standings, onPodiumReached]);

  const submitLock = async (idx: AnswerIndex) => {
    if (room.phase !== 'question' || me?.hasLockedCurrent || lockingIn) return;
    setLockingIn(true);
    soundEngine.playLockIn();
    const res = await onLockAnswer(idx);
    setLockingIn(false);
    if (!res.ok) {
      // Keep selection active so the player can immediately tap again after reconnect
      setSelectedIndex(idx);
    }
  };

  const handleTapAnswer = (idx: AnswerIndex) => {
    if (room.phase !== 'question' || me?.hasLockedCurrent || lockingIn) return;
    if (activePrivate?.eliminatedIndices.includes(idx)) return;

    if (selectedIndex === idx) {
      void submitLock(idx);
      return;
    }
    soundEngine.playSelect();
    setSelectedIndex(idx);
  };

  const handleConfirmLock = () => {
    if (selectedIndex === null) return;
    void submitLock(selectedIndex);
  };

  const handleJokerClick = async (jokerId: JokerId) => {
    if (room.phase !== 'question' || me?.hasLockedCurrent || lockingIn) return;
    if (jokerId === 'phone') {
      setJokerOverlay({ kind: 'phone_pick' });
      return;
    }
    if (jokerId === 'fiftyFifty') soundEngine.playFiftyFifty();
    if (jokerId === 'audience') soundEngine.playAudiencePoll();
    if (jokerId === 'fourth') soundEngine.playZusatz();

    const updated = await onUseJoker(jokerId);
    if (!updated) return;
    if (jokerId === 'audience' && updated.audienceResult) {
      setJokerOverlay({ kind: 'audience', data: updated.audienceResult });
    } else if (jokerId === 'fourth' && updated.zusatzResult) {
      setJokerOverlay({ kind: 'zusatz', data: updated.zusatzResult });
    } else if (jokerId === 'fourth' && updated.swappedQuestion) {
      setSelectedIndex(null);
    }
  };

  const handlePickExpert = async (expertId: PhoneExpertId) => {
    soundEngine.playPhoneRing();
    const updated = await onUseJoker('phone', expertId);
    if (updated?.phoneResult) {
      setJokerOverlay({ kind: 'phone_call', data: updated.phoneResult });
    }
  };

  // ===================== PODIUM VIEW =====================
  if (room.phase === 'podium') {
    const topThree = standings.slice(0, 3);
    const orderedPodium =
      topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;

    return (
      <main className="home-container" style={{ maxWidth: 960 }}>
        <motion.div
          className="editorial-card editorial-card-coral lobby-card"
          variants={prizeZoomVariants}
          initial="initial"
          animate="animate"
        >
          <div style={{ textAlign: 'center' }}>
            <Trophy size={52} color="#FF6B57" style={{ marginBottom: 10 }} />
            <div className="stat-kicker" style={{ color: 'var(--coral-300)' }}>
              Endstand · 15 Fragen
            </div>
            <h2
              style={{
                margin: '6px 0 0',
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(1.8rem, 4vw, 2.7rem)',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: 'var(--cream-50)',
              }}
            >
              {standings[0]?.name} gewinnt!
            </h2>
          </div>

          <div className="podium-grid">
            {orderedPodium.map((player) => {
              const rank = standings.findIndex((s) => s.playerId === player.playerId) + 1;
              return (
                <div key={player.playerId} className={`podium-card rank-${rank}`}>
                  <span
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: rank === 1 ? '1.3rem' : '1rem',
                      color: rank === 1 ? 'var(--coral-300)' : 'var(--cream-muted)',
                    }}
                  >
                    #{rank}
                  </span>
                  <PlayerAvatar avatar={player.avatar} size="lg" />
                  <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.18rem', color: 'var(--cream-50)' }}>
                    {player.name}
                  </div>
                  <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.42rem', color: 'var(--coral-300)' }}>
                    {formatPoints(player.score)}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--cream-200)' }}>
                    {player.correctCount}/15 richtig
                  </div>
                </div>
              );
            })}
          </div>

          {room.awards.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 12 }}>
              {room.awards.map((award) => (
                <div
                  key={award.id}
                  style={{
                    padding: '16px 18px',
                    borderRadius: '18px',
                    background: 'rgba(7, 17, 34, 0.65)',
                    border: '1px solid var(--cream-line)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <Award size={26} color="#FF6B57" style={{ flexShrink: 0 }} />
                  <div>
                    <div className="stat-kicker" style={{ color: 'var(--coral-300)' }}>
                      {award.title}
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.08rem', color: 'var(--cream-50)' }}>
                      {award.playerName}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--cream-200)' }}>{award.subtitle}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="lobby-footer">
            <button type="button" className="btn-ghost" onClick={onLeave}>
              <Home size={18} />
              Start
            </button>
            {isHost ? (
              <button type="button" className="btn-coral" onClick={onPlayAgain}>
                <RotateCcw size={18} />
                Revanche
              </button>
            ) : (
              <span style={{ color: 'var(--cream-200)', fontWeight: 700, alignSelf: 'center' }}>
                {hostPlayer?.name ?? 'Host'} startet gleich …
              </span>
            )}
          </div>
        </motion.div>
      </main>
    );
  }

  // ===================== LIVE QUESTION & REVEAL =====================
  const myReveal = room.reveal?.playerResults.find((r) => r.playerId === myPlayerId);
  const effectiveCorrectIndex =
    myReveal?.swappedCorrectIndex !== undefined
      ? myReveal.swappedCorrectIndex
      : room.reveal?.correctIndex;
  const effectiveFact = myReveal?.swappedFact ?? room.reveal?.fact;
  const effectiveLockedIdx =
    selectedIndex ??
    (me?.hasLockedCurrent && activePrivate?.lockedAnswer !== null && activePrivate?.lockedAnswer !== undefined
      ? activePrivate.lockedAnswer
      : null);

  const getAnswerState = (idx: AnswerIndex): AnswerVisualState => {
    if (room.phase === 'question') {
      if (me?.hasLockedCurrent || lockingIn) {
        return effectiveLockedIdx === idx ? 'locked' : 'idle';
      }
      return selectedIndex === idx ? 'selected' : 'idle';
    }
    if (room.phase === 'reveal' && effectiveCorrectIndex !== undefined) {
      if (idx === effectiveCorrectIndex) return 'correct';
      if (myReveal && myReveal.answerIndex === idx && !myReveal.correct) return 'wrong';
    }
    return 'idle';
  };

  const getPickedByNames = (idx: AnswerIndex): string[] | undefined => {
    if (room.phase !== 'reveal' || !room.reveal || activePrivate?.swappedQuestion) return undefined;
    const names = room.reveal.playerResults
      .filter((r) => r.swappedCorrectIndex === undefined && r.answerIndex === idx)
      .map((r) => room.players.find((p) => p.playerId === r.playerId)?.name ?? '');
    return names.filter(Boolean);
  };

  const hasSelectionFocus = room.phase === 'question' && (selectedIndex !== null || effectiveLockedIdx !== null);

  return (
    <div className="quiz-layout">
      <div className="quiz-main-stage">
        {connectionState !== 'connected' && (
          <div className="mp-conn-banner" role="status">
            {connectionState === 'offline' ? (
              <WifiOff size={16} color="#FF6B57" />
            ) : (
              <Loader2 size={16} color="#FF6B57" className="spin" />
            )}
            <span>
              {connectionState === 'offline'
                ? 'Offline – warte auf Verbindung…'
                : 'Verbindung wird wiederhergestellt…'}
            </span>
          </div>
        )}

        {mpError && <div className="mp-inline-error">{mpError}</div>}

        {/* Clean HUD + Timer */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="stage-hud">
            <div className="hud-prize stage-hud-prize">
              <span className="hud-prize-step tabular">
                Raum {room.roomCode} · {step.tier}/15
              </span>
              <span className="hud-prize-amount tabular">{formatPoints(step.mpBasePoints)}</span>
            </div>

            {me && (
              <div className="stage-hud-jokers">
                <JokerDock
                  available={me.jokersLeft}
                  showFourth
                  fourthJokerMode={room.settings.fourthJokerMode}
                  disabled={room.phase !== 'question' || me.hasLockedCurrent || lockingIn}
                  onTrigger={(id) => void handleJokerClick(id)}
                />
              </div>
            )}

            <div className="stage-hud-actions">
              <div
                className="tabular"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  height: 40,
                  padding: '0 13px',
                  borderRadius: '999px',
                  border:
                    remainingSec <= 5 && room.phase === 'question'
                      ? '1.5px solid var(--wrong-400)'
                      : '1.5px solid var(--cream-line-strong)',
                  background:
                    remainingSec <= 5 && room.phase === 'question'
                      ? 'var(--wrong-soft)'
                      : 'rgba(16, 33, 62, 0.85)',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: '1rem',
                  color: 'var(--cream-50)',
                }}
              >
                <Clock size={15} color="#FF6B57" />
                {room.phase === 'question' ? `${remainingSec}s` : 'Fertig'}
              </div>

              <button
                type="button"
                className={`icon-btn ${confirmLeave ? 'icon-btn-coral' : ''}`}
                style={{ height: 40, minWidth: 40, padding: confirmLeave ? '0 12px' : 0 }}
                onClick={() => {
                  if (confirmLeave) {
                    onLeave();
                  } else {
                    setConfirmLeave(true);
                  }
                }}
                aria-label={confirmLeave ? 'Spiel wirklich verlassen' : 'Duell verlassen'}
                title={confirmLeave ? 'Erneut tippen zum Verlassen' : 'Duell verlassen'}
              >
                <LogOut size={16} />
                {confirmLeave && <span style={{ fontSize: '0.78rem' }}>Beenden?</span>}
              </button>
            </div>
          </div>

          {room.phase === 'question' && (
            <div className="mp-timer-track">
              <div
                className={`mp-timer-fill ${remainingSec <= 6 ? 'is-urgent' : ''}`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Private Joker Reminder Chips */}
        {room.phase === 'question' &&
          activePrivate &&
          (activePrivate.audienceResult ||
            activePrivate.phoneResult ||
            activePrivate.zusatzResult ||
            activePrivate.swappedQuestion) && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              {activePrivate.audienceResult && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.88rem' }}
                  onClick={() =>
                    setJokerOverlay({ kind: 'audience', data: activePrivate.audienceResult! })
                  }
                >
                  <Users size={15} color="#FF6B57" />
                  Publikum: {ANSWER_LETTERS[activePrivate.audienceResult.topChoice]}
                </button>
              )}
              {activePrivate.phoneResult && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.88rem' }}
                  onClick={() =>
                    setJokerOverlay({ kind: 'phone_call', data: activePrivate.phoneResult! })
                  }
                >
                  <PhoneCall size={15} color="#FF6B57" />
                  {activePrivate.phoneResult.expertName}:{' '}
                  {ANSWER_LETTERS[activePrivate.phoneResult.suggestedIndex]}
                </button>
              )}
              {activePrivate.zusatzResult && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.88rem' }}
                  onClick={() =>
                    setJokerOverlay({ kind: 'zusatz', data: activePrivate.zusatzResult! })
                  }
                >
                  <UserCheck size={15} color="#FF6B57" />
                  {activePrivate.zusatzResult.guestName}:{' '}
                  {ANSWER_LETTERS[activePrivate.zusatzResult.suggestedIndex]}
                </button>
              )}
              {activePrivate.swappedQuestion && (
                <span className="icon-btn" style={{ height: 40, fontSize: '0.86rem', cursor: 'default' }}>
                  <Sparkles size={15} color="#FF6B57" />
                  Getauscht
                </span>
              )}
            </div>
          )}

        {/* Question + Big Answer Buttons */}
        {effectiveQuestion && (
          <>
            <QuestionBanner
              questionKey={effectiveQuestion.id}
              questionNumber={room.questionIndex + 1}
              totalQuestions={room.totalQuestions}
              category={effectiveQuestion.category}
              prompt={effectiveQuestion.prompt}
              badgeText={activePrivate?.swappedQuestion ? 'Getauscht' : room.aiPackActive ? 'KI' : undefined}
            />

            <div className="answers-grid">
              {([0, 1, 2, 3] as AnswerIndex[]).map((idx) => {
                const st = getAnswerState(idx);
                return (
                  <AnswerLozenge
                    key={`${effectiveQuestion.id}_${idx}`}
                    index={idx}
                    text={effectiveQuestion.answers[idx]}
                    state={st}
                    eliminated={activePrivate?.eliminatedIndices.includes(idx)}
                    dimmed={hasSelectionFocus && st === 'idle'}
                    disabled={room.phase !== 'question' || Boolean(me?.hasLockedCurrent) || lockingIn}
                    audiencePercent={activePrivate?.audienceResult?.percentages[idx]}
                    pickedByNames={getPickedByNames(idx)}
                    onClick={() => handleTapAnswer(idx)}
                  />
                );
              })}
            </div>
          </>
        )}

        {/* Zero-Scroll Sticky Bottom Dock */}
        <div className="action-dock-sticky">
          {room.phase === 'question' && !me?.hasLockedCurrent && selectedIndex !== null && (
            <motion.div
              className="lock-confirm-bar"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={SPRING_ZOOM}
            >
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(0.98rem, 2.8vw, 1.2rem)',
                  fontWeight: 800,
                  color: 'var(--cream-50)',
                  whiteSpace: 'nowrap',
                }}
              >
                Antwort {ANSWER_LETTERS[selectedIndex]}
              </span>
              <div className="lock-confirm-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={lockingIn}
                  onClick={() => setSelectedIndex(null)}
                >
                  Ändern
                </button>
                <button
                  type="button"
                  className="btn-coral"
                  style={{ minHeight: 50 }}
                  disabled={lockingIn}
                  onClick={handleConfirmLock}
                >
                  {lockingIn ? <Loader2 size={18} className="spin" /> : null}
                  {lockingIn ? 'Sendet…' : 'Einloggen'}
                </button>
              </div>
            </motion.div>
          )}

          {room.phase === 'question' && me?.hasLockedCurrent && (
            <div
              style={{
                padding: '14px 26px',
                borderRadius: '999px',
                border: '1.5px solid var(--coral-border)',
                background: 'var(--coral-soft)',
                color: 'var(--cream-50)',
                fontFamily: 'var(--font-display)',
                fontWeight: 800,
                fontSize: '1.05rem',
              }}
            >
              Eingeloggt · Warte auf andere …
            </div>
          )}

          {room.phase === 'reveal' && room.reveal && (
            <motion.div
              className={`fact-card ${myReveal?.correct ? 'is-correct' : 'is-wrong'}`}
              variants={prizeZoomVariants}
              initial="initial"
              animate="animate"
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <CheckCircle2 size={28} color={myReveal?.correct ? '#2EC486' : '#E5485B'} />
                  <div
                    className="tabular"
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontWeight: 800,
                      fontSize: '1.35rem',
                      color: 'var(--cream-50)',
                    }}
                  >
                    {myReveal?.correct ? `Richtig · +${myReveal.pointsEarned} Pkt.` : 'Daneben · Weiter!'}
                  </div>
                </div>

                {isHost ? (
                  <button type="button" className="btn-coral" onClick={onNextQuestion}>
                    {room.questionIndex + 1 >= room.totalQuestions ? 'Zum Podium' : 'Weiter'}
                    <ArrowRight size={20} />
                  </button>
                ) : (
                  <span style={{ fontSize: '0.92rem', color: 'var(--cream-200)', fontWeight: 700 }}>
                    {hostPlayer && !hostPlayer.connected
                      ? `${hostPlayer.name} verbindet neu …`
                      : `${hostPlayer?.name ?? 'Host'} schaltet weiter …`}
                  </span>
                )}
              </div>

              {effectiveFact && (
                <div className="fact-strip">
                  <Lightbulb size={18} color="#FF6B57" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{effectiveFact}</span>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* Live Scoreboard Rail */}
      <aside className="ladder-rail" aria-label="Rangliste">
        <div className="ladder-header">
          <span className="ladder-title">Live</span>
          <span className="ladder-badge">15 Runden</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {standings.map((p, idx) => (
            <div
              key={p.playerId}
              style={{
                padding: '12px',
                borderRadius: '14px',
                background:
                  p.playerId === myPlayerId
                    ? 'var(--coral-soft)'
                    : 'rgba(16, 33, 62, 0.52)',
                border:
                  p.playerId === myPlayerId
                    ? '1.5px solid var(--coral-border)'
                    : '1px solid var(--cream-line)',
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span className="tabular" style={{ fontSize: '0.82rem', fontWeight: 800, color: idx === 0 ? 'var(--coral-300)' : 'var(--cream-muted)' }}>
                    #{idx + 1}
                  </span>
                  <PlayerAvatar avatar={p.avatar} />
                  <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--cream-50)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.name}
                  </span>
                  {p.isHost && <Crown size={12} color="#FF6B57" />}
                </div>
                <span className="tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--cream-50)', fontSize: '0.98rem' }}>
                  {p.score.toLocaleString('de-DE')}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--cream-muted)' }}>
                <span>
                  {room.phase === 'question'
                    ? p.hasLockedCurrent
                      ? '✓ Bereit'
                      : p.connected
                        ? 'Denkt…'
                        : 'Verbindet…'
                    : p.lastAnswerCorrect
                      ? `+${p.lastRoundDelta}`
                      : '0'}
                </span>
                {p.streak >= 2 && (
                  <span style={{ color: 'var(--coral-300)', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <Flame size={12} />
                    ×{p.streak}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </aside>

      <JokerModal
        overlay={jokerOverlay}
        onPickExpert={(id) => void handlePickExpert(id)}
        onClose={() => setJokerOverlay(null)}
      />
    </div>
  );
};
