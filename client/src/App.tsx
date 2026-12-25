import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BarChart3, Loader2, Settings, Volume2, VolumeX } from 'lucide-react';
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
  type SavedMpSession,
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
export type MpConnectionState = 'connected' | 'reconnecting' | 'offline';

function stripRoomQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      const next = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState({}, '', next);
    }
  } catch {
    // Ignore history API issues
  }
}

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
  const [mpWakingUp, setMpWakingUp] = useState(false);
  const [mpStarting, setMpStarting] = useState(false);
  const [mpConnectionState, setMpConnectionState] = useState<MpConnectionState>('connected');

  const [inviteRoomCode, setInviteRoomCode] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });

  const myPlayerIdRef = useRef<string | null>(null);
  const mpSessionRef = useRef<SavedMpSession | null>(null);
  const mpRequestIdRef = useRef(0);
  const reconnectInFlightRef = useRef(false);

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

  const clearMpState = useCallback(
    (reason?: string) => {
      mpSessionRef.current = null;
      myPlayerIdRef.current = null;
      reconnectInFlightRef.current = false;
      saveMpSession(null);
      setMpRoom(null);
      setMyPlayerId(null);
      setPrivateJoker(null);
      setMpConnectionState('connected');
      if (reason) setMpError(reason);
      exitToHome();
    },
    [exitToHome],
  );

  const attemptReconnect = useCallback(
    (session: SavedMpSession, silentIfExpired = false) => {
      if (reconnectInFlightRef.current) return;
      reconnectInFlightRef.current = true;
      setMpConnectionState('reconnecting');

      const socket = getSocket();
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reconnectInFlightRef.current = false;
        if (mpSessionRef.current) {
          setMpConnectionState('reconnecting');
        }
      }, 15_000);

      socket.emit(
        'room:reconnect',
        { roomCode: session.roomCode, sessionToken: session.sessionToken },
        (ack) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reconnectInFlightRef.current = false;

          if (ack.ok && ack.room && ack.playerId && ack.sessionToken && ack.roomCode) {
            const refreshed: SavedMpSession = {
              roomCode: ack.roomCode,
              playerId: ack.playerId,
              sessionToken: ack.sessionToken,
              savedAt: Date.now(),
            };
            mpSessionRef.current = refreshed;
            myPlayerIdRef.current = ack.playerId;
            saveMpSession(refreshed);
            setMyPlayerId(ack.playerId);
            setMpRoom(ack.room);
            setMpError(null);
            setMpConnectionState('connected');
            setScreen(ack.room.phase === 'lobby' ? 'mp_lobby' : 'mp_game');
          } else {
            clearMpState(silentIfExpired ? undefined : ack.error);
          }
        },
      );
    },
    [clearMpState],
  );

  const bindSocketEvents = useCallback(
    (socket: TypedClientSocket) => {
      socket.off('room:state');
      socket.off('room:privateJoker');
      socket.off('room:closed');
      socket.off('connect');
      socket.off('disconnect');
      socket.off('connect_error');

      socket.on('connect', () => {
        const activeSession = mpSessionRef.current;
        if (activeSession) {
          // Always re-sync socketMembership & latest room state after any transport reconnect
          attemptReconnect(activeSession, false);
        } else {
          setMpConnectionState('connected');
        }
      });

      socket.on('disconnect', () => {
        if (mpSessionRef.current) {
          setMpConnectionState('reconnecting');
        }
      });

      socket.on('connect_error', () => {
        if (mpSessionRef.current) {
          setMpConnectionState(
            typeof navigator !== 'undefined' && navigator.onLine === false
              ? 'offline'
              : 'reconnecting',
          );
        }
      });

      socket.on('room:state', (room) => {
        // Guard against any early/stale room:state before playerId is established
        const currentPlayerId = myPlayerIdRef.current;
        if (!currentPlayerId) return;
        if (!room.players.some((p) => p.playerId === currentPlayerId)) return;

        setMpRoom(room);
        setMpConnectionState('connected');
        setMpError(null);
        setScreen(room.phase === 'lobby' ? 'mp_lobby' : 'mp_game');
      });

      socket.on('room:privateJoker', (priv) => {
        setPrivateJoker(priv);
      });

      socket.on('room:closed', ({ reason }) => {
        clearMpState(reason);
      });
    },
    [attemptReconnect, clearMpState],
  );

  // Restore saved multiplayer session on mount unless URL invites into a different room
  useEffect(() => {
    const saved = loadMpSession();
    if (!saved) return;
    if (inviteRoomCode && saved.roomCode !== inviteRoomCode) {
      saveMpSession(null);
      return;
    }
    mpSessionRef.current = saved;
    myPlayerIdRef.current = saved.playerId;
    const socket = getSocket();
    bindSocketEvents(socket);
    attemptReconnect(saved, true);
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-reconnect immediately when returning from WhatsApp / lock screen / network switch
  useEffect(() => {
    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const activeSession = mpSessionRef.current;
      if (!activeSession) return;
      const socket = getSocket();
      bindSocketEvents(socket);
      attemptReconnect(activeSession, false);
    };

    const handleOffline = () => {
      if (mpSessionRef.current) {
        setMpConnectionState('offline');
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);
    window.addEventListener('offline', handleOffline);
    return () => {
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
      window.removeEventListener('offline', handleOffline);
    };
  }, [attemptReconnect, bindSocketEvents]);

  const handleCreateRoom = () => {
    const reqId = ++mpRequestIdRef.current;
    setMpBusy(true);
    setMpWakingUp(false);
    setMpError(null);
    const socket = getSocket();
    bindSocketEvents(socket);

    const wakeHintTimer = setTimeout(() => {
      if (mpRequestIdRef.current === reqId) {
        setMpWakingUp(true);
      }
    }, 3_500);

    const timeout = setTimeout(() => {
      if (mpRequestIdRef.current !== reqId) return;
      mpRequestIdRef.current += 1;
      setMpBusy(false);
      setMpWakingUp(false);
      setMpError('Server antwortet gerade nicht. Bitte tippe noch einmal auf „Lobby erstellen“.');
    }, 25_000);

    socket.emit(
      'room:create',
      {
        name: profile.name,
        avatar: profile.avatar,
        settings: { fourthJokerMode: profile.settings.defaultFourthJoker },
      },
      (ack) => {
        clearTimeout(wakeHintTimer);
        clearTimeout(timeout);
        if (mpRequestIdRef.current !== reqId) return;
        setMpBusy(false);
        setMpWakingUp(false);

        if (!ack.ok || !ack.room || !ack.playerId || !ack.sessionToken || !ack.roomCode) {
          setMpError(ack.error ?? 'Lobby konnte nicht erstellt werden.');
          return;
        }
        const session: SavedMpSession = {
          roomCode: ack.roomCode,
          playerId: ack.playerId,
          sessionToken: ack.sessionToken,
          savedAt: Date.now(),
        };
        mpSessionRef.current = session;
        myPlayerIdRef.current = ack.playerId;
        saveMpSession(session);
        setMyPlayerId(ack.playerId);
        setMpRoom(ack.room);
        setPrivateJoker(null);
        setMpConnectionState('connected');
        setInviteRoomCode('');
        stripRoomQueryParam();
        setScreen('mp_lobby');
      },
    );
  };

  const handleJoinRoom = (code: string, customName?: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (cleanCode.length < 4) return;

    let effectiveName = profile.name;
    const trimmedCustom = customName?.trim();
    if (trimmedCustom && trimmedCustom !== profile.name) {
      effectiveName = trimmedCustom.slice(0, 20);
      handleUpdateProfile({ ...profile, name: effectiveName });
    }

    const reqId = ++mpRequestIdRef.current;
    setMpBusy(true);
    setMpWakingUp(false);
    setMpError(null);
    const socket = getSocket();
    bindSocketEvents(socket);

    const wakeHintTimer = setTimeout(() => {
      if (mpRequestIdRef.current === reqId) {
        setMpWakingUp(true);
      }
    }, 3_500);

    const timeout = setTimeout(() => {
      if (mpRequestIdRef.current !== reqId) return;
      mpRequestIdRef.current += 1;
      setMpBusy(false);
      setMpWakingUp(false);
      setMpError('Server antwortet gerade nicht. Bitte versuche den Beitritt noch einmal.');
    }, 25_000);

    socket.emit(
      'room:join',
      { roomCode: cleanCode, name: effectiveName, avatar: profile.avatar },
      (ack) => {
        clearTimeout(wakeHintTimer);
        clearTimeout(timeout);
        if (mpRequestIdRef.current !== reqId) return;
        setMpBusy(false);
        setMpWakingUp(false);

        if (!ack.ok || !ack.room || !ack.playerId || !ack.sessionToken || !ack.roomCode) {
          setMpError(ack.error ?? 'Beitritt fehlgeschlagen.');
          return;
        }
        const session: SavedMpSession = {
          roomCode: ack.roomCode,
          playerId: ack.playerId,
          sessionToken: ack.sessionToken,
          savedAt: Date.now(),
        };
        mpSessionRef.current = session;
        myPlayerIdRef.current = ack.playerId;
        saveMpSession(session);
        setMyPlayerId(ack.playerId);
        setMpRoom(ack.room);
        setPrivateJoker(null);
        setMpConnectionState('connected');
        setInviteRoomCode('');
        stripRoomQueryParam();
        setScreen(ack.room.phase === 'lobby' ? 'mp_lobby' : 'mp_game');
      },
    );
  };

  const handleDismissInvite = () => {
    setInviteRoomCode('');
    stripRoomQueryParam();
  };

  const handleUpdateRoomSettings = (partial: Partial<MultiplayerRoomSettings>) => {
    getSocket().emit('room:updateSettings', { settings: partial }, (res) => {
      if (!res.ok && res.error) {
        setMpError(res.error);
        if (res.error.includes('Lobby') && mpSessionRef.current) {
          attemptReconnect(mpSessionRef.current, false);
        }
      }
    });
  };

  const handleStartMpGame = () => {
    setMpStarting(true);
    setMpError(null);
    const timeout = setTimeout(() => {
      setMpStarting(false);
      setMpError('Start dauert zu lange – Verbindung wird geprüft…');
      if (mpSessionRef.current) attemptReconnect(mpSessionRef.current, false);
    }, 15_000);

    getSocket().emit('room:start', (res) => {
      clearTimeout(timeout);
      setMpStarting(false);
      if (!res.ok && res.error) {
        setMpError(res.error);
        if (res.error.includes('Nicht in einer Lobby') && mpSessionRef.current) {
          attemptReconnect(mpSessionRef.current, false);
        }
      }
    });
  };

  const handleMpLockAnswer = (
    answerIndex: AnswerIndex,
  ): Promise<{ ok: boolean; error?: string }> => {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        setMpError('Antwort konnte nicht gesendet werden – Verbindung wird wiederhergestellt…');
        if (mpSessionRef.current) attemptReconnect(mpSessionRef.current, false);
        resolve({ ok: false, error: 'Zeitüberschreitung beim Senden.' });
      }, 8_000);

      getSocket().emit('room:lockAnswer', { answerIndex }, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!res?.ok) {
          const msg = res?.error ?? 'Antwort konnte nicht eingeloggt werden.';
          setMpError(msg);
          if (msg.includes('Nicht in einer Lobby') && mpSessionRef.current) {
            attemptReconnect(mpSessionRef.current, false);
          }
          resolve({ ok: false, error: msg });
        } else {
          setMpError(null);
          resolve({ ok: true });
        }
      });
    });
  };

  const handleMpUseJoker = (
    jokerId: JokerId,
    expertId?: PhoneExpertId,
  ): Promise<PrivateJokerState | null> => {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        setMpError('Joker-Anfrage verzögert – Verbindung wird geprüft…');
        if (mpSessionRef.current) attemptReconnect(mpSessionRef.current, false);
        resolve(null);
      }, 8_000);

      getSocket().emit('room:useJoker', { jokerId, expertId }, (ack) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ack.ok && ack.privateState) {
          setPrivateJoker(ack.privateState);
          setMpError(null);
          resolve(ack.privateState);
        } else {
          if (ack.error) {
            setMpError(ack.error);
            if (ack.error.includes('Nicht in einer Lobby') && mpSessionRef.current) {
              attemptReconnect(mpSessionRef.current, false);
            }
          }
          resolve(null);
        }
      });
    });
  };

  const handleMpNextQuestion = () => {
    getSocket().emit('room:nextQuestion', (res) => {
      if (res && !res.ok && res.error) {
        setMpError(res.error);
        if (res.error.includes('Nicht in einer Lobby') && mpSessionRef.current) {
          attemptReconnect(mpSessionRef.current, false);
        }
      }
    });
  };

  const handleMpPlayAgain = () => {
    getSocket().emit('room:playAgain', (res) => {
      if (res && !res.ok && res.error) {
        setMpError(res.error);
        if (res.error.includes('Nicht in einer Lobby') && mpSessionRef.current) {
          attemptReconnect(mpSessionRef.current, false);
        }
      }
    });
  };

  const handleMpLeave = () => {
    getSocket().emit('room:leave');
    clearMpState();
  };

  const handlePodiumReached = useCallback(
    (won: boolean, correctCount: number) => {
      const updated = recordMultiplayerFinish(profile, won, correctCount);
      setProfile(updated);
    },
    [profile],
  );

  const isMissingMpState =
    (screen === 'mp_lobby' || screen === 'mp_game') && (!mpRoom || !myPlayerId);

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
            <span
              style={{
                fontWeight: 700,
                fontSize: '0.92rem',
                maxWidth: 110,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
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
              mpWakingUp={mpWakingUp}
              inviteRoomCode={inviteRoomCode}
              onStartSolo={startSolo}
              onStartAiSolo={(v, topic) => void startAiSolo(v, topic)}
              onValidateAndSaveKey={handleValidateAndSaveGeminiKey}
              onOpenSettings={() => setSettingsOpen(true)}
              onCreateRoom={handleCreateRoom}
              onJoinRoom={handleJoinRoom}
              onDismissInvite={handleDismissInvite}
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
              connectionState={mpConnectionState}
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
              connectionState={mpConnectionState}
              mpError={mpError}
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

        {isMissingMpState && (
          <motion.div
            key="screen-mp-fallback"
            className="screen-stage-wrap"
            variants={stageZoomVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <main className="home-container" style={{ maxWidth: 520, alignItems: 'center' }}>
              <div
                className="editorial-card editorial-card-coral"
                style={{
                  width: '100%',
                  padding: '28px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 16,
                  textAlign: 'center',
                }}
              >
                <Loader2 size={28} color="#FF6B57" className="spin" />
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: '1.25rem', color: 'var(--cream-50)' }}>
                  Verbinde mit der Show-Lobby…
                </div>
                <button type="button" className="btn-ghost" onClick={handleMpLeave}>
                  Zur Startseite
                </button>
              </div>
            </main>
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
