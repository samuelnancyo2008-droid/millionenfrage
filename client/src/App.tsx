import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BarChart3, Settings, Volume2, VolumeX } from 'lucide-react';
import {
  createSoloGame,
  drawQuestionRun,
  type AnswerIndex,
  type JokerId,
  type LightingEra,
  type MultiplayerRoomSettings,
  type MultiplayerRoomView,
  type PhoneExpertId,
  type PrivateJokerState,
  type QuizQuestion,
  type SoloGameState,
  type SoloVariant,
  type TierLevel,
} from '@millionenfrage/shared';
import { soundEngine } from './audio/soundEngine';
import { BroadcastEmblem, PlayerAvatar } from './components/Emblem';
import { HomeScreen } from './components/HomeScreen';
import { MultiplayerGameView } from './components/MultiplayerGameView';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { SettingsModal } from './components/SettingsModal';
import { SoloGameView } from './components/SoloGameView';
import { StatsModal } from './components/StatsModal';
import { StudioStage } from './components/StudioStage';
import { stageZoomVariants } from './motion/motion';
import {
  getSocket,
  loadMpSession,
  saveMpSession,
  type TypedClientSocket,
} from './multiplayer/socketClient';
import {
  clearLocalGeminiKey,
  loadLocalGeminiKey,
  saveLocalGeminiKey,
} from './storage/aiKeyStore';
import {
  loadProfile,
  recordMultiplayerFinish,
  recordSoloRun,
  saveProfile,
  type PlayerProfileData,
  type SoloRunSummaryInput,
} from './storage/profileStore';

type ActiveScreen = 'home' | 'solo' | 'mp_lobby' | 'mp_game';

