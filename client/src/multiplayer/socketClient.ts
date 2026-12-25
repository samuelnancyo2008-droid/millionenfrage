import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@millionenfrage/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketSingleton: TypedClientSocket | null = null;

export function getSocket(): TypedClientSocket {
  if (!socketSingleton) {
    socketSingleton = io({
      autoConnect: false,
      // Start with HTTP long-polling and upgrade seamlessly to WebSocket:
      // much more resilient across mobile carriers, Render proxies & in-app browsers.
      transports: ['polling', 'websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20_000,
    });
  }
  if (!socketSingleton.connected) {
    socketSingleton.connect();
  }
  return socketSingleton;
}

export function disconnectSocket(): void {
  if (socketSingleton) {
    socketSingleton.disconnect();
  }
}

const SESSION_KEY = 'millionenfrage_mp_session_v1';
const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours (matches server room TTL)

export interface SavedMpSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  savedAt?: number;
}

export function saveMpSession(session: SavedMpSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      const payload = JSON.stringify({
        ...session,
        savedAt: session.savedAt ?? Date.now(),
      });
      window.sessionStorage.setItem(SESSION_KEY, payload);
      window.localStorage.setItem(SESSION_KEY, payload);
    }
  } catch {
    // Ignore storage issues (private mode / restricted webview)
  }
}

function parseSavedSession(raw: string | null): SavedMpSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SavedMpSession;
    if (!parsed?.roomCode || !parsed?.playerId || !parsed?.sessionToken) return null;
    if (typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt > SESSION_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function loadMpSession(): SavedMpSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromSession = parseSavedSession(window.sessionStorage.getItem(SESSION_KEY));
    if (fromSession) return fromSession;
    const fromLocal = parseSavedSession(window.localStorage.getItem(SESSION_KEY));
    if (fromLocal) return fromLocal;
    // Clean up expired entries
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(SESSION_KEY);
    return null;
  } catch {
    return null;
  }
}
