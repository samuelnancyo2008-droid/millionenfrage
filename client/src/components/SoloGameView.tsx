import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  DoorOpen,
  Home,
  Lightbulb,
  ListOrdered,
  PhoneCall,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  ANSWER_LETTERS,
  advanceToNextQuestion,
  clearSelectedAnswer,
  formatEuro,
  getCurrentQuestion,
  getCurrentWinnings,
  getGuaranteedAmount,
  getLadderStep,
  lockAnswer,
  resolveLockedAnswer,
  selectAnswer,
  useAudienceJoker,
  useFiftyFiftyJoker,
  useFourthJoker,
  usePhoneJoker,
  walkAway,
  type AnswerIndex,
  type JokerId,
  type LightingEra,
  type PhoneExpertId,
  type SoloGameState,
} from '@millionenfrage/shared';
import { soundEngine } from '../audio/soundEngine';
import { modalZoomVariants, prizeZoomVariants, SPRING_ZOOM } from '../motion/motion';
import { ACHIEVEMENT_CATALOG, type SoloRunSummaryInput } from '../storage/profileStore';
import { AnswerLozenge, type AnswerVisualState } from './AnswerLozenge';
import { JokerDock } from './JokerDock';
import { JokerModal, type ActiveJokerOverlay } from './JokerModal';
import { MoneyLadder } from './MoneyLadder';
import { QuestionBanner } from './QuestionBanner';

interface SoloGameViewProps {
  initialState: SoloGameState;
  fastMode: boolean;
  onEraChange: (era: LightingEra, isLockedSuspense: boolean) => void;
  onRunComplete: (summary: SoloRunSummaryInput) => string[];
  onPlayAgain: () => void;
  onExitHome: () => void;
}

