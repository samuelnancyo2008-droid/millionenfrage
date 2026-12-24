import React from 'react';
import { motion } from 'framer-motion';
import { ANSWER_LETTERS, type AnswerIndex } from '@millionenfrage/shared';
import { SPRING_TACTILE } from '../motion/motion';

export type AnswerVisualState = 'idle' | 'selected' | 'locked' | 'correct' | 'wrong';

interface AnswerLozengeProps {
  index: AnswerIndex;
  text: string;
  state: AnswerVisualState;
  eliminated?: boolean;
  dimmed?: boolean;
  disabled?: boolean;
  audiencePercent?: number;
  pickedByNames?: string[];
  onClick: () => void;
}

export const AnswerLozenge: React.FC<AnswerLozengeProps> = ({
  index,
  text,
  state,
  eliminated = false,
  dimmed = false,
  disabled = false,
  audiencePercent,
  pickedByNames,
  onClick,
}) => {
  const letter = ANSWER_LETTERS[index];

  const targetScale = eliminated
    ? 0.96
    : state === 'selected' || state === 'locked'
      ? 1.036
      : state === 'correct'
        ? 1.025
        : dimmed
          ? 0.97
          : 1;

  const targetOpacity = eliminated ? 0.14 : dimmed ? 0.46 : 1;

  return (
    <motion.button
      type="button"
      className={`answer-tile state-${state} ${eliminated ? 'is-eliminated' : ''}`}
      disabled={disabled || eliminated}
      onClick={onClick}
      initial={{ opacity: 0, scale: 0.91, y: 12 }}
      animate={{
        opacity: targetOpacity,
        scale: state === 'correct' ? [1, 1.055, 1.022] : targetScale,
        y: 0,
      }}
      whileHover={
        !disabled && !eliminated && state === 'idle'
          ? { scale: 1.028 }
          : undefined
      }
      whileTap={!disabled && !eliminated ? { scale: 0.972 } : undefined}
      transition={{
        ...SPRING_TACTILE,
        delay: state === 'idle' && !dimmed ? index * 0.04 : 0,
      }}
      aria-label={`Antwort ${letter}: ${text}`}
    >
      <span className="answer-badge" aria-hidden="true">
        {letter}
      </span>

      <span className="answer-label">{text}</span>

      {typeof audiencePercent === 'number' && !eliminated && (
        <span className="answer-pct-pill tabular">{audiencePercent} %</span>
      )}

      {pickedByNames && pickedByNames.length > 0 && (
        <span
          style={{
            display: 'inline-flex',
            gap: 5,
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            flexShrink: 0,
          }}
        >
          {pickedByNames.map((n) => (
            <span
              key={n}
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: '999px',
                background: 'rgba(7, 17, 34, 0.55)',
                color: '#FAF4E8',
                border: '1px solid rgba(250, 244, 232, 0.25)',
              }}
            >
              {n}
            </span>
          ))}
        </span>
      )}
    </motion.button>
  );
};