export const App: React.FC = () => {
  const [profile, setProfile] = useState<PlayerProfileData>(() => loadProfile());
  const [screen, setScreen] = useState<ActiveScreen>('home');
  const [era, setEra] = useState<LightingEra>('opening');
  const [isLockedSuspense, setIsLockedSuspense] = useState(false);

  const [statsOpen, setStatsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [soloInitial, setSoloInitial] = useState<SoloGameState | null>(null);
  const [lastSoloVariant, setLastSoloVariant] = useState<SoloVariant>('classic');

  const [aiEnabled, setAiEnabled] = useState(false);
  const [localGeminiKey, setLocalGeminiKey] = useState<string>(() => loadLocalGeminiKey());
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [mpRoom, setMpRoom] = useState<MultiplayerRoomView | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [privateJoker, setPrivateJoker] = useState<PrivateJokerState | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpBusy, setMpBusy] = useState(false);
  const [mpStarting, setMpStarting] = useState(false);

  const [initialRoomCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  useEffect(() => {
    soundEngine.setMuted(profile.settings.muted);
    soundEngine.setHapticsEnabled(profile.settings.haptics);
  }, [profile.settings.muted, profile.settings.haptics]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.aiEnabled === 'boolean') {
          setAiEnabled(data.aiEnabled);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleUpdateProfile = useCallback((next: PlayerProfileData) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const toggleMute = () => {
    handleUpdateProfile({
      ...profile,
      settings: {
        ...profile.settings,
        muted: !profile.settings.muted,
      },
    });
  };

  const handleEraChange = useCallback((nextEra: LightingEra, locked: boolean) => {
    setEra(nextEra);
    setIsLockedSuspense(locked);
  }, []);

  const startSolo = useCallback(
    (variant: SoloVariant) => {
      const seen = new Set(profile.seenQuestionIds);
      const drawn = drawQuestionRun(seen);
      const state = createSoloGame(
        drawn.questions,
        variant,
        profile.settings.defaultFourthJoker,
        drawn.swapPool,
      );
      setLastSoloVariant(variant);
      setSoloInitial(state);
      setScreen('solo');
      setEra('opening');
      setIsLockedSuspense(false);
    },
    [profile.seenQuestionIds, profile.settings.defaultFourthJoker],
  );

  const handleValidateAndSaveGeminiKey = useCallback(
    async (rawKey: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = rawKey.trim();
      if (!trimmed) {
        return { ok: false, error: 'Bitte gib deinen Gemini API-Key ein.' };
      }
      try {
        const res = await fetch('/api/ai/validate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Gemini-Api-Key': trimmed,
          },
        });
        const data = (await res.json()) as { ok: boolean; error?: string };
        if (!res.ok || !data.ok) {
          return { ok: false, error: data.error || 'Key konnte nicht bestätigt werden.' };
        }
        saveLocalGeminiKey(trimmed);
        setLocalGeminiKey(trimmed);
        setAiError(null);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Server zur Key-Prüfung nicht erreichbar.' };
      }
    },
    [],
  );

  const handleClearGeminiKey = useCallback(() => {
    clearLocalGeminiKey();
    setLocalGeminiKey('');
    setAiError(null);
  }, []);

  const startAiSolo = useCallback(
    async (variant: SoloVariant, topic: string) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (!aiEnabled && localGeminiKey) {
          headers['X-Gemini-Api-Key'] = localGeminiKey;
        }
        const res = await fetch('/api/ai/questions', {
          method: 'POST',
          headers,
          body: JSON.stringify({ topic }),
        });
        const data = (await res.json()) as {
          ok: boolean;
          title?: string;
          questions?: QuizQuestion[];
          swapPool?: Partial<Record<TierLevel, QuizQuestion[]>>;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.questions) {
          throw new Error(data.error || 'KI-Sendung konnte nicht erstellt werden.');
        }
        const state = createSoloGame(
          data.questions,
          variant,
          profile.settings.defaultFourthJoker,
          data.swapPool ?? {},
          data.title ?? 'KI-Spezial',
        );
        setLastSoloVariant(variant);
        setSoloInitial(state);
        setScreen('solo');
        setEra('opening');
        setIsLockedSuspense(false);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'KI-Server nicht erreichbar.');
      } finally {
        setAiLoading(false);
      }
    },
    [aiEnabled, localGeminiKey, profile.settings.defaultFourthJoker],
  );

  const handleSoloComplete = useCallback(
    (summary: SoloRunSummaryInput): string[] => {
      const { updated, newlyUnlocked } = recordSoloRun(profile, summary);
      setProfile(updated);
      return newlyUnlocked;
    },
    [profile],
  );

  const exitToHome = useCallback(() => {
    soundEngine.stopStudioBed();
    setEra('opening');
    setIsLockedSuspense(false);
    setScreen('home');
  }, []);

  const bindSocketEvents = useCallback((socket: TypedClientSocket) => {
    socket.off('room:state');
    socket.off('room:privateJoker');
    socket.off('room:closed');

    socket.on('room:state', (room) => {
      setMpRoom(room);
      setScreen(room.phase === 'lobby' ? 'mp_lobby' : 'mp_game');
    });

    socket.on('room:privateJoker', (priv) => {
      setPrivateJoker(priv);
    });

    socket.on('room:closed', ({ reason }) => {
      saveMpSession(null);
      setMpRoom(null);
      setMyPlayerId(null);
      setPrivateJoker(null);
      setMpError(reason);
      setScreen('home');
      setEra('opening');
    });
  }, []);

  useEffect(() => {
    const saved = loadMpSession();
    if (!saved) return;
    const socket = getSocket();
    bindSocketEvents(socket);
    socket.emit(
      'room:reconnect',
      { roomCode: saved.roomCode, sessionToken: saved.sessionToken },
      (ack) => {
        if (ack.ok && ack.room && ack.playerId) {
          setMyPlayerId(ack.playerId);
          setMpRoom(ack.room);
          setScreen(ack.room.phase === 'lobby' ? 'mp_lobby' : 'mp_game');
        } else {
          saveMpSession(null);
        }
      },
    );
  }, [bindSocketEvents]);

  const handleCreateRoom = () => {
    setMpBusy(true);
    setMpError(null);
    const socket = getSocket();
    bindSocketEvents(socket);

    const timeout = setTimeout(() => {
      setMpBusy(false);
      setMpError('Server nicht erreichbar.');
    }, 6000);

    socket.emit(
      'room:create',
      {
        name: profile.name,
        avatar: profile.avatar,
        settings: { fourthJokerMode: profile.settings.defaultFourthJoker },
      },
      (ack) => {
        clearTimeout(timeout);
        setMpBusy(false);
        if (!ack.ok || !ack.room || !ack.playerId || !ack.sessionToken || !ack.roomCode) {
          setMpError(ack.error ?? 'Lobby fehlgeschlagen.');
          return;
        }
        saveMpSession({
          roomCode: ack.roomCode,
          playerId: ack.playerId,
          sessionToken: ack.sessionToken,
        });
        setMyPlayerId(ack.playerId);
        setMpRoom(ack.room);
        setPrivateJoker(null);
        setScreen('mp_lobby');
      },
    );
  };

  const handleJoinRoom = (code: string) => {
    setMpBusy(true);
    setMpError(null);
    const socket = getSocket();
    bindSocketEvents(socket);

    const timeout = setTimeout(() => {
      setMpBusy(false);
      setMpError('Server nicht erreichbar.');
    }, 6000);

    socket.emit(
      'room:join',
      { roomCode: code, name: profile.name, avatar: profile.avatar },
      (ack) => {
        clearTimeout(timeout);
        setMpBusy(false);
        if (!ack.ok || !ack.room || !ack.playerId || !ack.sessionToken || !ack.roomCode) {
          setMpError(ack.error ?? 'Beitritt fehlgeschlagen.');
          return;
        }
        saveMpSession({
          roomCode: ack.roomCode,
          playerId: ack.playerId,
          sessionToken: ack.sessionToken,
        });
        setMyPlayerId(ack.playerId);
        setMpRoom(ack.room);
        setPrivateJoker(null);
        setScreen('mp_lobby');
      },
    );
  };

  const handleUpdateRoomSettings = (partial: Partial<MultiplayerRoomSettings>) => {
    getSocket().emit('room:updateSettings', { settings: partial }, (res) => {
      if (!res.ok && res.error) setMpError(res.error);
    });
  };

  const handleStartMpGame = () => {
    setMpStarting(true);
    setMpError(null);
    getSocket().emit('room:start', (res) => {
      setMpStarting(false);
      if (!res.ok && res.error) setMpError(res.error);
    });
  };

  const handleMpLockAnswer = (answerIndex: AnswerIndex) => {
    getSocket().emit('room:lockAnswer', { answerIndex });
  };

  const handleMpUseJoker = (
    jokerId: JokerId,
    expertId?: PhoneExpertId,
  ): Promise<PrivateJokerState | null> => {
    return new Promise((resolve) => {
      getSocket().emit('room:useJoker', { jokerId, expertId }, (ack) => {
        if (ack.ok && ack.privateState) {
          setPrivateJoker(ack.privateState);
          resolve(ack.privateState);
        } else {
          resolve(null);
        }
      });
    });
  };

  const handleMpNextQuestion = () => {
    getSocket().emit('room:nextQuestion');
  };

  const handleMpPlayAgain = () => {
    getSocket().emit('room:playAgain');
  };

  const handleMpLeave = () => {
    getSocket().emit('room:leave');
    saveMpSession(null);
    setMpRoom(null);
    setMyPlayerId(null);
    setPrivateJoker(null);
    exitToHome();
  };

  const handlePodiumReached = useCallback(
    (won: boolean, correctCount: number) => {
      const updated = recordMultiplayerFinish(profile, won, correctCount);
      setProfile(updated);
    },
    [profile],
  );

  return (
    <StudioStage era={era} isLockedSuspense={isLockedSuspense}>
      <header className="top-bar">
        <button
          type="button"
          className="brand-mini"
          onClick={() => {
            if (screen === 'mp_lobby' || screen === 'mp_game') {
              handleMpLeave();
            } else {
              exitToHome();
            }
          }}
          title="Startseite"
        >
          <BroadcastEmblem size={38} />
          <span className="brand-mini-title">MILLIONENFRAGE</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="profile-pill"
            onClick={() => setSettingsOpen(true)}
            title="Profil"
          >
            <PlayerAvatar avatar={profile.avatar} />
            <span style={{ fontWeight: 700, fontSize: '0.92rem', maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {profile.name}
            </span>
          </button>

          <button
            type="button"
            className="icon-btn"
            style={{ padding: 0 }}
            onClick={toggleMute}
            aria-label={profile.settings.muted ? 'Ton an' : 'Ton aus'}
            title={profile.settings.muted ? 'Ton an' : 'Ton aus'}
          >
            {profile.settings.muted ? <VolumeX size={19} color="#FF6B57" /> : <Volume2 size={19} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            style={{ padding: 0 }}
            onClick={() => setStatsOpen(true)}
            aria-label="Statistiken"
            title="Statistiken"
          >
            <BarChart3 size={19} />
          </button>

          <button
            type="button"
            className="icon-btn"
            style={{ padding: 0 }}
            onClick={() => setSettingsOpen(true)}
            aria-label="Einstellungen"
            title="Einstellungen"
          >
            <Settings size={19} />
          </button>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {screen === 'home' && (
          <motion.div
            key="screen-home"
            className="screen-stage-wrap"
            variants={stageZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <HomeScreen
              profile={profile}
              aiEnabled={aiEnabled}
              hasLocalGeminiKey={Boolean(localGeminiKey)}
              aiLoading={aiLoading}
              aiError={aiError}
              mpError={mpError}
              mpBusy={mpBusy}
              initialRoomCode={initialRoomCode}
              onStartSolo={startSolo}
              onStartAiSolo={(v, topic) => void startAiSolo(v, topic)}
              onValidateAndSaveKey={handleValidateAndSaveGeminiKey}
              onOpenSettings={() => setSettingsOpen(true)}
              onCreateRoom={handleCreateRoom}
              onJoinRoom={handleJoinRoom}
              onOpenStats={() => setStatsOpen(true)}
            />
          </motion.div>
        )}

        {screen === 'solo' && soloInitial && (
          <motion.div
            key="screen-solo"
            className="screen-stage-wrap"
            variants={stageZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <SoloGameView
              initialState={soloInitial}
              fastMode={profile.settings.fastMode}
              onEraChange={handleEraChange}
              onRunComplete={handleSoloComplete}
              onPlayAgain={() => startSolo(lastSoloVariant)}
              onExitHome={exitToHome}
            />
          </motion.div>
        )}

        {screen === 'mp_lobby' && mpRoom && myPlayerId && (
          <motion.div
            key="screen-mp-lobby"
            className="screen-stage-wrap"
            variants={stageZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <MultiplayerLobby
              room={mpRoom}
              myPlayerId={myPlayerId}
              aiEnabled={aiEnabled}
              starting={mpStarting}
              error={mpError}
              onUpdateSettings={handleUpdateRoomSettings}
              onStart={handleStartMpGame}
              onLeave={handleMpLeave}
            />
          </motion.div>
        )}

        {screen === 'mp_game' && mpRoom && myPlayerId && (
          <motion.div
            key="screen-mp-game"
            className="screen-stage-wrap"
            variants={stageZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <MultiplayerGameView
              room={mpRoom}
              myPlayerId={myPlayerId}
              privateJoker={privateJoker}
              onEraChange={handleEraChange}
              onLockAnswer={handleMpLockAnswer}
              onUseJoker={handleMpUseJoker}
              onNextQuestion={handleMpNextQuestion}
              onPlayAgain={handleMpPlayAgain}
              onLeave={handleMpLeave}
              onPodiumReached={handlePodiumReached}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <StatsModal open={statsOpen} profile={profile} onClose={() => setStatsOpen(false)} />
      <SettingsModal
        open={settingsOpen}
        profile={profile}
        serverAiEnabled={aiEnabled}
        localGeminiKey={localGeminiKey}
        onValidateAndSaveKey={handleValidateAndSaveGeminiKey}
        onClearGeminiKey={handleClearGeminiKey}
        onUpdateProfile={handleUpdateProfile}
        onClose={() => setSettingsOpen(false)}
      />
    </StudioStage>
  );
};

export default App;