export const SoloGameView: React.FC<SoloGameViewProps> = ({
  initialState,
  fastMode,
  onEraChange,
  onRunComplete,
  onPlayAgain,
  onExitHome,
}) => {
  const [game, setGame] = useState<SoloGameState>(initialState);
  const [jokerOverlay, setJokerOverlay] = useState<ActiveJokerOverlay>(null);
  const [mobileLadderOpen, setMobileLadderOpen] = useState(false);
  const [confirmWalkAway, setConfirmWalkAway] = useState(false);
  const [newlyUnlocked, setNewlyUnlocked] = useState<string[]>([]);
  const reportedEndRef = useRef(false);

  const currentQuestion = getCurrentQuestion(game);
  const ladderStep = getLadderStep(currentQuestion.tier);
  const currentSecured = getCurrentWinnings(game.completedTiers);
  const guaranteedIfWrong = getGuaranteedAmount(game.completedTiers, game.variant);
  const isFinished =
    game.phase === 'reveal_wrong' || game.phase === 'walked_away' || game.phase === 'millionaire';

  useEffect(() => {
    setGame(initialState);
    setJokerOverlay(null);
    setConfirmWalkAway(false);
    setNewlyUnlocked([]);
    reportedEndRef.current = false;
  }, [initialState]);

  useEffect(() => {
    const era: LightingEra = game.phase === 'millionaire' ? 'million' : ladderStep.era;
    onEraChange(era, game.phase === 'locked');

    if (game.phase === 'question' || game.phase === 'locked') {
      soundEngine.startStudioBed(era);
    } else {
      soundEngine.stopStudioBed();
    }
  }, [game.phase, ladderStep.era, onEraChange]);

  useEffect(() => {
    return () => soundEngine.stopStudioBed();
  }, []);

  useEffect(() => {
    if (game.phase !== 'locked') return;
    const waitMs = fastMode ? 260 : ladderStep.suspenseMs;
    const timer = setTimeout(() => {
      setGame((prev) => {
        const resolved = resolveLockedAnswer(prev);
        if (resolved.phase === 'millionaire') {
          soundEngine.playMillionaireFanfare();
        } else if (resolved.phase === 'reveal_correct') {
          soundEngine.playCorrect(ladderStep.tier);
        } else if (resolved.phase === 'reveal_wrong') {
          soundEngine.playWrong();
        }
        return resolved;
      });
    }, waitMs);

    return () => clearTimeout(timer);
  }, [game.phase, fastMode, ladderStep.suspenseMs, ladderStep.tier]);

  useEffect(() => {
    if (!isFinished || reportedEndRef.current) return;
    reportedEndRef.current = true;
    const unlocked = onRunComplete({
      variant: game.variant,
      finalWinnings: game.finalWinnings,
      completedTiers: game.completedTiers,
      records: game.records,
    });
    if (unlocked.length > 0) setNewlyUnlocked(unlocked);
  }, [isFinished, game, onRunComplete]);

  const handleSelectAnswer = useCallback(
    (index: AnswerIndex) => {
      if (game.phase !== 'question') return;
      if (game.eliminatedIndices.includes(index)) return;
      setConfirmWalkAway(false);

      if (game.selectedIndex === index) {
        soundEngine.playLockIn();
        setGame((prev) => lockAnswer(prev));
        return;
      }

      soundEngine.playSelect();
      setGame((prev) => selectAnswer(prev, index));
    },
    [game.phase, game.eliminatedIndices, game.selectedIndex],
  );

  const handleConfirmLock = useCallback(() => {
    if (game.phase !== 'question' || game.selectedIndex === null) return;
    setConfirmWalkAway(false);
    soundEngine.playLockIn();
    setGame((prev) => lockAnswer(prev));
  }, [game.phase, game.selectedIndex]);

  const handleNextQuestion = useCallback(() => {
    setGame((prev) => advanceToNextQuestion(prev));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (jokerOverlay || mobileLadderOpen || confirmWalkAway) return;
      const key = e.key.toLowerCase();
      if (game.phase === 'question') {
        const keyMap: Record<string, AnswerIndex> = {
          a: 0,
          '1': 0,
          b: 1,
          '2': 1,
          c: 2,
          '3': 2,
          d: 3,
          '4': 3,
        };
        if (key in keyMap) {
          e.preventDefault();
          handleSelectAnswer(keyMap[key]);
        } else if (key === 'enter' && game.selectedIndex !== null) {
          e.preventDefault();
          handleConfirmLock();
        } else if (key === 'escape' && game.selectedIndex !== null) {
          setGame((prev) => clearSelectedAnswer(prev));
        }
      } else if (game.phase === 'reveal_correct' && key === 'enter') {
        e.preventDefault();
        handleNextQuestion();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    game.phase,
    game.selectedIndex,
    jokerOverlay,
    mobileLadderOpen,
    confirmWalkAway,
    handleSelectAnswer,
    handleConfirmLock,
    handleNextQuestion,
  ]);

  const handleTriggerJoker = (jokerId: JokerId) => {
    if (game.phase !== 'question') return;
    setConfirmWalkAway(false);

    if (jokerId === 'fiftyFifty') {
      soundEngine.playFiftyFifty();
      setGame((prev) => useFiftyFiftyJoker(prev));
      return;
    }
    if (jokerId === 'audience') {
      soundEngine.playAudiencePoll();
      setGame((prev) => {
        const next = useAudienceJoker(prev);
        if (next.audienceResult) {
          setJokerOverlay({ kind: 'audience', data: next.audienceResult });
        }
        return next;
      });
      return;
    }
    if (jokerId === 'phone') {
      setJokerOverlay({ kind: 'phone_pick' });
      return;
    }
    if (jokerId === 'fourth') {
      soundEngine.playZusatz();
      setGame((prev) => {
        const next = useFourthJoker(prev);
        if (next.zusatzResult) {
          setJokerOverlay({ kind: 'zusatz', data: next.zusatzResult });
        }
        return next;
      });
    }
  };

  const handlePickPhoneExpert = (expertId: PhoneExpertId) => {
    soundEngine.playPhoneRing();
    setGame((prev) => {
      const next = usePhoneJoker(prev, expertId);
      if (next.phoneResult) {
        setJokerOverlay({ kind: 'phone_call', data: next.phoneResult });
      }
      return next;
    });
  };

  const handleWalkAwayConfirmed = () => {
    setConfirmWalkAway(false);
    soundEngine.playWalkAway();
    setGame((prev) => walkAway(prev));
  };

  const getAnswerState = (idx: AnswerIndex): AnswerVisualState => {
    if (game.phase === 'question') {
      return game.selectedIndex === idx ? 'selected' : 'idle';
    }
    if (game.phase === 'locked') {
      return game.selectedIndex === idx ? 'locked' : 'idle';
    }
    if (idx === currentQuestion.correctIndex) return 'correct';
    if (game.phase === 'reveal_wrong' && game.selectedIndex === idx) return 'wrong';
    return 'idle';
  };

  const hasSelectionFocus =
    (game.phase === 'question' || game.phase === 'locked') && game.selectedIndex !== null;

  return (
    <div className="quiz-layout">
      <div className="quiz-main-stage">
        {/* Clean Minimalist Stage Header */}
        <div className="stage-hud">
          <div className="hud-prize stage-hud-prize">
            <span className="hud-prize-step tabular">
              Stufe {ladderStep.tier} · Sicher {formatEuro(guaranteedIfWrong)}
            </span>
            <motion.span
              key={ladderStep.label}
              className="hud-prize-amount tabular"
              initial={{ opacity: 0, scale: 0.88 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={SPRING_ZOOM}
            >
              {ladderStep.label}
            </motion.span>
          </div>

          <div className="stage-hud-jokers">
            <JokerDock
              available={game.availableJokers}
              showFourth={game.variant === 'risk'}
              fourthJokerMode={game.fourthJokerMode}
              disabled={game.phase !== 'question'}
              onTrigger={handleTriggerJoker}
            />
          </div>

          <div className="stage-hud-actions">
            <button
              type="button"
              className="icon-btn mobile-ladder-trigger"
              onClick={() => setMobileLadderOpen(true)}
            >
              <ListOrdered size={16} />
              Stufen
            </button>

            {game.phase === 'question' && (
              <button
                type="button"
                className="icon-btn icon-btn-coral"
                onClick={() => setConfirmWalkAway(true)}
              >
                <DoorOpen size={16} />
                {currentSecured > 0 ? formatEuro(currentSecured) : 'Beenden'}
              </button>
            )}
          </div>
        </div>

        {/* Active Joker Quick Chips */}
        {(game.audienceResult || game.phoneResult || game.zusatzResult || game.swappedCurrent) &&
          game.phase === 'question' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
              {game.audienceResult && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.88rem' }}
                  onClick={() => setJokerOverlay({ kind: 'audience', data: game.audienceResult! })}
                >
                  <Users size={15} color="#FF6B57" />
                  Publikum: {ANSWER_LETTERS[game.audienceResult.topChoice]} (
                  {game.audienceResult.percentages[game.audienceResult.topChoice]} %)
                </button>
              )}
              {game.phoneResult && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.88rem' }}
                  onClick={() => setJokerOverlay({ kind: 'phone_call', data: game.phoneResult! })}
                >
                  <PhoneCall size={15} color="#FF6B57" />
                  {game.phoneResult.expertName}: {ANSWER_LETTERS[game.phoneResult.suggestedIndex]}
                </button>
              )}
              {game.zusatzResult && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.88rem' }}
                  onClick={() => setJokerOverlay({ kind: 'zusatz', data: game.zusatzResult! })}
                >
                  <UserCheck size={15} color="#FF6B57" />
                  {game.zusatzResult.guestName}: {ANSWER_LETTERS[game.zusatzResult.suggestedIndex]}
                </button>
              )}
              {game.swappedCurrent && (
                <span
                  className="icon-btn"
                  style={{ height: 40, fontSize: '0.86rem', cursor: 'default' }}
                >
                  <Sparkles size={15} color="#FF6B57" />
                  Getauscht
                </span>
              )}
            </div>
          )}

        {/* Zooming Question Stage */}
        <QuestionBanner
          questionKey={currentQuestion.id}
          questionNumber={game.currentIndex + 1}
          category={currentQuestion.category}
          prompt={currentQuestion.prompt}
          badgeText={game.topicLabel ? 'KI' : undefined}
        />

        {/* Big Minimalist Answer Buttons with Focus Zoom */}
        <div className="answers-grid">
          {([0, 1, 2, 3] as AnswerIndex[]).map((idx) => {
            const st = getAnswerState(idx);
            return (
              <AnswerLozenge
                key={`${currentQuestion.id}_${idx}`}
                index={idx}
                text={currentQuestion.answers[idx]}
                state={st}
                eliminated={game.eliminatedIndices.includes(idx)}
                dimmed={hasSelectionFocus && st === 'idle'}
                disabled={game.phase !== 'question'}
                audiencePercent={game.audienceResult?.percentages[idx]}
                onClick={() => handleSelectAnswer(idx)}
              />
            );
          })}
        </div>

        {/* Decisive Zero-Scroll Bottom Action Area */}
        <div className="action-dock-sticky">
          <AnimatePresence mode="wait">
            {game.phase === 'question' && game.selectedIndex !== null && (
              <motion.div
                key="lock-bar"
                className="lock-confirm-bar"
                initial={{ opacity: 0, scale: 0.94, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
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
                  Antwort {ANSWER_LETTERS[game.selectedIndex]}
                </span>
                <div className="lock-confirm-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setGame((prev) => clearSelectedAnswer(prev))}
                  >
                    Ändern
                  </button>
                  <button
                    type="button"
                    className="btn-coral"
                    style={{ minHeight: 50 }}
                    onClick={handleConfirmLock}
                  >
                    Einloggen
                  </button>
                </div>
              </motion.div>
            )}

            {game.phase === 'locked' && (
              <motion.div
                key="suspense"
                initial={{ opacity: 0, scale: 0.88 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 1.06 }}
                transition={SPRING_ZOOM}
                style={{
                  padding: '14px 28px',
                  borderRadius: '999px',
                  border: '1.5px solid var(--coral-border)',
                  background: 'var(--coral-soft)',
                  color: 'var(--cream-50)',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: '1.08rem',
                  letterSpacing: '0.06em',
                }}
              >
                Antwort {ANSWER_LETTERS[game.selectedIndex!]} eingeloggt …
              </motion.div>
            )}

            {game.phase === 'reveal_correct' && (
              <motion.div
                key="reveal-correct"
                className="fact-card is-correct"
                variants={prizeZoomVariants}
                initial="initial"
                animate="animate"
                exit={{ opacity: 0, scale: 0.95 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <CheckCircle2 size={28} color="#2EC486" />
                    <div>
                      <div
                        className="tabular"
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 800,
                          fontSize: '1.45rem',
                          color: 'var(--cream-50)',
                        }}
                      >
                        Richtig · {ladderStep.label}
                      </div>
                      {(ladderStep.tier === 5 || (ladderStep.tier === 10 && game.variant === 'classic')) && (
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--coral-300)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <ShieldCheck size={14} />
                          Gesichert
                        </div>
                      )}
                    </div>
                  </div>
                  <button type="button" className="btn-coral" onClick={handleNextQuestion}>
                    Weiter ({getLadderStep((ladderStep.tier + 1) as typeof ladderStep.tier).label})
                    <ArrowRight size={20} />
                  </button>
                </div>

                <div className="fact-strip">
                  <Lightbulb size={18} color="#FF6B57" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{currentQuestion.fact}</span>
                </div>
              </motion.div>
            )}

            {isFinished && (
              <motion.div
                key="end-card"
                className={`fact-card ${game.phase === 'reveal_wrong' ? 'is-wrong' : 'is-correct'}`}
                variants={prizeZoomVariants}
                initial="initial"
                animate="animate"
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                    {game.phase === 'millionaire' ? (
                      <Trophy size={44} color="#FF6B57" />
                    ) : game.phase === 'walked_away' ? (
                      <ShieldCheck size={40} color="#2EC486" />
                    ) : (
                      <XCircle size={40} color="#E5485B" />
                    )}
                    <div>
                      <div
                        style={{
                          fontSize: '0.8rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.14em',
                          color:
                            game.phase === 'reveal_wrong' ? 'var(--wrong-300)' : 'var(--coral-300)',
                        }}
                      >
                        {game.phase === 'millionaire'
                          ? 'Millionär!'
                          : game.phase === 'walked_away'
                            ? 'Gesichert'
                            : 'Vorbei'}
                      </div>
                      <div
                        className="tabular"
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 'clamp(2rem, 4.2vw, 2.8rem)',
                          fontWeight: 800,
                          letterSpacing: '-0.02em',
                          color: 'var(--cream-50)',
                        }}
                      >
                        {formatEuro(game.finalWinnings)}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <button type="button" className="btn-ghost" onClick={onExitHome}>
                      <Home size={18} />
                      Start
                    </button>
                    <button type="button" className="btn-coral" onClick={onPlayAgain}>
                      <RotateCcw size={18} />
                      Nochmal
                    </button>
                  </div>
                </div>

                <div className="fact-strip">
                  <Lightbulb size={18} color="#FF6B57" style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>
                    <strong style={{ color: 'var(--cream-50)' }}>
                      {ANSWER_LETTERS[currentQuestion.correctIndex]}: {currentQuestion.answers[currentQuestion.correctIndex]}
                    </strong>{' '}
                    — {currentQuestion.fact}
                  </span>
                </div>

                {newlyUnlocked.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <Award size={18} color="#FF6B57" />
                    {newlyUnlocked.map((id) => {
                      const def = ACHIEVEMENT_CATALOG.find((a) => a.id === id);
                      return (
                        <span
                          key={id}
                          style={{
                            fontSize: '0.84rem',
                            fontWeight: 700,
                            padding: '5px 12px',
                            borderRadius: '999px',
                            background: 'var(--coral-soft)',
                            border: '1px solid var(--coral-border)',
                            color: 'var(--cream-50)',
                          }}
                        >
                          {def?.title ?? id}
                        </span>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Minimalist 15-Step Ladder */}
      <MoneyLadder
        currentTier={currentQuestion.tier}
        completedTiers={game.completedTiers}
        variant={game.variant}
        mobileOpen={mobileLadderOpen}
        onCloseMobile={() => setMobileLadderOpen(false)}
      />

      {/* Zoom Joker Modals */}
      <JokerModal
        overlay={jokerOverlay}
        onPickExpert={handlePickPhoneExpert}
        onClose={() => setJokerOverlay(null)}
      />

      {/* Walk-Away Confirm Modal */}
      <AnimatePresence>
        {confirmWalkAway && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConfirmWalkAway(false)}
          >
            <motion.div
              className="modal-card"
              role="dialog"
              aria-modal="true"
              style={{ maxWidth: 440 }}
              variants={modalZoomVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="modal-title" style={{ marginBottom: 12 }}>
                {currentSecured > 0 ? `${formatEuro(currentSecured)} mitnehmen?` : 'Runde beenden?'}
              </h3>
              <p style={{ margin: '0 0 24px', color: 'var(--cream-200)', fontSize: '1rem', lineHeight: 1.5 }}>
                {currentSecured > 0
                  ? 'Du steigst sofort aus und sicherst diesen Gewinn.'
                  : 'Aktueller Stand: 0 €.'}
              </p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button type="button" className="btn-ghost" onClick={() => setConfirmWalkAway(false)}>
                  Weiter
                </button>
                <button type="button" className="btn-coral" style={{ minHeight: 52 }} onClick={handleWalkAwayConfirmed}>
                  {currentSecured > 0 ? 'Sichern' : 'Beenden'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
