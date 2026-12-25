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
  Share2,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type {
  FourthJokerMode,
  MultiplayerRoomSettings,
  MultiplayerRoomView,
  MultiplayerTimerSeconds,
} from '@millionenfrage/shared';
import type { MpConnectionState } from '../App';
import { SPRING_ZOOM } from '../motion/motion';
import { PlayerAvatar } from './Emblem';

interface MultiplayerLobbyProps {
  room: MultiplayerRoomView;
  myPlayerId: string;
  aiEnabled: boolean;
  starting: boolean;
  error: string | null;
  connectionState: MpConnectionState;
  onUpdateSettings: (partial: Partial<MultiplayerRoomSettings>) => void;
  onStart: () => void;
  onLeave: () => void;
}

const TIMER_CHOICES: readonly MultiplayerTimerSeconds[] = [20, 30, 45, 60];

async function copyTextReliable(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  room,
  myPlayerId,
  aiEnabled,
  starting,
  error,
  connectionState,
  onUpdateSettings,
  onStart,
  onLeave,
}) => {
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const me = room.players.find((p) => p.playerId === myPlayerId);
  const isHost = Boolean(me?.isHost);
  const connectedCount = room.players.filter((p) => p.connected).length;
  const hasReconnectingPlayer = room.players.length >= 2 && connectedCount < 2;

  const inviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`
      : room.roomCode;

  const copyValue = async (text: string, type: 'code' | 'link') => {
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopied(type);
      setTimeout(() => setCopied(null), 2200);
    }
  };

  const handleShareInvite = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'MILLIONENFRAGE · Show-Duell',
          text: `Komm in meine Quiz-Lobby (Code: ${room.roomCode}):`,
          url: inviteUrl,
        });
        setCopied('link');
        setTimeout(() => setCopied(null), 2200);
        return;
      } catch (err) {
        // User cancelled native share sheet -> do nothing; otherwise fallback to clipboard
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await copyValue(inviteUrl, 'link');
  };

  return (
    <main className="home-container" style={{ maxWidth: 920 }}>
      <motion.div
        className="editorial-card editorial-card-coral lobby-card"
        initial={{ opacity: 0, scale: 0.93 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={SPRING_ZOOM}
      >
        {connectionState !== 'connected' && (
          <div className="mp-conn-banner" role="status">
            {connectionState === 'offline' ? (
              <WifiOff size={16} color="#FF6B57" />
            ) : (
              <Loader2 size={16} color="#FF6B57" className="spin" />
            )}
            <span>
              {connectionState === 'offline'
                ? 'Keine Internetverbindung – warte auf Netz…'
                : 'Verbindung wird automatisch wiederhergestellt…'}
            </span>
          </div>
        )}

        {/* Header + Huge Room Code */}
        <div className="lobby-header">
          <div>
            <div className="stat-kicker" style={{ color: 'var(--coral-300)' }}>
              Lobby · {connectedCount} / 6 Spieler
            </div>
            <h2
              style={{
                margin: '4px 0 0',
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(1.45rem, 3.2vw, 2.2rem)',
                fontWeight: 800,
                letterSpacing: '-0.02em',
                color: 'var(--cream-50)',
              }}
            >
              Show-Duell
            </h2>
          </div>

          <div className="lobby-code-group">
            <button
              type="button"
              className="lobby-code-btn"
              onClick={() => void copyValue(room.roomCode, 'code')}
              title="Code kopieren"
            >
              <span className="lobby-code-text tabular">{room.roomCode}</span>
              {copied === 'code' ? (
                <Check size={18} color="#2EC486" />
              ) : (
                <Copy size={18} color="#FF6B57" />
              )}
            </button>

            <button
              type="button"
              className="btn-cream"
              style={{ minHeight: 48, padding: '0 18px', fontSize: '0.94rem' }}
              onClick={() => void handleShareInvite()}
            >
              {copied === 'link' ? (
                <Check size={17} />
              ) : typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                <Share2 size={17} />
              ) : (
                <Link2 size={17} />
              )}
              {copied === 'link' ? 'Geteilt' : 'Teilen'}
            </button>
          </div>
        </div>

        {/* Players + Rules Grid */}
        <div className="lobby-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div className="stat-kicker">Spieler</div>
            {room.players.map((p) => (
              <div
                key={p.playerId}
                className={`lobby-player-row ${p.playerId === myPlayerId ? 'is-me' : ''}`}
                style={!p.connected ? { opacity: 0.7 } : undefined}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
                  <PlayerAvatar avatar={p.avatar} />
                  <span className="lobby-player-name">
                    {p.name}
                    {p.playerId === myPlayerId && (
                      <span style={{ fontSize: '0.82rem', color: 'var(--coral-300)', marginLeft: 6 }}>Du</span>
                    )}
                  </span>
                </div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {!p.connected && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 9px',
                        borderRadius: '999px',
                        background: 'rgba(255, 107, 87, 0.16)',
                        border: '1px solid var(--coral-border)',
                        color: 'var(--coral-300)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                      }}
                    >
                      <Loader2 size={11} className="spin" />
                      Verbindet…
                    </span>
                  )}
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
                        fontSize: '0.74rem',
                        fontWeight: 800,
                      }}
                    >
                      <Crown size={12} />
                      Host
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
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

        {error && <div className="mp-inline-error">{error}</div>}

        <div className="lobby-footer">
          <button type="button" className="btn-ghost" onClick={onLeave}>
            <LogOut size={18} />
            Verlassen
          </button>

          {isHost ? (
            <button
              type="button"
              className="btn-coral"
              disabled={connectedCount < 2 || starting || connectionState !== 'connected'}
              onClick={onStart}
            >
              {starting ? <Loader2 size={20} className="spin" /> : <Play size={20} fill="currentColor" />}
              {starting
                ? 'Startet…'
                : hasReconnectingPlayer
                  ? 'Warte auf Reconnect…'
                  : connectedCount < 2
                    ? 'Ab 2 Spielern'
                    : 'Show starten'}
            </button>
          ) : (
            <span style={{ color: 'var(--cream-200)', fontWeight: 700, fontSize: '1rem', textAlign: 'center' }}>
              Host startet gleich …
            </span>
          )}
        </div>
      </motion.div>
    </main>
  );
};
