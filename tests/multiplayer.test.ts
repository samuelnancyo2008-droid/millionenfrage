import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterEach, describe, expect, it } from 'vitest';
import {
  calculateMultiplayerRoundScore,
  type ClientToServerEvents,
  type MultiplayerRoomView,
  type RoomJoinAck,
  type ServerToClientEvents,
} from '../shared/src/index.js';
import { createMillionenfrageServer } from '../server/src/index.js';

type TestClient = Socket<ServerToClientEvents, ClientToServerEvents>;

function waitForRoomCondition(
  socket: TestClient,
  predicate: (room: MultiplayerRoomView) => boolean,
  timeoutMs = 5000,
): Promise<MultiplayerRoomView> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('room:state', onState);
      reject(new Error('Timed out waiting for room:state condition'));
    }, timeoutMs);

    const onState = (room: MultiplayerRoomView) => {
      if (predicate(room)) {
        clearTimeout(timer);
        socket.off('room:state', onState);
        resolve(room);
      }
    };

    socket.on('room:state', onState);
  });
}

describe('Online-Show-Duell (Multiplayer Regeln & Socket.io Integration)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('berechnet Serien-Multiplikator, Tempo-Bonus und Reset bei falscher Antwort exakt', () => {
    const r1 = calculateMultiplayerRoundScore({
      tier: 1,
      correct: true,
      previousStreak: 0,
      responseMs: 2_000,
      timerSeconds: 30,
    });
    expect(r1.streakAfter).toBe(1);
    expect(r1.pointsEarned).toBeGreaterThan(100);
    expect(r1.speedBonus).toBeGreaterThan(0);

    const rStreak = calculateMultiplayerRoundScore({
      tier: 5,
      correct: true,
      previousStreak: 4,
      responseMs: 15_000,
      timerSeconds: 30,
    });
    expect(rStreak.multiplier).toBe(1.5);
    expect(rStreak.streakAfter).toBe(5);

    const rWrong = calculateMultiplayerRoundScore({
      tier: 6,
      correct: false,
      previousStreak: 5,
      responseMs: 4_000,
      timerSeconds: 30,
    });
    expect(rWrong.pointsEarned).toBe(0);
    expect(rWrong.streakAfter).toBe(0);
  });

  it('führt eine echte 2-Spieler-Lobby inkl. Joker, synchronem Reveal und Reconnect durch', async () => {
    const server = createMillionenfrageServer();
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const c1: TestClient = createClient(baseUrl, { transports: ['websocket'] });
    const c2: TestClient = createClient(baseUrl, { transports: ['websocket'] });

    cleanups.push(async () => {
      c1.disconnect();
      c2.disconnect();
      await server.close();
    });

    await Promise.all([
      new Promise<void>((resolve) => c1.once('connect', resolve)),
      new Promise<void>((resolve) => c2.once('connect', resolve)),
    ]);

    // 1. Host erstellt Lobby
    const created = await new Promise<RoomJoinAck>((resolve) => {
      c1.emit('room:create', { name: 'Anna', avatar: 'crown' }, resolve);
    });
    expect(created.ok).toBe(true);
    expect(created.roomCode).toHaveLength(6);

    // 2. Freund tritt per Raum-Code bei
    const joined = await new Promise<RoomJoinAck>((resolve) => {
      c2.emit('room:join', { roomCode: created.roomCode!, name: 'Ben', avatar: 'flame' }, resolve);
    });
    expect(joined.ok).toBe(true);
    expect(joined.room?.players).toHaveLength(2);

    // 3. Host startet Show
    const q1Started = waitForRoomCondition(c1, (r) => r.phase === 'question' && r.questionIndex === 0);
    const startRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      c1.emit('room:start', resolve);
    });
    expect(startRes.ok).toBe(true);
    const roomQ1 = await q1Started;
    expect(roomQ1.currentQuestion?.tier).toBe(1);

    // 4. Spieler 1 nutzt 50:50 Joker privat
    const jokerRes = await new Promise<{ ok: boolean; privateState?: { eliminatedIndices: number[] } }>(
      (resolve) => {
        c1.emit('room:useJoker', { jokerId: 'fiftyFifty' }, resolve);
      },
    );
    expect(jokerRes.ok).toBe(true);
    expect(jokerRes.privateState?.eliminatedIndices).toHaveLength(2);

    // 5. Beide Spieler loggen Antworten ein -> sofortiger synchroner Reveal
    const validForC1 = ([0, 1, 2, 3] as const).find(
      (idx) => !jokerRes.privateState!.eliminatedIndices.includes(idx),
    )!;
    const revealedPromise = waitForRoomCondition(c1, (r) => r.phase === 'reveal' && r.reveal !== null);
    c1.emit('room:lockAnswer', { answerIndex: validForC1 });
    c2.emit('room:lockAnswer', { answerIndex: 0 });
    const revealedRoom = await revealedPromise;
    expect(revealedRoom.reveal?.playerResults).toHaveLength(2);

    // 6. Host schaltet auf Frage 2 weiter (beide bleiben im Spiel, unabhängig von richtig/falsch!)
    const q2Promise = waitForRoomCondition(c2, (r) => r.phase === 'question' && r.questionIndex === 1);
    c1.emit('room:nextQuestion');
    const roomQ2 = await q2Promise;
    expect(roomQ2.currentQuestion?.tier).toBe(2);
    expect(roomQ2.players).toHaveLength(2);

    // 7. Reconnect-Test für Spieler 2 nach Verbindungsabbruch
    c2.disconnect();
    const c2Reconnected: TestClient = createClient(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      c2Reconnected.disconnect();
    });
    await new Promise<void>((resolve) => c2Reconnected.once('connect', resolve));

    const reconAck = await new Promise<RoomJoinAck>((resolve) => {
      c2Reconnected.emit(
        'room:reconnect',
        { roomCode: created.roomCode!, sessionToken: joined.sessionToken! },
        resolve,
      );
    });
    expect(reconAck.ok).toBe(true);
    expect(reconAck.playerId).toBe(joined.playerId);
    expect(reconAck.room?.questionIndex).toBe(1);
    expect(typeof reconAck.room?.serverNow).toBe('number');
  });

  it('verhindert room:state-Race beim Beitritt, schützt Lobby bei kurzem App-Wechsel und merkt lockedAnswer beim Reconnect', async () => {
    const server = createMillionenfrageServer();
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const host: TestClient = createClient(baseUrl, { transports: ['polling', 'websocket'] });
    const partner: TestClient = createClient(baseUrl, { transports: ['polling', 'websocket'] });

    cleanups.push(async () => {
      host.disconnect();
      partner.disconnect();
      await server.close();
    });

    await Promise.all([
      new Promise<void>((resolve) => host.once('connect', resolve)),
      new Promise<void>((resolve) => partner.once('connect', resolve)),
    ]);

    // 1. Host erstellt Lobby
    const created = await new Promise<RoomJoinAck>((resolve) => {
      host.emit('room:create', { name: 'Samuel', avatar: 'crown' }, resolve);
    });
    expect(created.ok).toBe(true);
    expect(typeof created.room?.serverNow).toBe('number');

    // 2. Host wechselt kurz zu WhatsApp -> unfreiwilliger Disconnect in der Lobby!
    // Lobby darf NICHT gelöscht werden (90s Grace Period).
    host.disconnect();
    await new Promise((r) => setTimeout(r, 80));

    // 3. Partnerin tritt bei, während Host kurz getrennt ist;
    // room:state darf NICHT vor dem eigenen room:join-Ack auf dem Partner-Socket ankommen!
    const partnerEvents: string[] = [];
    partner.on('room:state', () => partnerEvents.push('room:state'));
    const joined = await new Promise<RoomJoinAck>((resolve) => {
      partner.emit(
        'room:join',
        { roomCode: created.roomCode!, name: 'Partnerin', avatar: 'diamond' },
        (ack) => {
          partnerEvents.push('join:ack');
          resolve(ack);
        },
      );
    });
    expect(joined.ok).toBe(true);
    expect(joined.room?.players).toHaveLength(2);
    expect(partnerEvents[0]).toBe('join:ack');

    // 4. Host kehrt aus WhatsApp zurück -> neuer Socket macht room:reconnect
    const hostBack: TestClient = createClient(baseUrl, { transports: ['polling', 'websocket'] });
    cleanups.push(async () => {
      hostBack.disconnect();
    });
    await new Promise<void>((resolve) => hostBack.once('connect', resolve));

    const hostRecon = await new Promise<RoomJoinAck>((resolve) => {
      hostBack.emit(
        'room:reconnect',
        { roomCode: created.roomCode!, sessionToken: created.sessionToken! },
        resolve,
      );
    });
    expect(hostRecon.ok).toBe(true);
    expect(hostRecon.room?.players.filter((p) => p.connected)).toHaveLength(2);
    expect(hostRecon.room?.players.find((p) => p.playerId === created.playerId)?.isHost).toBe(true);

    // 5. Host startet Spiel -> Partnerin erhält Frage 1, loggt Antwort 2 ein, verliert Netz & reconnectet
    const partnerQ1 = waitForRoomCondition(partner, (r) => r.phase === 'question' && r.questionIndex === 0);
    const startRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      hostBack.emit('room:start', resolve);
    });
    expect(startRes.ok).toBe(true);
    const q1 = await partnerQ1;
    expect(q1.currentQuestion?.prompt.length).toBeGreaterThan(5);

    const lockRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      partner.emit('room:lockAnswer', { answerIndex: 2 }, resolve);
    });
    expect(lockRes.ok).toBe(true);

    // Partnerin trennt & verbindet sich mit neuem Socket wieder -> lockedAnswer muss erhalten bleiben
    partner.disconnect();
    const partnerBack: TestClient = createClient(baseUrl, { transports: ['polling', 'websocket'] });
    cleanups.push(async () => {
      partnerBack.disconnect();
    });
    await new Promise<void>((resolve) => partnerBack.once('connect', resolve));

    const privPromise = new Promise<{ lockedAnswer: number | null }>((resolve) => {
      partnerBack.once('room:privateJoker', (p) => resolve({ lockedAnswer: p.lockedAnswer }));
    });
    const partnerRecon = await new Promise<RoomJoinAck>((resolve) => {
      partnerBack.emit(
        'room:reconnect',
        { roomCode: created.roomCode!, sessionToken: joined.sessionToken! },
        resolve,
      );
    });
    const priv = await privPromise;
    expect(partnerRecon.ok).toBe(true);
    expect(partnerRecon.room?.phase).toBe('question');
    expect(priv.lockedAnswer).toBe(2);
  });
});
