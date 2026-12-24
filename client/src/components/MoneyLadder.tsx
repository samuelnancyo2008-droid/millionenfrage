import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck, Trophy, X } from 'lucide-react';
import {
  MONEY_LADDER,
  isSafetyTier,
  type SoloVariant,
  type TierLevel,
} from '@millionenfrage/shared';
import { modalZoomVariants, SPRING_ZOOM } from '../motion/motion';

interface MoneyLadderProps {
  currentTier: TierLevel;
  completedTiers: number;
  variant: SoloVariant;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const LadderContent: React.FC<{
  currentTier: TierLevel;
  completedTiers: number;
  variant: SoloVariant;
  layoutScope: string;
  onClose?: () => void;
}> = ({ currentTier, completedTiers, variant, layoutScope, onClose }) => {
  const reversed = [...MONEY_LADDER].reverse();

  return (
    <div className="ladder-rail" aria-label="Gewinnleiter">
      <div className="ladder-header">
        <span className="ladder-title">Stufen</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="ladder-badge">
            {variant === 'risk' ? 'Risiko' : 'Klassisch'}
          </span>
          {onClose && (
            <button
              type="button"
              className="icon-btn"
              style={{ height: 34, minWidth: 34, padding: 0 }}
              onClick={onClose}
              aria-label="Schließen"
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {reversed.map((step) => {
        const isCurrent = step.tier === currentTier && completedTiers < 15;
        const isCompleted = step.tier <= completedTiers;
        const isSafe = isSafetyTier(step.tier, variant);
        const isMillion = step.tier === 15;

        const cls = [
          'ladder-row',
          isSafe ? 'is-safety' : '',
          isMillion ? 'is-million' : '',
          isCompleted ? 'is-completed' : '',
          isCurrent ? 'is-current' : '',
        ]
          .filter(Boolean)
          .join(' ');

        return (
          <div key={step.tier} className={cls}>
            {isCurrent && (
              <motion.div
                layoutId={`activeLadder_${layoutScope}`}
                className="ladder-row-bg"
                transition={SPRING_ZOOM}
              />
            )}
            <span className="ladder-step-num tabular">{step.tier}</span>
            <span className="tabular">{step.label}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}>
              {isMillion ? (
                <Trophy size={14} />
              ) : isSafe ? (
                <ShieldCheck size={14} />
              ) : null}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export const MoneyLadder: React.FC<MoneyLadderProps> = ({
  currentTier,
  completedTiers,
  variant,
  mobileOpen = false,
  onCloseMobile,
}) => {
  return (
    <>
      <aside className="ladder-rail-desktop">
        <LadderContent
          currentTier={currentTier}
          completedTiers={completedTiers}
          variant={variant}
          layoutScope="desktop"
        />
      </aside>

      <AnimatePresence>
        {mobileOpen && onCloseMobile && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onCloseMobile}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              style={{ width: 'min(360px, 100%)' }}
              variants={modalZoomVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              onClick={(e) => e.stopPropagation()}
            >
              <LadderContent
                currentTier={currentTier}
                completedTiers={completedTiers}
                variant={variant}
                layoutScope="mobile"
                onClose={onCloseMobile}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
