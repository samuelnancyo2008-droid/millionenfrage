import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  calculateMultiplayerRoundScore,
  computeAudiencePoll,
  computeFiftyFifty,
  computeMultiplayerAwards,
  computePhoneCall,
  computeZusatzJoker,
  drawQuestionRun,
  toPublicQuestion,
  type AnswerIndex,
  type AudienceResult,
  type AvatarId,
  type ClientToServerEvents,
  type JokerId,
  type JokerUseAck,
  type MultiplayerAward,
  type MultiplayerPhase,
  type MultiplayerPlayerPublic,
  type MultiplayerRevealPayload,
  type MultiplayerRoomSettings,
  type MultiplayerRoomView,
  type PhoneExpertId,
  type PhoneResult,
  type PrivateJokerState,
  type QuizQuestion,
  type RoomJoinAck,
  type ServerToClientEvents,
  type TierLevel,
  type ZusatzResult,
} from '@millionenfrage/shared';
import { generateAiQuestionRun, isAiEnabled } from './aiQuestions.js';

const MAX_PLAYERS = 6;
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours
const LOBBY_DISCONNECT_GRACE_MS = 90_000; // 90s grace for mobile WhatsApp / app switching

interface InternalPlayer {
  playerId: string;
  sessionToken: string;
  socketId: string | null;
  name: string;
  avatar: AvatarId;
  isHost: boolean;
  connected: boolean;
  score: number;
  correctCount: number;
  streak: number;
  bestStreak: number;
  totalResponseMs: number;
  answeredCount: number;
  jokersLeft: Record<JokerId, boolean>;
  jokersUsedCount: number;
  // Per-question live state
  lockedAnswer: AnswerIndex | null;
  lockedResponseMs: number | null;
  lastRoundDelta: number;
  lastAnswerIndex: AnswerIndex | null;
  lastAnswerCorrect: boolean | null;
  // Private joker state for current question
  eliminatedIndices: AnswerIndex[];
  audienceResult: AudienceResult | null;
  phoneResult: PhoneResult | null;
  zusatzResult: ZusatzResult | null;
  swappedQuestion: QuizQuestion | null;
}

interface InternalRoom {
  roomCode: string;
  phase: MultiplayerPhase;
  settings: MultiplayerRoomSettings;
  players: Map<string, InternalPlayer>;
  questions: QuizQuestion[];
  swapPool: Partial<Record<TierLevel, QuizQuestion[]>>;
  questionIndex: number;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  timerHandle: ReturnType<typeof setTimeout> | null;
  reveal: MultiplayerRevealPayload | null;
  awards: MultiplayerAward[];
  aiPackActive: boolean;
  aiPackTitle?: string;
  lastActivityAt: number;
}

