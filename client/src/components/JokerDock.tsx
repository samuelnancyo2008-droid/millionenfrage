import React from 'react';
import { Phone, RefreshCw, Split, UserCheck, Users } from 'lucide-react';
import type { FourthJokerMode, JokerId } from '@millionenfrage/shared';

interface JokerDockProps {
  available: Record<JokerId, boolean>;
  showFourth: boolean;
  fourthJokerMode: FourthJokerMode;
  disabled?: boolean;
  onTrigger: (jokerId: JokerId) => void;
}

export const JokerDock: React.FC<JokerDockProps> = ({
  available,
  showFourth,
  fourthJokerMode,
  disabled = false,
  onTrigger,
}) => {
  const items: Array<{ id: JokerId; label: string; icon: React.ReactNode }> = [
    { id: 'fiftyFifty', label: '50:50', icon: <Split size={17} /> },
    { id: 'audience', label: 'Publikum', icon: <Users size={17} /> },
    { id: 'phone', label: 'Telefon', icon: <Phone size={17} /> },
  ];

  if (showFourth) {
    items.push({
      id: 'fourth',
      label: fourthJokerMode === 'swap' ? 'Tausch' : 'Zusatz',
      icon: fourthJokerMode === 'swap' ? <RefreshCw size={17} /> : <UserCheck size={17} />,
    });
  }

  return (
    <div className="joker-dock" role="group" aria-label="Joker">
      {items.map((item) => {
        const isAvailable = available[item.id];
        const isBlocked = !isAvailable || disabled;
        return (
          <button
            key={item.id}
            type="button"
            className={`joker-pill ${!isAvailable ? 'is-used' : disabled ? 'is-locked-out' : ''}`}
            disabled={isBlocked}
            onClick={() => onTrigger(item.id)}
            title={item.label}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};
