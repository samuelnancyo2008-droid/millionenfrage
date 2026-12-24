import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Loader2,
  Play,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  CURATED_QUESTIONS,
  formatEuro,
  type SoloVariant,
} from '@millionenfrage/shared';
import { SPRING_ZOOM } from '../motion/motion';
import type { PlayerProfileData } from '../storage/profileStore';
import { BroadcastEmblem } from './Emblem';

interface HomeScreenProps {
  profile: PlayerProfileData;
  aiEnabled: boolean;
  aiLoading: boolean;
  aiError: string | null;
  mpError: string | null;
  mpBusy: boolean;
  initialRoomCode: string;
  onStartSolo: (variant: SoloVariant) => void;
  onStartAiSolo: (variant: SoloVariant, topic: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onOpenStats: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  aiEnabled,
  aiLoading,
  aiError,
  mpError,
  mpBusy,
  initialRoomCode,
  onStartSolo,
  onStartAiSolo,
  onCreateRoom,
  onJoinRoom,
  onOpenStats,
}) => {
  const [variant, setVariant] = useState<SoloVariant>('classic');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiTopic, setAiTopic] = useState('');

  const bestOverall = Math.max(profile.stats.bestClassic, profile.stats.bestRisk);
  const accuracy =
    profile.stats.totalAnswered > 0
      ? Math.round((profile.stats.totalCorrect / profile.stats.totalAnswered) * 100)
      : 0;

  return (
    <main className="home-container">
      {/* Minimalist Hero */}
      <motion.section
        className="home-hero"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={SPRING_ZOOM}
      >
        <BroadcastEmblem size={72} />
        <h1 className="home-title">MILLIONENFRAGE</h1>
        <div className="home-kicker tabular">
          <span>15 Stufen</span>
          <span className="home-kicker-dot" aria-hidden="true" />
          <span>1.000.000 €</span>
          <span className="home-kicker-dot" aria-hidden="true" />
          <span>{CURATED_QUESTIONS.length} Fragen</span>
        </div>
      </motion.section>

      {/* Two Big Clean Cards: Solo & Freunde */}
      <section className="home-actions-grid">
        <motion.div
          className="editorial-card editorial-card-coral mode-card"
          initial={{ opacity: 0, scale: 0.92, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ ...SPRING_ZOOM, delay: 0.06 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 className="mode-card-title">Solo</h2>

            <div className="segmented-control" role="tablist" aria-label="Modus">
              <button
                type="button"
                role="tab"
                aria-selected={variant === 'classic'}
                className={`segmented-btn ${variant === 'classic' ? 'is-active' : ''}`}
                onClick={() => setVariant('classic')}
              >
                <span>Klassisch</span>
                <span className="segmented-sub">3 Joker · 2 Sicher</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={variant === 'risk'}
                className={`segmented-btn ${variant === 'risk' ? 'is-active' : ''}`}
                onClick={() => setVariant('risk')}
              >
                <span>Risiko</span>
                <span className="segmented-sub">4 Joker · 1 Sicher</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <button
              type="button"
              className="btn-coral"
              style={{ width: '100%' }}
              disabled={aiLoading}
              onClick={() => onStartSolo(variant)}
            >
              <Play size={22} fill="currentColor" />
              Spielen
            </button>

            <button
              type="button"
              className="btn-ghost"
              style={{ width: '100%', minHeight: 46, fontSize: '0.92rem' }}
              onClick={() => setShowAiPanel((v) => !v)}
            >
              <Sparkles size={16} color="#FF6B57" />
              KI-Thema
            </button>

            <AnimatePresence>
              {showAiPanel && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, height: 0 }}
                  animate={{ opacity: 1, scale: 1, height: 'auto' }}
                  exit={{ opacity: 0, scale: 0.95, height: 0 }}
                  style={{ overflow: 'hidden' }}
                >
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      paddingTop: 6,
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        className="studio-input"
                        style={{ minHeight: 50, minWidth: 0, flex: 1 }}
                        placeholder={aiEnabled ? 'Wunschthema…' : 'GEMINI_API_KEY fehlt'}
                        maxLength={80}
                        value={aiTopic}
                        disabled={!aiEnabled || aiLoading}
                        onChange={(e) => setAiTopic(e.target.value)}
                      />
                      <button
                        type="button"
                        className="btn-cream"
                        style={{ minHeight: 50, padding: '0 20px', fontSize: '0.96rem' }}
                        disabled={!aiEnabled || aiLoading}
                        onClick={() => onStartAiSolo(variant, aiTopic)}
                      >
                        {aiLoading ? <Loader2 size={18} className="spin" /> : 'Start'}
                      </button>
                    </div>
                    {aiError && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--wrong-300)' }}>{aiError}</div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        <motion.div
          className="editorial-card mode-card"
          initial={{ opacity: 0, scale: 0.92, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ ...SPRING_ZOOM, delay: 0.12 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 className="mode-card-title">Freunde</h2>

            <button
              type="button"
              className="btn-cream"
              style={{ width: '100%' }}
              disabled={mpBusy}
              onClick={onCreateRoom}
            >
              {mpBusy ? <Loader2 size={20} className="spin" /> : <Users size={21} />}
              Lobby erstellen
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10 }}>
              <input
                id="join-room-code"
                type="text"
                className="studio-input tabular"
                style={{
                  textTransform: 'uppercase',
                  letterSpacing: '0.16em',
                  fontWeight: 800,
                  minWidth: 0,
                  flex: 1,
                }}
                placeholder="RAUM-CODE"
                aria-label="Raum-Code"
                maxLength={6}
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && roomCode.length >= 4 && !mpBusy) {
                    onJoinRoom(roomCode);
                  }
                }}
              />
              <button
                type="button"
                className="btn-coral"
                style={{ minHeight: 56, padding: '0 22px' }}
                disabled={roomCode.length < 4 || mpBusy}
                onClick={() => onJoinRoom(roomCode)}
                aria-label="Beitreten"
              >
                <ArrowRight size={22} />
              </button>
            </div>
            {mpError && <div style={{ fontSize: '0.86rem', color: 'var(--wrong-300)' }}>{mpError}</div>}
          </div>
        </motion.div>
      </section>

      {/* Clean 3-Stat Summary Bar */}
      <motion.button
        type="button"
        className="editorial-card home-stats-strip"
        onClick={onOpenStats}
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ ...SPRING_ZOOM, delay: 0.18 }}
      >
        <div>
          <div className="stat-kicker">Rekord</div>
          <div className="stat-value tabular" style={{ color: 'var(--coral-300)' }}>
            {formatEuro(bestOverall)}
          </div>
        </div>
        <div>
          <div className="stat-kicker">Millionen</div>
          <div className="stat-value tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Trophy size={20} color="#FF6B57" />
            {profile.stats.millionaireWins}
          </div>
        </div>
        <div>
          <div className="stat-kicker">Quote</div>
          <div className="stat-value tabular">
            {profile.stats.totalAnswered > 0 ? `${accuracy} %` : '—'}
          </div>
        </div>
        <ArrowRight className="home-stats-arrow" size={22} color="rgba(250,244,232,0.45)" />
      </motion.button>
    </main>
  );
};
