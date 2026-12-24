import React from 'react';
import {
  Bolt,
  Compass,
  Crown,
  Flame,
  Gem,
  Shield,
  Sparkles,
  Star,
} from 'lucide-react';
import type { AvatarId } from '@millionenfrage/shared';

export const AVATAR_OPTIONS: readonly { id: AvatarId; label: string }[] = [
  { id: 'crown', label: 'Krone' },
  { id: 'diamond', label: 'Diamant' },
  { id: 'star', label: 'Stern' },
  { id: 'shield', label: 'Schild' },
  { id: 'flame', label: 'Flamme' },
  { id: 'compass', label: 'Kompass' },
  { id: 'owl', label: 'Weisheit' },
  { id: 'bolt', label: 'Blitz' },
];

/** Minimalist Editorial Navy · Cream · Coral Geometric Mark */
export const BroadcastEmblem: React.FC<{ size?: number }> = ({ size = 56 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 80 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect x="4" y="4" width="72" height="72" rx="22" fill="#10213E" stroke="#FAF4E8" strokeOpacity="0.22" strokeWidth="2" />
    <circle cx="40" cy="40" r="26" stroke="#FAF4E8" strokeOpacity="0.16" strokeWidth="1.5" />
    <path
      d="M25 50V31L40 43.5L55 31V50"
      stroke="#FAF4E8"
      strokeWidth="4.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="40" cy="24.5" r="4.5" fill="#FF6B57" />
  </svg>
);

export const PlayerAvatar: React.FC<{
  avatar: AvatarId;
  size?: 'sm' | 'lg';
}> = ({ avatar, size = 'sm' }) => {
  const iconSize = size === 'lg' ? 24 : 17;

  const renderIcon = () => {
    switch (avatar) {
      case 'crown':
        return <Crown size={iconSize} />;
      case 'diamond':
        return <Gem size={iconSize} />;
      case 'star':
        return <Star size={iconSize} />;
      case 'shield':
        return <Shield size={iconSize} />;
      case 'flame':
        return <Flame size={iconSize} />;
      case 'compass':
        return <Compass size={iconSize} />;
      case 'owl':
        return <Sparkles size={iconSize} />;
      case 'bolt':
        return <Bolt size={iconSize} />;
    }
  };

  return (
    <span className={`avatar-circle ${size === 'lg' ? 'avatar-circle-lg' : ''}`} aria-hidden="true">
      {renderIcon()}
    </span>
  );
};