type TypedServer = Server<ClientToServerEvents, ServerToClientEvents>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketMembership = new Map<string, { roomCode: string; playerId: string }>();
  private readonly lobbyGraceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly cleanupInterval: ReturnType<typeof setInterval>;

  constructor(private readonly io: TypedServer) {
    this.cleanupInterval = setInterval(() => this.cleanupStaleRooms(), 60_000);
    this.cleanupInterval.unref();
  }

  public get activeRoomCount(): number {
    return this.rooms.size;
  }

  public dispose(): void {
    clearInterval(this.cleanupInterval);
    for (const timer of this.lobbyGraceTimers.values()) {
      clearTimeout(timer);
    }
    this.lobbyGraceTimers.clear();
    for (const room of this.rooms.values()) {
      if (room.timerHandle) clearTimeout(room.timerHandle);
    }
    this.rooms.clear();
    this.socketMembership.clear();
  }

  private clearLobbyGraceTimer(roomCode: string, playerId: string): void {
    const key = `${roomCode}:${playerId}`;
    const existing = this.lobbyGraceTimers.get(key);
    if (existing) {
      clearTimeout(existing);
      this.lobbyGraceTimers.delete(key);
    }
  }

  public attachSocket(socket: TypedSocket): void {
    socket.on('room:create', (payload, ack) => {
      try {
        const res = this.handleCreateRoom(socket, payload);
        ack(res);
      } catch (err) {
        ack({ ok: false, error: err instanceof Error ? err.message : 'Raum konnte nicht erstellt werden.' });
      }
    });

    socket.on('room:join', (payload, ack) => {
      try {
        const res = this.handleJoinRoom(socket, payload);
        ack(res);
      } catch (err) {
        ack({ ok: false, error: err instanceof Error ? err.message : 'Beitritt fehlgeschlagen.' });
      }
    });

    socket.on('room:reconnect', (payload, ack) => {
      try {
        const res = this.handleReconnect(socket, payload);
        ack(res);
      } catch (err) {
        ack({ ok: false, error: err instanceof Error ? err.message : 'Wiederverbindung fehlgeschlagen.' });
      }
    });

    socket.on('room:updateSettings', (payload, ack) => {
      const res = this.handleUpdateSettings(socket, payload.settings);
      ack?.(res);
    });

    socket.on('room:start', async (ack) => {
      const res = await this.handleStartGame(socket);
      ack?.(res);
    });

    socket.on('room:lockAnswer', (payload, ack) => {
      const res = this.handleLockAnswer(socket, payload.answerIndex);
      ack?.(res);
    });

    socket.on('room:useJoker', (payload, ack) => {
      const res = this.handleUseJoker(socket, payload.jokerId, payload.expertId);
      ack(res);
    });

    socket.on('room:nextQuestion', (ack) => {
      const res = this.handleNextQuestion(socket);
      ack?.(res);
    });

    socket.on('room:playAgain', (ack) => {
      const res = this.handlePlayAgain(socket);
      ack?.(res);
    });

    socket.on('room:leave', () => {
      this.handleLeave(socket, true);
    });

    socket.on('disconnect', () => {
      this.handleLeave(socket, false);
    });
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      let code = '';
      for (let i = 0; i < 6; i += 1) {
        const idx = crypto.randomInt(0, ROOM_CODE_ALPHABET.length);
        code += ROOM_CODE_ALPHABET[idx];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  private sanitizeName(name: string): string {
    const cleaned = String(name ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 20);
    return cleaned.length > 0 ? cleaned : 'Kandidat';
  }

  private createPlayer(
    socketId: string,
    name: string,
    avatar: AvatarId,
    isHost: boolean,
  ): InternalPlayer {
    return {
      playerId: crypto.randomUUID(),
      sessionToken: crypto.randomBytes(18).toString('hex'),
      socketId,
      name: this.sanitizeName(name),
      avatar,
      isHost,
      connected: true,
      score: 0,
      correctCount: 0,
      streak: 0,
      bestStreak: 0,
      totalResponseMs: 0,
      answeredCount: 0,
      jokersLeft: {
        fiftyFifty: true,
        audience: true,
        phone: true,
        fourth: true,
      },
      jokersUsedCount: 0,
      lockedAnswer: null,
      lockedResponseMs: null,
      lastRoundDelta: 0,
      lastAnswerIndex: null,
      lastAnswerCorrect: null,
      eliminatedIndices: [],
      audienceResult: null,
      phoneResult: null,
      zusatzResult: null,
      swappedQuestion: null,
    };
  }

  private handleCreateRoom(
    socket: TypedSocket,
    payload: { name: string; avatar: AvatarId; settings?: Partial<MultiplayerRoomSettings> },
  ): RoomJoinAck {
    this.detachSocketFromExisting(socket);

    const roomCode = this.generateRoomCode();
    const host = this.createPlayer(socket.id, payload.name, payload.avatar ?? 'crown', true);
    const settings: MultiplayerRoomSettings = {
      timerSeconds: payload.settings?.timerSeconds ?? 30,
      fourthJokerMode: payload.settings?.fourthJokerMode ?? 'zusatz',
      topicPrompt: (payload.settings?.topicPrompt ?? '').trim().slice(0, 120),
      useAiPack: Boolean(payload.settings?.useAiPack && isAiEnabled()),
    };

    const room: InternalRoom = {
      roomCode,
      phase: 'lobby',
      settings,
      players: new Map([[host.playerId, host]]),
      questions: [],
      swapPool: {},
      questionIndex: 0,
      questionStartedAt: null,
      questionEndsAt: null,
      timerHandle: null,
      reveal: null,
      awards: [],
      aiPackActive: false,
      lastActivityAt: Date.now(),
    };

    this.rooms.set(roomCode, room);
    this.socketMembership.set(socket.id, { roomCode, playerId: host.playerId });
    socket.join(roomCode);

    const view = this.serializeRoom(room);

    return {
      ok: true,
      roomCode,
      playerId: host.playerId,
      sessionToken: host.sessionToken,
      room: view,
    };
  }

  private handleJoinRoom(
    socket: TypedSocket,
    payload: { roomCode: string; name: string; avatar: AvatarId },
  ): RoomJoinAck {
    const code = String(payload.roomCode ?? '')
      .trim()
      .toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Raum-Code wurde nicht gefunden. Bitte prüfe die Eingabe.' };
    }
    if (room.phase !== 'lobby') {
      return { ok: false, error: 'Diese Show läuft bereits. Beitritt ist nur in der Lobby möglich.' };
    }
    if (room.players.size >= MAX_PLAYERS) {
      return { ok: false, error: `Die Lobby ist bereits voll (max. ${MAX_PLAYERS} Spieler).` };
    }

    this.detachSocketFromExisting(socket);

    const player = this.createPlayer(socket.id, payload.name, payload.avatar ?? 'diamond', false);
    room.players.set(player.playerId, player);
    room.lastActivityAt = Date.now();
    this.socketMembership.set(socket.id, { roomCode: code, playerId: player.playerId });
    socket.join(code);

    const view = this.serializeRoom(room);
    // Notify existing room members only; joining socket receives authoritative state atomically in ack
    socket.to(code).emit('room:state', view);

    return {
      ok: true,
      roomCode: code,
      playerId: player.playerId,
      sessionToken: player.sessionToken,
      room: view,
    };
  }

  private handleReconnect(
    socket: TypedSocket,
    payload: { roomCode: string; sessionToken: string },
  ): RoomJoinAck {
    const code = String(payload.roomCode ?? '')
      .trim()
      .toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'Die Show-Lobby existiert nicht mehr.' };
    }

    let matched: InternalPlayer | null = null;
    for (const p of room.players.values()) {
      if (p.sessionToken === payload.sessionToken) {
        matched = p;
        break;
      }
    }
    if (!matched) {
      return { ok: false, error: 'Sitzung konnte nicht wiederhergestellt werden.' };
    }

    if (matched.socketId && matched.socketId !== socket.id) {
      this.socketMembership.delete(matched.socketId);
    }

    this.clearLobbyGraceTimer(code, matched.playerId);
    matched.socketId = socket.id;
    matched.connected = true;
    room.lastActivityAt = Date.now();
    this.socketMembership.set(socket.id, { roomCode: code, playerId: matched.playerId });
    socket.join(code);

    const view = this.serializeRoom(room);
    // Notify other room members; reconnecting socket gets room in ack + privateJoker event
    socket.to(code).emit('room:state', view);
    socket.emit('room:privateJoker', this.serializePrivateJoker(room, matched));

    return {
      ok: true,
      roomCode: code,
      playerId: matched.playerId,
      sessionToken: matched.sessionToken,
      room: view,
    };
  }

  private getMembership(socket: TypedSocket): { room: InternalRoom; player: InternalPlayer } | null {
    const entry = this.socketMembership.get(socket.id);
    if (!entry) return null;
    const room = this.rooms.get(entry.roomCode);
    if (!room) return null;
    const player = room.players.get(entry.playerId);
    if (!player) return null;
    return { room, player };
  }

  private handleUpdateSettings(
    socket: TypedSocket,
    partial: Partial<MultiplayerRoomSettings>,
  ): { ok: boolean; error?: string } {
    const ctx = this.getMembership(socket);
    if (!ctx) return { ok: false, error: 'Nicht in einer Lobby.' };
    if (!ctx.player.isHost) return { ok: false, error: 'Nur der Host kann Einstellungen ändern.' };
    if (ctx.room.phase !== 'lobby') {
      return { ok: false, error: 'Einstellungen können nur in der Lobby geändert werden.' };
    }

    const allowedTimers = [20, 30, 45, 60] as const;
    if (partial.timerSeconds && allowedTimers.includes(partial.timerSeconds)) {
      ctx.room.settings.timerSeconds = partial.timerSeconds;
    }
    if (partial.fourthJokerMode === 'zusatz' || partial.fourthJokerMode === 'swap') {
      ctx.room.settings.fourthJokerMode = partial.fourthJokerMode;
    }
    if (typeof partial.topicPrompt === 'string') {
      ctx.room.settings.topicPrompt = partial.topicPrompt.trim().slice(0, 120);
    }
    if (typeof partial.useAiPack === 'boolean') {
      ctx.room.settings.useAiPack = partial.useAiPack && isAiEnabled();
    }

    ctx.room.lastActivityAt = Date.now();
    this.broadcastRoom(ctx.room);
    return { ok: true };
  }

  private async handleStartGame(socket: TypedSocket): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getMembership(socket);
    if (!ctx) return { ok: false, error: 'Nicht in einer Lobby.' };
    if (!ctx.player.isHost) return { ok: false, error: 'Nur der Host kann die Show starten.' };
    if (ctx.room.phase !== 'lobby') return { ok: false, error: 'Die Show läuft bereits.' };

    const connectedCount = [...ctx.room.players.values()].filter((p) => p.connected).length;
    if (connectedCount < 2) {
      const hasReconnectingPlayer = ctx.room.players.size >= 2;
      return {
        ok: false,
        error: hasReconnectingPlayer
          ? 'Ein Spieler verbindet sich gerade neu – bitte einen Moment warten.'
          : 'Mindestens 2 verbundene Spieler werden für das Duell benötigt.',
      };
    }

    const room = ctx.room;
    room.aiPackActive = false;
    room.aiPackTitle = undefined;

    if (room.settings.useAiPack && isAiEnabled()) {
      try {
        const aiRun = await generateAiQuestionRun(room.settings.topicPrompt);
        room.questions = aiRun.questions;
        room.swapPool = aiRun.swapPool;
        room.aiPackActive = true;
        room.aiPackTitle = aiRun.title;
      } catch {
        // Graceful fallback to curated set if AI call fails
        const drawn = drawQuestionRun();
        room.questions = drawn.questions;
        room.swapPool = drawn.swapPool;
      }
    } else {
      const drawn = drawQuestionRun();
      room.questions = drawn.questions;
      room.swapPool = drawn.swapPool;
    }

    for (const p of room.players.values()) {
      p.score = 0;
      p.correctCount = 0;
      p.streak = 0;
      p.bestStreak = 0;
      p.totalResponseMs = 0;
      p.answeredCount = 0;
      p.jokersLeft = { fiftyFifty: true, audience: true, phone: true, fourth: true };
      p.jokersUsedCount = 0;
      p.lastRoundDelta = 0;
      p.lastAnswerIndex = null;
      p.lastAnswerCorrect = null;
    }

    room.awards = [];
    room.reveal = null;
    this.startQuestion(room, 0);
    return { ok: true };
  }

  private startQuestion(room: InternalRoom, index: number): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }

    room.phase = 'question';
    room.questionIndex = index;
    room.reveal = null;
    room.questionStartedAt = Date.now();
    room.questionEndsAt = room.questionStartedAt + room.settings.timerSeconds * 1000;
    room.lastActivityAt = Date.now();

    for (const p of room.players.values()) {
      p.lockedAnswer = null;
      p.lockedResponseMs = null;
      p.eliminatedIndices = [];
      p.audienceResult = null;
      p.phoneResult = null;
      p.zusatzResult = null;
      p.swappedQuestion = null;
      if (p.socketId) {
        this.io.to(p.socketId).emit('room:privateJoker', this.serializePrivateJoker(room, p));
      }
    }

    this.broadcastRoom(room);

    room.timerHandle = setTimeout(() => {
      if (room.phase === 'question' && room.questionIndex === index) {
        this.resolveCurrentQuestion(room);
      }
    }, room.settings.timerSeconds * 1000 + 200);
  }

  private handleLockAnswer(
    socket: TypedSocket,
    answerIndex: AnswerIndex,
  ): { ok: boolean; error?: string } {
    const ctx = this.getMembership(socket);
    if (!ctx) return { ok: false, error: 'Nicht in einer Lobby.' };
    const { room, player } = ctx;

    if (room.phase !== 'question') return { ok: false, error: 'Aktuell läuft keine Frage.' };
    if (player.lockedAnswer !== null) return { ok: false, error: 'Antwort wurde bereits eingeloggt.' };
    if (![0, 1, 2, 3].includes(answerIndex)) return { ok: false, error: 'Ungültige Antwort.' };
    if (player.eliminatedIndices.includes(answerIndex)) {
      return { ok: false, error: 'Diese Antwort wurde per 50:50 eliminiert.' };
    }

    player.lockedAnswer = answerIndex;
    player.lockedResponseMs = room.questionStartedAt ? Date.now() - room.questionStartedAt : 0;
    room.lastActivityAt = Date.now();
    socket.emit('room:privateJoker', this.serializePrivateJoker(room, player));

    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    const allLocked =
      connectedPlayers.length > 0 && connectedPlayers.every((p) => p.lockedAnswer !== null);

    if (allLocked) {
      this.resolveCurrentQuestion(room);
    } else {
      this.broadcastRoom(room);
    }

    return { ok: true };
  }

  private handleUseJoker(
    socket: TypedSocket,
    jokerId: JokerId,
    expertId?: PhoneExpertId,
  ): JokerUseAck {
    const ctx = this.getMembership(socket);
    if (!ctx) return { ok: false, error: 'Nicht in einer Lobby.' };
    const { room, player } = ctx;

    if (room.phase !== 'question') return { ok: false, error: 'Joker können nur während einer Frage genutzt werden.' };
    if (player.lockedAnswer !== null) return { ok: false, error: 'Nach dem Einloggen ist kein Joker mehr möglich.' };
    if (!player.jokersLeft[jokerId]) return { ok: false, error: 'Dieser Joker wurde bereits verwendet.' };

    const activeQuestion = player.swappedQuestion ?? room.questions[room.questionIndex];
    if (!activeQuestion) return { ok: false, error: 'Keine aktive Frage gefunden.' };

    if (jokerId === 'fiftyFifty') {
      player.eliminatedIndices = computeFiftyFifty(activeQuestion.correctIndex);
    } else if (jokerId === 'audience') {
      player.audienceResult = computeAudiencePoll(activeQuestion, player.eliminatedIndices);
    } else if (jokerId === 'phone') {
      player.phoneResult = computePhoneCall(
        activeQuestion,
        expertId ?? 'clara',
        player.eliminatedIndices,
      );
    } else if (jokerId === 'fourth') {
      if (room.settings.fourthJokerMode === 'swap') {
        const candidates = (room.swapPool[activeQuestion.tier] ?? []).filter(
          (q) => q.id !== activeQuestion.id,
        );
        if (candidates.length > 0) {
          const replacement = candidates[Math.floor(Math.random() * candidates.length)];
          player.swappedQuestion = replacement;
          player.eliminatedIndices = [];
          player.audienceResult = null;
          player.phoneResult = null;
          player.zusatzResult = null;
        } else {
          player.zusatzResult = computeZusatzJoker(activeQuestion, player.eliminatedIndices);
        }
      } else {
        player.zusatzResult = computeZusatzJoker(activeQuestion, player.eliminatedIndices);
      }
    }

    player.jokersLeft[jokerId] = false;
    player.jokersUsedCount += 1;
    room.lastActivityAt = Date.now();

    const privateState = this.serializePrivateJoker(room, player);
    socket.emit('room:privateJoker', privateState);
    this.broadcastRoom(room);
    return { ok: true, privateState };
  }

  private resolveCurrentQuestion(room: InternalRoom): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    if (room.phase !== 'question') return;

    const baseQuestion = room.questions[room.questionIndex];
    room.phase = 'reveal';
    room.questionEndsAt = null;
    room.lastActivityAt = Date.now();

    const playerResults: MultiplayerRevealPayload['playerResults'] = [];

    for (const p of room.players.values()) {
      const effectiveQuestion = p.swappedQuestion ?? baseQuestion;
      const answered = p.lockedAnswer !== null;
      const isCorrect = answered && p.lockedAnswer === effectiveQuestion.correctIndex;

      const calc = calculateMultiplayerRoundScore({
        tier: effectiveQuestion.tier,
        correct: isCorrect,
        previousStreak: p.streak,
        responseMs: p.lockedResponseMs,
        timerSeconds: room.settings.timerSeconds,
      });

      p.score += calc.pointsEarned;
      p.streak = calc.streakAfter;
      if (p.streak > p.bestStreak) p.bestStreak = p.streak;
      if (isCorrect) p.correctCount += 1;
      if (answered && p.lockedResponseMs !== null) {
        p.totalResponseMs += p.lockedResponseMs;
        p.answeredCount += 1;
      }

      p.lastRoundDelta = calc.pointsEarned;
      p.lastAnswerIndex = p.lockedAnswer;
      p.lastAnswerCorrect = isCorrect;

      playerResults.push({
        playerId: p.playerId,
        answerIndex: p.lockedAnswer,
        correct: isCorrect,
        pointsEarned: calc.pointsEarned,
        speedBonus: calc.speedBonus,
        streakAfter: p.streak,
        totalScore: p.score,
        responseMs: p.lockedResponseMs,
        ...(p.swappedQuestion
          ? {
              swappedCorrectIndex: p.swappedQuestion.correctIndex,
              swappedFact: p.swappedQuestion.fact,
            }
          : {}),
      });
    }

    room.reveal = {
      questionIndex: room.questionIndex,
      tier: baseQuestion.tier,
      correctIndex: baseQuestion.correctIndex,
      fact: baseQuestion.fact,
      playerResults,
    };

    this.broadcastRoom(room);
  }

  private handleNextQuestion(socket: TypedSocket): { ok: boolean; error?: string } {
    const ctx = this.getMembership(socket);
    if (!ctx) return { ok: false, error: 'Nicht in einer Lobby.' };
    if (!ctx.player.isHost) return { ok: false, error: 'Nur der Host schaltet weiter.' };
    if (ctx.room.phase !== 'reveal') {
      return { ok: false, error: 'Weiterleitung erst nach der Auflösung möglich.' };
    }

    const room = ctx.room;
    if (room.questionIndex + 1 >= room.questions.length) {
      room.phase = 'podium';
      const publicPlayers = this.serializePlayers(room);
      room.awards = computeMultiplayerAwards(publicPlayers);
      room.lastActivityAt = Date.now();
      this.broadcastRoom(room);
      return { ok: true };
    }

    this.startQuestion(room, room.questionIndex + 1);
    return { ok: true };
  }

  private handlePlayAgain(socket: TypedSocket): { ok: boolean; error?: string } {
    const ctx = this.getMembership(socket);
    if (!ctx) return { ok: false, error: 'Nicht in einer Lobby.' };
    if (!ctx.player.isHost) return { ok: false, error: 'Nur der Host kann eine neue Runde starten.' };

    const room = ctx.room;
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }

    // Remove disconnected players when resetting back to lobby
    for (const [id, p] of room.players.entries()) {
      if (!p.connected) {
        this.clearLobbyGraceTimer(room.roomCode, id);
        room.players.delete(id);
      }
    }

    room.phase = 'lobby';
    room.questionIndex = 0;
    room.questions = [];
    room.reveal = null;
    room.awards = [];
    room.questionEndsAt = null;
    room.lastActivityAt = Date.now();

    this.broadcastRoom(room);
    return { ok: true };
  }

  private detachSocketFromExisting(socket: TypedSocket): void {
    if (this.socketMembership.has(socket.id)) {
      this.handleLeave(socket, true);
    }
  }

  private handleLeave(socket: TypedSocket, explicit: boolean): void {
    const entry = this.socketMembership.get(socket.id);
    if (!entry) return;
    this.socketMembership.delete(socket.id);
    socket.leave(entry.roomCode);

    const room = this.rooms.get(entry.roomCode);
    if (!room) return;
    const player = room.players.get(entry.playerId);
    if (!player) return;

    if (explicit) {
      this.clearLobbyGraceTimer(room.roomCode, player.playerId);
      room.players.delete(player.playerId);

      const remainingConnected = [...room.players.values()].filter((p) => p.connected);
      if (room.players.size === 0 || (remainingConnected.length === 0 && room.phase === 'lobby')) {
        if (room.timerHandle) clearTimeout(room.timerHandle);
        for (const p of room.players.values()) {
          this.clearLobbyGraceTimer(room.roomCode, p.playerId);
        }
        this.rooms.delete(room.roomCode);
        return;
      }

      if (player.isHost) {
        player.isHost = false;
        const nextHost = remainingConnected[0] ?? [...room.players.values()][0];
        if (nextHost) nextHost.isHost = true;
      }

      if (
        room.phase === 'question' &&
        remainingConnected.length > 0 &&
        remainingConnected.every((p) => p.lockedAnswer !== null)
      ) {
        this.resolveCurrentQuestion(room);
        return;
      }

      room.lastActivityAt = Date.now();
      this.broadcastRoom(room);
      return;
    }

    // Non-explicit disconnect (e.g. mobile WhatsApp switch, lock screen, network handoff):
    // Keep player & room alive so automatic room:reconnect restores seamlessly.
    player.connected = false;
    player.socketId = null;
    room.lastActivityAt = Date.now();

    if (room.phase === 'lobby') {
      this.clearLobbyGraceTimer(room.roomCode, player.playerId);
      const graceKey = `${room.roomCode}:${player.playerId}`;
      const timer = setTimeout(() => {
        this.lobbyGraceTimers.delete(graceKey);
        const liveRoom = this.rooms.get(entry.roomCode);
        if (!liveRoom || liveRoom.phase !== 'lobby') return;
        const livePlayer = liveRoom.players.get(entry.playerId);
        if (!livePlayer || livePlayer.connected) return;

        liveRoom.players.delete(livePlayer.playerId);
        if (liveRoom.players.size === 0) {
          if (liveRoom.timerHandle) clearTimeout(liveRoom.timerHandle);
          this.rooms.delete(liveRoom.roomCode);
          return;
        }
        if (livePlayer.isHost) {
          const nextHost =
            [...liveRoom.players.values()].find((p) => p.connected) ??
            [...liveRoom.players.values()][0];
          if (nextHost) nextHost.isHost = true;
        }
        liveRoom.lastActivityAt = Date.now();
        this.broadcastRoom(liveRoom);
      }, LOBBY_DISCONNECT_GRACE_MS);
      timer.unref();
      this.lobbyGraceTimers.set(graceKey, timer);

      this.broadcastRoom(room);
      return;
    }

    const remainingConnected = [...room.players.values()].filter((p) => p.connected);
    if (remainingConnected.length === 0) {
      return;
    }

    // Reassign host cleanly during an active match so the remaining players are never stuck
    if (player.isHost) {
      player.isHost = false;
      remainingConnected[0].isHost = true;
    }

    // If everyone still connected has already locked in, resolve right away
    if (room.phase === 'question' && remainingConnected.every((p) => p.lockedAnswer !== null)) {
      this.resolveCurrentQuestion(room);
      return;
    }

    this.broadcastRoom(room);
  }

  private serializePlayers(room: InternalRoom): MultiplayerPlayerPublic[] {
    return [...room.players.values()].map((p) => ({
      playerId: p.playerId,
      name: p.name,
      avatar: p.avatar,
      isHost: p.isHost,
      connected: p.connected,
      score: p.score,
      correctCount: p.correctCount,
      streak: p.streak,
      bestStreak: p.bestStreak,
      totalResponseMs: p.totalResponseMs,
      answeredCount: p.answeredCount,
      hasLockedCurrent: p.lockedAnswer !== null,
      jokersLeft: { ...p.jokersLeft },
      jokersUsedCount: p.jokersUsedCount,
      lastRoundDelta: p.lastRoundDelta,
      lastAnswerIndex: p.lastAnswerIndex,
      lastAnswerCorrect: p.lastAnswerCorrect,
    }));
  }

  private serializeRoom(room: InternalRoom): MultiplayerRoomView {
    const q = room.questions[room.questionIndex];
    return {
      roomCode: room.roomCode,
      phase: room.phase,
      settings: { ...room.settings },
      players: this.serializePlayers(room),
      questionIndex: room.questionIndex,
      totalQuestions: room.questions.length || 15,
      currentQuestion: q ? toPublicQuestion(q) : null,
      questionEndsAt: room.questionEndsAt,
      serverNow: Date.now(),
      reveal: room.reveal,
      awards: room.awards,
      aiPackActive: room.aiPackActive,
      aiPackTitle: room.aiPackTitle,
    };
  }

  private serializePrivateJoker(room: InternalRoom, player: InternalPlayer): PrivateJokerState {
    return {
      questionIndex: room.questionIndex,
      lockedAnswer: player.lockedAnswer,
      eliminatedIndices: [...player.eliminatedIndices],
      audienceResult: player.audienceResult,
      phoneResult: player.phoneResult,
      zusatzResult: player.zusatzResult,
      swappedQuestion: player.swappedQuestion ? toPublicQuestion(player.swappedQuestion) : null,
    };
  }

  private broadcastRoom(room: InternalRoom): void {
    this.io.to(room.roomCode).emit('room:state', this.serializeRoom(room));
  }

  private cleanupStaleRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = [...room.players.values()].some((p) => p.connected);
      if (!anyConnected && now - room.lastActivityAt > 15 * 60_000) {
        if (room.timerHandle) clearTimeout(room.timerHandle);
        for (const p of room.players.values()) {
          this.clearLobbyGraceTimer(code, p.playerId);
        }
        this.rooms.delete(code);
      } else if (now - room.lastActivityAt > ROOM_IDLE_TTL_MS) {
        if (room.timerHandle) clearTimeout(room.timerHandle);
        for (const p of room.players.values()) {
          this.clearLobbyGraceTimer(code, p.playerId);
        }
        this.io.to(code).emit('room:closed', { reason: 'Die Lobby wurde wegen Inaktivität geschlossen.' });
        this.rooms.delete(code);
      }
    }
  }
}
