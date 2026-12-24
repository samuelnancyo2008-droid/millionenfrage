import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PhoneCall, Sparkles, UserCheck, Users, X } from 'lucide-react';
import {
  ANSWER_LETTERS,
  PHONE_EXPERTS,
  type AudienceResult,
  type ConfidenceLevel,
  type PhoneExpertId,
  type PhoneResult,
  type ZusatzResult,
} from '@millionenfrage/shared';
import { modalZoomVariants } from '../motion/motion';

export type ActiveJokerOverlay =
  | { kind: 'audience'; data: AudienceResult }
  | { kind: 'phone_pick' }
  | { kind: 'phone_call'; data: PhoneResult }
  | { kind: 'zusatz'; data: ZusatzResult }
  | null;

interface JokerModalProps {
  overlay: ActiveJokerOverlay;
  onPickExpert: (expertId: PhoneExpertId) => void;
  onClose: () => void;
}

const CONFIDENCE_LABELS: Record<ConfidenceLevel, { text: string; color: string }> = {
  sehr_sicher: { text: 'Sehr sicher', color: '#2EC486' },
  ziemlich_sicher: { text: 'Ziemlich sicher', color: '#FAF4E8' },
  tendenz: { text: 'Tendenz', color: '#FF9484' },
  unsicher: { text: 'Unsicher', color: '#FF6B57' },
};

export const JokerModal: React.FC<JokerModalProps> = ({ overlay, onPickExpert, onClose }) => {
  const [visibleLines, setVisibleLines] = useState(0);

  useEffect(() => {
    if (overlay?.kind !== 'phone_call') {
      setVisibleLines(0);
      return;
    }
    setVisibleLines(1);
    const total = overlay.data.dialogue.length;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i < total; i += 1) {
      timers.push(setTimeout(() => setVisibleLines(i + 1), i * 750));
    }
    return () => timers.forEach(clearTimeout);
  }, [overlay]);

  return (
    <AnimatePresence>
      {overlay && (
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
            {overlay.kind === 'audience' && (
              <>
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Users size={22} color="#FF6B57" />
                    <h3 className="modal-title">Publikum</h3>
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

                <div className="poll-grid">
                  {overlay.data.percentages.map((pct, idx) => {
                    const isTop = idx === overlay.data.topChoice && pct > 0;
                    return (
                      <div key={idx} className="poll-col">
                        <span
                          className="tabular"
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontWeight: 800,
                            fontSize: '1.12rem',
                            color: isTop ? 'var(--coral-300)' : 'var(--cream-200)',
                          }}
                        >
                          {pct} %
                        </span>
                        <div className="poll-bar-track">
                          <motion.div
                            className={`poll-bar-fill ${isTop ? 'is-top' : ''}`}
                            initial={{ height: '0%' }}
                            animate={{ height: `${Math.max(pct, pct > 0 ? 6 : 0)}%` }}
                            transition={{ duration: 0.78, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </div>
                        <span
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontWeight: 800,
                            fontSize: '1.1rem',
                            color: isTop ? 'var(--cream-50)' : 'var(--cream-muted)',
                          }}
                        >
                          {ANSWER_LETTERS[idx]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div
                  style={{
                    marginTop: 20,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.15rem', color: 'var(--cream-50)' }}>
                    Favorit: <span style={{ color: 'var(--coral-400)' }}>{ANSWER_LETTERS[overlay.data.topChoice]}</span>
                  </span>
                  <button type="button" className="btn-coral" style={{ minHeight: 52 }} onClick={onClose}>
                    Weiter
                  </button>
                </div>
              </>
            )}

            {overlay.kind === 'phone_pick' && (
              <>
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <PhoneCall size={22} color="#FF6B57" />
                    <h3 className="modal-title">Wen anrufen?</h3>
                  </div>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 38, minWidth: 38, padding: 0 }}
                    onClick={onClose}
                    aria-label="Abbrechen"
                  >
                    <X size={17} />
                  </button>
                </div>

                <div className="experts-grid">
                  {PHONE_EXPERTS.map((expert) => (
                    <button
                      key={expert.id}
                      type="button"
                      className="expert-card"
                      onClick={() => onPickExpert(expert.id)}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontFamily: 'var(--font-display)',
                            fontWeight: 800,
                            fontSize: '0.98rem',
                            color: '#0B1930',
                            background: '#FAF4E8',
                            flexShrink: 0,
                          }}
                        >
                          {expert.initials}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.04rem', color: 'var(--cream-50)' }}>
                            {expert.name}
                          </div>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--coral-300)', marginTop: 2 }}>
                            {expert.specialtyLabel}
                          </div>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {overlay.kind === 'phone_call' && (
              <>
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <PhoneCall size={22} color="#2EC486" />
                    <h3 className="modal-title">{overlay.data.expertName}</h3>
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

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 22 }}>
                  {overlay.data.dialogue.slice(0, visibleLines).map((line, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, scale: 0.94, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      style={{
                        padding: '16px 20px',
                        borderRadius: '18px',
                        background: 'rgba(7, 17, 34, 0.7)',
                        border: '1px solid var(--cream-line)',
                        color: 'var(--cream-50)',
                        lineHeight: 1.5,
                        fontSize: '1.06rem',
                        fontWeight: 500,
                      }}
                    >
                      „{line}“
                    </motion.div>
                  ))}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span
                      style={{
                        padding: '7px 16px',
                        borderRadius: '999px',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                        fontSize: '1rem',
                        background: 'var(--coral-400)',
                        color: 'var(--navy-950)',
                      }}
                    >
                      Tipp: {ANSWER_LETTERS[overlay.data.suggestedIndex]}
                    </span>
                    <span
                      style={{
                        fontSize: '0.9rem',
                        fontWeight: 700,
                        color: CONFIDENCE_LABELS[overlay.data.confidence].color,
                      }}
                    >
                      {CONFIDENCE_LABELS[overlay.data.confidence].text}
                    </span>
                  </div>

                  <button type="button" className="btn-cream" style={{ minHeight: 50 }} onClick={onClose}>
                    Verstanden
                  </button>
                </div>
              </>
            )}

            {overlay.kind === 'zusatz' && (
              <>
                <div className="modal-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <UserCheck size={22} color="#FF6B57" />
                    <h3 className="modal-title">
                      {overlay.data.guestName} · {overlay.data.guestCity}
                    </h3>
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
                    padding: '20px 22px',
                    borderRadius: '18px',
                    background: 'rgba(7, 17, 34, 0.7)',
                    border: '1px solid var(--coral-border)',
                    fontSize: '1.08rem',
                    lineHeight: 1.55,
                    color: 'var(--cream-50)',
                    marginBottom: 22,
                  }}
                >
                  <Sparkles size={16} color="#FF6B57" style={{ marginRight: 8, verticalAlign: 'middle' }} />
                  „{overlay.data.statement}“
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span
                      style={{
                        padding: '7px 16px',
                        borderRadius: '999px',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 800,
                        fontSize: '1rem',
                        background: 'var(--coral-400)',
                        color: 'var(--navy-950)',
                      }}
                    >
                      Tipp: {ANSWER_LETTERS[overlay.data.suggestedIndex]}
                    </span>
                    <span
                      style={{
                        fontSize: '0.9rem',
                        fontWeight: 700,
                        color: CONFIDENCE_LABELS[overlay.data.confidence].color,
                      }}
                    >
                      {CONFIDENCE_LABELS[overlay.data.confidence].text}
                    </span>
                  </div>
                  <button type="button" className="btn-cream" style={{ minHeight: 50 }} onClick={onClose}>
                    Übernehmen
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
