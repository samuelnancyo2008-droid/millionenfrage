import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import {
  CURATED_QUESTIONS,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '@millionenfrage/shared';
import {
  formatGeminiError,
  generateAiQuestionRun,
  isAiEnabled,
  resolveApiKey,
  validateGeminiApiKey,
} from './aiQuestions.js';
import { RoomManager } from './roomManager.js';

export interface MillionenfrageServerHandle {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  close: () => Promise<void>;
}

export function createMillionenfrageServer(): MillionenfrageServerHandle {
  const app = express();
  app.use(
    cors({
      origin: '*',
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-Gemini-Api-Key'],
    }),
  );
  app.use(express.json({ limit: '128kb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 20_000,
    pingTimeout: 30_000,
    connectionStateRecovery: {
      maxDisconnectionDuration: 2 * 60 * 1000,
      skipMiddlewares: true,
    },
  });

  const roomManager = new RoomManager(io);
  io.on('connection', (socket) => {
    roomManager.attachSocket(socket);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'MILLIONENFRAGE',
      curatedQuestions: CURATED_QUESTIONS.length,
      aiEnabled: isAiEnabled(),
      activeRooms: roomManager.activeRoomCount,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/ai/validate', async (req, res) => {
    const headerKey = req.header('x-gemini-api-key');
    const resolved = resolveApiKey(headerKey, Boolean(headerKey?.trim()));
    if (!resolved) {
      res.status(400).json({
        ok: false,
        error: 'Bitte gib einen gültigen Gemini API-Key (beginnt meist mit „AIza…“) ein.',
      });
      return;
    }

    try {
      const result = await validateGeminiApiKey(headerKey);
      res.json({
        ok: true,
        source: result.source,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        ok: false,
        error: formatted.message,
      });
    }
  });

  app.post('/api/ai/questions', async (req, res) => {
    const headerKey = req.header('x-gemini-api-key');
    const resolved = resolveApiKey(headerKey, false);
    if (!resolved) {
      res.status(503).json({
        ok: false,
        error:
          'Kein Gemini API-Key hinterlegt. Setze GEMINI_API_KEY auf Render oder gib deinen Key direkt in der App ein.',
      });
      return;
    }

    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic : '';
      const run = await generateAiQuestionRun(topic, headerKey);
      res.json({
        ok: true,
        title: run.title,
        questions: run.questions,
        swapPool: run.swapPool,
        generatedCount: run.generatedCount,
        source: run.source,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({
        ok: false,
        error: formatted.message,
      });
    }
  });

  // Single-Origin production static serving for built client
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const clientDistDir = path.resolve(__dirname, '../../client/dist');

  if (fs.existsSync(clientDistDir)) {
    app.use(
      express.static(clientDistDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.endsWith('manifest.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json');
          }
        },
      }),
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  const close = async () => {
    roomManager.dispose();
    await new Promise<void>((resolve) => {
      io.close(() => {
        httpServer.close(() => resolve());
      });
    });
  };

  return { app, httpServer, io, roomManager, close };
}

// Start server when invoked directly as entrypoint
const isDirectEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectEntry) {
  const port = Number(process.env.PORT || 3001);
  const { httpServer } = createMillionenfrageServer();
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(
      `[MILLIONENFRAGE] Server läuft auf http://localhost:${port} (KI-Generator: ${isAiEnabled() ? 'aktiv' : 'optional/aus'})`,
    );
  });
}
