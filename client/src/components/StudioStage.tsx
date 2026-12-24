import React from 'react';
import type { LightingEra } from '@millionenfrage/shared';

interface StudioStageProps {
  era: LightingEra;
  isLockedSuspense?: boolean;
  children: React.ReactNode;
}

export const StudioStage: React.FC<StudioStageProps> = ({
  era,
  isLockedSuspense = false,
  children,
}) => {
  return (
    <div
      className={`studio-shell ${isLockedSuspense ? 'is-locked-suspense' : ''}`}
      data-era={era}
    >
      <div className="studio-backdrop" aria-hidden="true">
        <div className="studio-ambient-dome" />
        <div className="studio-orbit" />
        <div className="studio-vignette" />
      </div>
      <div className="studio-content">{children}</div>
    </div>
  );
};
