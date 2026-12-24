import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RotateCcw,
  Settings,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { CURATED_QUESTIONS, type AvatarId, type FourthJokerMode } from '@millionenfrage/shared';
import { modalZoomVariants } from '../motion/motion';
import type { PlayerProfileData } from '../storage/profileStore';
import { AVATAR_OPTIONS, PlayerAvatar } from './Emblem';

interface SettingsModalProps {
  open: boolean;
  profile: PlayerProfileData;
  serverAiEnabled: boolean;
  localGeminiKey: string;
  onValidateAndSaveKey: (key: string) => Promise<{ ok: boolean; error?: string }>;
  onClearGeminiKey: () => void;
  onUpdateProfile: (next: PlayerProfileData) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  profile,
  serverAiEnabled,
  localGeminiKey,
  onValidateAndSaveKey,
  onClearGeminiKey,
  onUpdateProfile,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [keyInput, setKeyInput] = useState(localGeminiKey);
  const [showKey, setShowKey] = useState(false);
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setNameInput(profile.name);
      setKeyInput(localGeminiKey);
      setKeyStatus(null);
    }
  }, [open, profile.name, localGeminiKey]);

  const handleSaveKey = async () => {
    setKeyBusy(true);
    setKeyStatus(null);
    const res = await onValidateAndSaveKey(keyInput);
    setKeyBusy(false);
    if (res.ok) {
      setKeyStatus({ ok: true, text: 'Key geprüft und lokal gespeichert.' });
    } else {
      setKeyStatus({ ok: false, text: res.error ?? 'Key ungültig.' });
    }
  };

  const commitName = (val: string) => {
    setNameInput(val);
    const cleaned = val.trim().slice(0, 20);
    if (cleaned.length > 0) {
      onUpdateProfile({ ...profile, name: cleaned });
    }
  };

  const setAvatar = (avatar: AvatarId) => {
    onUpdateProfile({ ...profile, avatar });
  };

  const updateSettings = (patch: Partial<PlayerProfileData['settings']>) => {
    onUpdateProfile({
      ...profile,
      settings: {
        ...profile.settings,
        ...patch,
      },
    });
  };

  const resetSeenHistory = () => {
    onUpdateProfile({
      ...profile,
      seenQuestionIds: [],
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            variants={modalZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Settings size={22} color="#FF6B57" />
                <h3 className="modal-title">Profil & Optionen</h3>
              </div>
              <button
                type="button"
                className="icon-btn"
                style={{ height: 38, minWidth: 38, padding: 0 }}
                onClick={onClose}
                aria-label="Schließen"
              >
                <X size={17} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div>
                <label htmlFor="profile-name" className="stat-kicker" style={{ display: 'block', marginBottom: 8 }}>
                  Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  className="studio-input"
                  maxLength={20}
                  value={nameInput}
                  onChange={(e) => commitName(e.target.value)}
                  placeholder="Dein Name…"
                />
              </div>

              <div>
                <div className="stat-kicker" style={{ marginBottom: 10 }}>
                  Symbol
                </div>
                <div className="avatar-picker-grid">
                  {AVATAR_OPTIONS.map((opt) => {
                    const active = profile.avatar === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`avatar-picker-btn ${active ? 'is-active' : ''}`}
                        onClick={() => setAvatar(opt.id)}
                      >
                        <PlayerAvatar avatar={opt.id} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[
                  {
                    label: 'Sound',
                    active: !profile.settings.muted,
                    icon: profile.settings.muted ? <VolumeX size={19} color="#E5485B" /> : <Volume2 size={19} color="#2EC486" />,
                    onClick: () => updateSettings({ muted: !profile.settings.muted }),
                  },
                  {
                    label: 'Schnellmodus',
                    active: profile.settings.fastMode,
                    icon: <Zap size={19} color="#FF6B57" />,
                    onClick: () => updateSettings({ fastMode: !profile.settings.fastMode }),
                  },
                  {
                    label: 'Haptik',
                    active: profile.settings.haptics,
                    icon: <Smartphone size={19} color="#FAF4E8" />,
                    onClick: () => updateSettings({ haptics: !profile.settings.haptics }),
                  },
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={row.onClick}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: 56,
                      padding: '0 18px',
                      borderRadius: '16px',
                      border: '1px solid var(--cream-line)',
                      background: 'rgba(7, 17, 34, 0.56)',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '1.05rem', color: 'var(--cream-50)' }}>
                      {row.icon}
                      {row.label}
                    </span>
                    <span
                      style={{
                        padding: '5px 14px',
                        borderRadius: '999px',
                        fontSize: '0.84rem',
                        fontWeight: 800,
                        background: row.active ? 'var(--coral-400)' : 'var(--cream-tint)',
                        color: row.active ? 'var(--navy-950)' : 'var(--cream-muted)',
                      }}
                    >
                      {row.active ? 'An' : 'Aus'}
                    </span>
                  </button>
                ))}
              </div>

              <div>
                <div className="stat-kicker" style={{ marginBottom: 10 }}>
                  4. Risiko-Joker
                </div>
                <div className="segmented-control">
                  {(['zusatz', 'swap'] as FourthJokerMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      className={`segmented-btn ${profile.settings.defaultFourthJoker === mode ? 'is-active' : ''}`}
                      onClick={() => updateSettings({ defaultFourthJoker: mode })}
                    >
                      {mode === 'zusatz' ? 'Zusatzjoker' : 'Frage tauschen'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Gemini KI-Key */}
              <div
                style={{
                  padding: '16px',
                  borderRadius: '18px',
                  background: 'rgba(7, 17, 34, 0.56)',
                  border: '1px solid var(--cream-line)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1rem', color: 'var(--cream-50)' }}>
                    <KeyRound size={17} color="#FF6B57" />
                    Gemini KI-Key
                  </span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 800,
                      background:
                        serverAiEnabled || localGeminiKey
                          ? 'var(--correct-soft)'
                          : 'var(--cream-tint)',
                      color:
                        serverAiEnabled || localGeminiKey
                          ? 'var(--correct-300)'
                          : 'var(--cream-muted)',
                    }}
                  >
                    {(serverAiEnabled || localGeminiKey) && <CheckCircle2 size={13} />}
                    {serverAiEnabled
                      ? 'Server aktiv'
                      : localGeminiKey
                        ? 'Eigener Key'
                        : 'Nicht aktiv'}
                  </span>
                </div>

                {serverAiEnabled ? (
                  <div style={{ fontSize: '0.84rem', color: 'var(--cream-200)', lineHeight: 1.45 }}>
                    Der Server-Key auf Render ist aktiv — KI-Themenpacks funktionieren sofort für alle Spieler.
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                        <input
                          type={showKey ? 'text' : 'password'}
                          className="studio-input"
                          style={{ minHeight: 46, paddingRight: 42, fontSize: '0.94rem' }}
                          placeholder="AIza…"
                          aria-label="Gemini API-Key"
                          value={keyInput}
                          disabled={keyBusy}
                          onChange={(e) => setKeyInput(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => setShowKey((v) => !v)}
                          aria-label={showKey ? 'Key verbergen' : 'Key anzeigen'}
                          style={{
                            position: 'absolute',
                            right: 8,
                            top: '50%',
                            transform: 'translateY(-50%)',
                            background: 'none',
                            border: 'none',
                            color: 'var(--cream-muted)',
                            padding: 6,
                          }}
                        >
                          {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                      <button
                        type="button"
                        className="btn-cream"
                        style={{ minHeight: 46, padding: '0 16px', fontSize: '0.88rem', flexShrink: 0 }}
                        disabled={keyInput.trim().length < 10 || keyBusy}
                        onClick={() => void handleSaveKey()}
                      >
                        {keyBusy ? <Loader2 size={16} className="spin" /> : 'Prüfen'}
                      </button>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                      <a
                        href="https://aistudio.google.com/apikey"
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: 'var(--coral-300)',
                          textDecoration: 'none',
                        }}
                      >
                        Kostenlosen Key bei Google AI Studio holen
                        <ExternalLink size={13} />
                      </a>

                      {localGeminiKey && (
                        <button
                          type="button"
                          onClick={() => {
                            onClearGeminiKey();
                            setKeyInput('');
                            setKeyStatus({ ok: true, text: 'Lokaler Key entfernt.' });
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            background: 'none',
                            border: 'none',
                            color: 'var(--wrong-300)',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            padding: 0,
                          }}
                        >
                          <Trash2 size={13} />
                          Entfernen
                        </button>
                      )}
                    </div>

                    {keyStatus && (
                      <div
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: keyStatus.ok ? 'var(--correct-300)' : 'var(--wrong-300)',
                        }}
                      >
                        {keyStatus.text}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '14px 18px',
                  borderRadius: '16px',
                  background: 'rgba(7, 17, 34, 0.56)',
                  border: '1px solid var(--cream-line)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--cream-50)' }}>Fragen-Verlauf</div>
                  <div className="tabular" style={{ fontSize: '0.82rem', color: 'var(--cream-muted)' }}>
                    {profile.seenQuestionIds.length} / {CURATED_QUESTIONS.length} gespielt
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ minHeight: 44, padding: '0 16px', fontSize: '0.88rem' }}
                  disabled={profile.seenQuestionIds.length === 0}
                  onClick={resetSeenHistory}
                >
                  <RotateCcw size={15} />
                  Reset
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
