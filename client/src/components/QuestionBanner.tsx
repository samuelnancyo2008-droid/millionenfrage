import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { CATEGORY_META, type CategoryId } from '@millionenfrage/shared';
import { questionZoomVariants } from '../motion/motion';

interface QuestionBannerProps {
  questionKey: string;
  questionNumber: number;
  totalQuestions?: number;
  category: CategoryId;
  prompt: string;
  badgeText?: string;
}

export const QuestionBanner: React.FC<QuestionBannerProps> = ({
  questionKey,
  questionNumber,
  totalQuestions = 15,
  category,
  prompt,
  badgeText,
}) => {
  const meta = CATEGORY_META[category] ?? CATEGORY_META.alltag_sprache;

  return (
    <AnimatePresence mode="wait">
      <motion.section
        key={questionKey}
        className="question-stage"
        variants={questionZoomVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
        <div className="question-meta-row">
          <span className="tabular">
            Frage {questionNumber} / {totalQuestions}
          </span>
          <span className="question-meta-sep" aria-hidden="true" />
          <span style={{ color: 'var(--cream-200)' }}>{meta.shortLabel}</span>
          {badgeText && (
            <>
              <span className="question-meta-sep" aria-hidden="true" />
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--coral-300)' }}>
                <Sparkles size={13} />
                {badgeText}
              </span>
            </>
          )}
        </div>
        <h2 className="question-text">{prompt}</h2>
      </motion.section>
    </AnimatePresence>
  );
};
