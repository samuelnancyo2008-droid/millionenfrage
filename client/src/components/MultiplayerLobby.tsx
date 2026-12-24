import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Link2,
  Loader2,
  LogOut,
  Play,
  Sparkles,
} from 'lucide-react';
import type {
  FourthJokerMode,
  MultiplayerRoomSettings,
  MultiplayerRoomView,
  MultiplayerTimerSeconds,
} from '@millionenfrage/shared';
import { SPRING_ZOOM } from '../motion/motion';
import { PlayerAvatar } from './Emblem';

interface MultiplayerLobbyProps {
  room: MultiplayerRoomView;
  myPlayerId: string;
  aiEnabled: boolean;
  starting: boolean;
  error: string | null;
  onUpdateSettings: (partial: Partial<MultiplayerRoomSettings>) => void;
  onStart: () => void;
  onLeave: () => void;
}

const TIMER_CHOICES: readonly MultiplayerTimerSeconds[] = [20, 30, 45, 60];

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  room,
  myPlayerId,
  aiEnabled,
  starting,
  error,
  onUpdateSettings,
  onStart,
  onLeave,
}) => {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const me = room.players.find((p) => p.playerId === myPlayerId);
  const isHost = Boolean(me?.isHost);
  const connectedCount = room.players.filter((p) => p.connected).length;

  const copyValue = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`
      : room.roomCode;

  return (
    <main className="home-container" style={{ maxWidth: 920 }}>
      <motion.div
        className="editorial-card editorial-card-coral"
        style={{ padding: 30, display: 'flex', flexDirection: 'column', gap: 26 }}
        initial={{ opacity: 0, scale: 0.93 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={SPRING_ZOOM}
      >
        {/* Header + Huge Room Code */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 18,
            paddingBottom: 22,
            borderBottom: '1px solid var(--cream-line)',
          }}
        >
          <div>
            <div className="stat-kicker" style={{ color: 'var(--coral-300)' }}>
              Lobby · {connectedCount} / 6 Spieler
            </div>
            <h2
              style={{
                margin: '4px 0 0',
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(1.6rem, 3.2vw, 2.2rem)',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: 'var(--cream-50)',
              }}
            >
              Show-Duell
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => void copyValue(room.roomCode, 'code')}
              style={{
                padding: '10px 18px',
                borderRadius: '18px',
                background: 'rgba(7, 17, 34, 0.85)',
                border: '1.5px solid var(--coral-border)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 12,
              }}
              title="Code kopieren"
            >
              <span
                className="tabular"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.65rem',
                  fontWeight: 800,
                  letterSpacing: '0.2em',
                  color: 'var(--cream-50)',
                }}
              >
                {room.roomCode}
              </span>
              {copied === 'code' ? (
                <Check size={18} color="#2EC486" />
              ) : (
                <Copy size={18} color="#FF6B57" />
              )}
            </button>

            <button
              type="button"
              className="btn-cream"
              style={{ minHeight: 54, padding: '0 22px', fontSize: '0.98rem' }}
              onClick={() => void copyValue(inviteUrl, 'link')}
            >
              {copied === 'link' ? <Check size={18} /> : <Link2 size={18} />}
              {copied === 'link' ? 'Kopiert' : 'Link teilen'}
            </button>
          </div>
        </div>

        {/* Players + Rules Grid */}
        <div className="home-actions-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="stat-kicker">Spieler</div>
            {room.players.map((p) => (
              <div
                key={p.playerId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '14px 16px',
                  borderRadius: '18px',
                  background:
                    p.playerId === myPlayerId
                      ? 'var(--coral-soft)'
                      : 'rgba(7, 17, 34, 0.56)',
                  border:
                    p.playerId === myPlayerId
                      ? '1.5px solid var(--coral-border)'
                      : '1px solid var(--cream-line)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <PlayerAvatar avatar={p.avatar} />
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.08rem', color: 'var(--cream-50)' }}>
                    {p.name}
                    {p.playerId === myPlayerId && (
                      <span style={{ fontSize: '0.82rem', color: 'var(--coral-300)', marginLeft: 8 }}>Du</span>
                    )}
                  </span>
                </div>
                {p.isHost && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: '999px',
                      background: 'var(--cream-100)',
                      color: 'var(--navy-950)',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                    }}
                  >
                    <Crown size={13} />
                    Host
                  </span>
                )}
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="stat-kicker">Regeln</div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--cream-200)', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Clock size={16} color="#FF6B57" />
                  Zeit pro Frage
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                  {TIMER_CHOICES.map((sec) => {
                    const active = room.settings.timerSeconds === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ timerSeconds: sec })}
                        style={{
                          minHeight: 48,
                          borderRadius: '14px',
                          border: active
                            ? '1.5px solid var(--cream-100)'
                            : '1px solid var(--cream-line)',
                          background: active ? 'var(--cream-100)' : 'rgba(7, 17, 34, 0.6)',
                          color: active ? 'var(--navy-950)' : 'var(--cream-100)',
                          fontFamily: 'var(--font-display)',
                          fontWeight: 800,
                          fontSize: '1rem',
                        }}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--cream-200)', marginBottom: 10 }}>
                  4. Joker
                </div>
                <div className="segmented-control">
                  {(['zusatz', 'swap'] as FourthJokerMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isHost}
                      className={`segmented-btn ${room.settings.fourthJokerMode === mode ? 'is-active' : ''}`}
                      onClick={() => onUpdateSettings({ fourthJokerMode: mode })}
                    >
                      {mode === 'zusatz' ? 'Zusatz' : 'Tausch'}
                    </button>
                  ))}
                </div>
              </div>

              {aiEnabled && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.94rem',
                      fontWeight: 700,
                      color: 'var(--cream-100)',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Sparkles size={16} color="#FF6B57" />
                      KI-Fragen
                    </span>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={room.settings.useAiPack}
                      onChange={(e) => onUpdateSettings({ useAiPack: e.target.checked })}
                    />
                  </label>
                  {room.settings.useAiPack && (
                    <input
                      type="text"
                      className="studio-input"
                      disabled={!isHost}
                      placeholder="Thema…"
                      value={room.settings.topicPrompt}
                      onChange={(e) => onUpdateSettings({ topicPrompt: e.target.value })}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {error && <div style={{ color: 'var(--wrong-300)', fontSize: '0.92rem' }}>{error}</div>}

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 14,
            paddingTop: 18,
            borderTop: '1px solid var(--cream-line)',
          }}
        >
          <button type="button" className="btn-ghost" onClick={onLeave}>
            <LogOut size={18} />
            Verlassen
          </button>

          {isHost ? (
            <button
              type="button"
              className="btn-coral"
              disabled={connectedCount < 2 || starting}
              onClick={onStart}
            >
              {starting ? <Loader2 size={20} className="spin" /> : <Play size={20} fill="currentColor" />}
              {starting
                ? 'Startet…'
                : connectedCount < 2
                  ? 'Ab 2 Spielern'
                  : 'Show starten'}
            </button>
          ) : (
            <span style={{ color: 'var(--cream-200)', fontWeight: 700, fontSize: '1rem' }}>
              Host startet gleich …
            </span>
          )}
        </div>
      </motion.div>
    </main>
  );
};
