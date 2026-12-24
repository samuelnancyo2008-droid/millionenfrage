import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@millionenfrage/shared';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketSingleton: TypedClientSocket | null = null;

export function getSocket(): TypedClientSocket {
  if (!socketSingleton) {
    socketSingleton = io({
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 1000,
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

export interface SavedMpSession {
  roomCode: string;
  playerId: string;
  sessionToken: string;
}

export function saveMpSession(session: SavedMpSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage issues
  }
}

export function loadMpSession(): SavedMpSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedMpSession;
  } catch {
    return null;
  }
}
