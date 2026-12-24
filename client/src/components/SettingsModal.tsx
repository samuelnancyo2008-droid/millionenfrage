import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, Settings, Smartphone, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { CURATED_QUESTIONS, type AvatarId, type FourthJokerMode } from '@millionenfrage/shared';
import { modalZoomVariants } from '../motion/motion';
import type { PlayerProfileData } from '../storage/profileStore';
import { AVATAR_OPTIONS, PlayerAvatar } from './Emblem';

interface SettingsModalProps {
  open: boolean;
  profile: PlayerProfileData;
  onUpdateProfile: (next: PlayerProfileData) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  profile,
  onUpdateProfile,
  onClose,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);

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
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                  {AVATAR_OPTIONS.map((opt) => {
                    const active = profile.avatar === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatar(opt.id)}
                        style={{
                          padding: '12px 8px',
                          borderRadius: '16px',
                          border: active
                            ? '1.5px solid var(--coral-400)'
                            : '1px solid var(--cream-line)',
                          background: active ? 'var(--coral-soft)' : 'rgba(7, 17, 34, 0.56)',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          color: active ? 'var(--cream-50)' : 'var(--cream-muted)',
                        }}
                      >
                        <PlayerAvatar avatar={opt.id} />
                        {opt.label}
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
