import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Play,
  Sparkles,
  Trophy,
  Users,
  X,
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
  hasLocalGeminiKey: boolean;
  aiLoading: boolean;
  aiError: string | null;
  mpError: string | null;
  mpBusy: boolean;
  mpWakingUp: boolean;
  inviteRoomCode: string;
  onStartSolo: (variant: SoloVariant) => void;
  onStartAiSolo: (variant: SoloVariant, topic: string) => void;
  onValidateAndSaveKey: (key: string) => Promise<{ ok: boolean; error?: string }>;
  onOpenSettings: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string, customName?: string) => void;
  onDismissInvite: () => void;
  onOpenStats: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  aiEnabled,
  hasLocalGeminiKey,
  aiLoading,
  aiError,
  mpError,
  mpBusy,
  mpWakingUp,
  inviteRoomCode,
  onStartSolo,
  onStartAiSolo,
  onValidateAndSaveKey,
  onOpenSettings,
  onCreateRoom,
  onJoinRoom,
  onDismissInvite,
  onOpenStats,
}) => {
  const [variant, setVariant] = useState<SoloVariant>('classic');
  const [roomCode, setRoomCode] = useState(inviteRoomCode);
  const [inviteName, setInviteName] = useState(profile.name);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [keyDraft, setKeyDraft] = useState('');
  const [keyChecking, setKeyChecking] = useState(false);
  const [keyFeedback, setKeyFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (inviteRoomCode) {
      setRoomCode(inviteRoomCode);
    }
  }, [inviteRoomCode]);

  useEffect(() => {
    setInviteName(profile.name);
  }, [profile.name]);

  const aiReady = aiEnabled || hasLocalGeminiKey;

  const handleQuickKeySave = async () => {
    setKeyChecking(true);
    setKeyFeedback(null);
    const res = await onValidateAndSaveKey(keyDraft);
    setKeyChecking(false);
    if (res.ok) {
      setKeyDraft('');
      setKeyFeedback(null);
    } else {
      setKeyFeedback(res.error ?? 'Key ungültig.');
    }
  };

  const bestOverall = Math.max(profile.stats.bestClassic, profile.stats.bestRisk);
  const accuracy =
    profile.stats.totalAnswered > 0
      ? Math.round((profile.stats.totalCorrect / profile.stats.totalAnswered) * 100)
      : 0;

  return (
    <main className="home-container">
      {/* Prominent Above-the-Fold Invite Banner when opened via ?room=XXXXXX */}
      <AnimatePresence>
        {inviteRoomCode && (
          <motion.section
            className="editorial-card editorial-card-coral mp-invite-banner"
            initial={{ opacity: 0, scale: 0.94, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -8 }}
            transition={SPRING_ZOOM}
            aria-label="Lobby-Einladung"
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span
                className="stat-kicker tabular"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--coral-300)' }}
              >
                <Users size={14} />
                Einladung · Raum {inviteRoomCode}
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ height: 34, minWidth: 34, padding: 0 }}
                onClick={onDismissInvite}
                aria-label="Einladung schließen"
                title="Einladung schließen"
              >
                <X size={16} />
              </button>
            </div>

            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(1.25rem, 4vw, 1.65rem)',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: 'var(--cream-50)',
              }}
            >
              Show-Duell beitreten
            </h2>

            <div className="mp-invite-controls">
              <input
                type="text"
                className="studio-input"
                style={{ minHeight: 52, minWidth: 0, flex: 1 }}
                placeholder="Dein Name…"
                aria-label="Dein Spielername"
                maxLength={20}
                value={inviteName}
                disabled={mpBusy}
                onChange={(e) => setInviteName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !mpBusy) {
                    onJoinRoom(inviteRoomCode, inviteName);
                  }
                }}
              />
              <button
                type="button"
                className="btn-coral"
                style={{ minHeight: 52, padding: '0 24px', fontSize: '1.02rem' }}
                disabled={mpBusy}
                onClick={() => onJoinRoom(inviteRoomCode, inviteName)}
              >
                {mpBusy ? <Loader2 size={19} className="spin" /> : <Play size={18} fill="currentColor" />}
                {mpBusy ? 'Verbindet…' : `Lobby ${inviteRoomCode} beitreten`}
              </button>
            </div>

            {mpWakingUp && (
              <div style={{ fontSize: '0.84rem', color: 'var(--cream-200)' }}>
                Studio-Server wacht gerade auf – einen kurzen Moment…
              </div>
            )}
            {mpError && <div style={{ fontSize: '0.86rem', color: 'var(--wrong-300)' }}>{mpError}</div>}
          </motion.section>
        )}
      </AnimatePresence>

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
                  {aiReady ? (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        paddingTop: 8,
                      }}
                    >
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="text"
                          className="studio-input"
                          style={{ minHeight: 50, minWidth: 0, flex: 1 }}
                          placeholder="Thema (z. B. Raumfahrt)…"
                          maxLength={80}
                          value={aiTopic}
                          disabled={aiLoading}
                          onChange={(e) => setAiTopic(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !aiLoading) {
                              onStartAiSolo(variant, aiTopic);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn-cream"
                          style={{ minHeight: 50, padding: '0 20px', fontSize: '0.96rem' }}
                          disabled={aiLoading}
                          onClick={() => onStartAiSolo(variant, aiTopic)}
                        >
                          {aiLoading ? <Loader2 size={18} className="spin" /> : 'Start'}
                        </button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--cream-muted)' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#6ee7b7', fontWeight: 700 }}>
                          <CheckCircle2 size={14} />
                          {aiEnabled ? 'Server-Key aktiv' : 'Eigener Key aktiv'}
                        </span>
                        {!aiEnabled && (
                          <button
                            type="button"
                            onClick={onOpenSettings}
                            style={{ background: 'none', border: 'none', color: 'var(--coral-300)', fontWeight: 700, fontSize: '0.78rem', padding: 0 }}
                          >
                            Key verwalten
                          </button>
                        )}
                      </div>
                      {aiError && (
                        <div style={{ fontSize: '0.84rem', color: 'var(--wrong-300)' }}>{aiError}</div>
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        marginTop: 8,
                        padding: '14px',
                        borderRadius: '16px',
                        background: 'rgba(7, 17, 34, 0.72)',
                        border: '1px solid var(--cream-line)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 700, color: 'var(--cream-50)' }}>
                          <KeyRound size={14} color="#FF6B57" />
                          Gemini API-Key
                        </span>
                        <a
                          href="https://aistudio.google.com/apikey"
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            color: 'var(--coral-300)',
                            textDecoration: 'none',
                          }}
                        >
                          Key holen
                          <ExternalLink size={12} />
                        </a>
                      </div>

                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          type="password"
                          className="studio-input"
                          style={{ minHeight: 46, minWidth: 0, flex: 1, fontSize: '0.94rem' }}
                          placeholder="AIza…"
                          aria-label="Gemini API-Key"
                          value={keyDraft}
                          disabled={keyChecking}
                          onChange={(e) => setKeyDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && keyDraft.trim().length >= 10 && !keyChecking) {
                              void handleQuickKeySave();
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn-cream"
                          style={{ minHeight: 46, padding: '0 16px', fontSize: '0.9rem' }}
                          disabled={keyDraft.trim().length < 10 || keyChecking}
                          onClick={() => void handleQuickKeySave()}
                        >
                          {keyChecking ? <Loader2 size={16} className="spin" /> : 'Prüfen'}
                        </button>
                      </div>

                      {keyFeedback && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--wrong-300)', lineHeight: 1.4 }}>
                          {keyFeedback}
                        </div>
                      )}
                    </div>
                  )}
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
            {mpWakingUp && !inviteRoomCode && (
              <div style={{ fontSize: '0.84rem', color: 'var(--cream-200)' }}>
                Studio-Server wacht gerade auf – einen kurzen Moment…
              </div>
            )}
            {mpError && !inviteRoomCode && (
              <div style={{ fontSize: '0.86rem', color: 'var(--wrong-300)' }}>{mpError}</div>
            )}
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
