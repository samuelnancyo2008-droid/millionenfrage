import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Award, BarChart3, Lock, Trophy, X } from 'lucide-react';
import { ALL_CATEGORIES, CATEGORY_META, formatEuro } from '@millionenfrage/shared';
import { modalZoomVariants } from '../motion/motion';
import { ACHIEVEMENT_CATALOG, type PlayerProfileData } from '../storage/profileStore';

interface StatsModalProps {
  open: boolean;
  profile: PlayerProfileData;
  onClose: () => void;
}

export const StatsModal: React.FC<StatsModalProps> = ({ open, profile, onClose }) => {
  const s = profile.stats;
  const accuracy = s.totalAnswered > 0 ? Math.round((s.totalCorrect / s.totalAnswered) * 100) : 0;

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
            style={{ width: 'min(720px, 100%)' }}
            variants={modalZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <BarChart3 size={22} color="#FF6B57" />
                <h3 className="modal-title">Karriere · {profile.name}</h3>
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

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))',
                gap: 10,
                marginBottom: 24,
              }}
            >
              {[
                { label: 'Klassisch', val: formatEuro(s.bestClassic), accent: 'var(--coral-300)' },
                { label: 'Risiko', val: formatEuro(s.bestRisk), accent: 'var(--coral-300)' },
                { label: 'Gesamt', val: formatEuro(s.totalWinnings), accent: 'var(--cream-50)' },
                { label: 'Millionen', val: String(s.millionaireWins), accent: 'var(--cream-50)' },
                { label: 'Quote', val: s.totalAnswered > 0 ? `${accuracy} %` : '—', accent: '#2EC486' },
                { label: 'Duell-Siege', val: `${s.multiplayerWins}/${s.multiplayerGames}`, accent: 'var(--cream-200)' },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  style={{
                    padding: '16px',
                    borderRadius: '18px',
                    background: 'rgba(7, 17, 34, 0.65)',
                    border: '1px solid var(--cream-line)',
                  }}
                >
                  <div className="stat-kicker">{kpi.label}</div>
                  <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.35rem', color: kpi.accent, marginTop: 4 }}>
                    {kpi.val}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginBottom: 26 }}>
              <div className="stat-kicker" style={{ marginBottom: 12 }}>
                Kategorien
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 10 }}>
                {ALL_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_META[cat];
                  const st = s.categoryStats[cat] ?? { answered: 0, correct: 0 };
                  const pct = st.answered > 0 ? Math.round((st.correct / st.answered) * 100) : 0;
                  return (
                    <div
                      key={cat}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '14px',
                        background: 'rgba(7, 17, 34, 0.6)',
                        border: '1px solid var(--cream-line)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem', marginBottom: 8 }}>
                        <span style={{ fontWeight: 700, color: 'var(--cream-100)' }}>{meta.shortLabel}</span>
                        <span className="tabular" style={{ color: 'var(--cream-200)', fontWeight: 700 }}>
                          {st.answered > 0 ? `${pct} %` : '—'}
                        </span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: 'var(--cream-tint)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: 'var(--coral-400)',
                            borderRadius: 999,
                            transition: 'width 0.4s ease',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="stat-kicker" style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Trophy size={15} color="#FF6B57" />
                Medaillen
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 10 }}>
                {ACHIEVEMENT_CATALOG.map((ach) => {
                  const unlocked = Boolean(s.unlockedAchievements[ach.id]);
                  return (
                    <div
                      key={ach.id}
                      style={{
                        padding: '14px 16px',
                        borderRadius: '16px',
                        border: unlocked
                          ? '1.5px solid var(--coral-border)'
                          : '1px solid var(--cream-line)',
                        background: unlocked ? 'var(--coral-soft)' : 'rgba(7, 17, 34, 0.45)',
                        opacity: unlocked ? 1 : 0.56,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      {unlocked ? (
                        <Award size={22} color="#FF6B57" style={{ flexShrink: 0 }} />
                      ) : (
                        <Lock size={18} color="rgba(250,244,232,0.45)" style={{ flexShrink: 0 }} />
                      )}
                      <div>
                        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '0.96rem', color: 'var(--cream-50)' }}>
                          {ach.title}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--cream-muted)', marginTop: 2 }}>
                          {ach.description}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
