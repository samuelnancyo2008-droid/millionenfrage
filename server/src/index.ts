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
import { generateAiQuestionRun, isAiEnabled } from './aiQuestions.js';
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
  app.use(cors());
  app.use(express.json({ limit: '128kb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    pingInterval: 15_000,
    pingTimeout: 20_000,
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

  app.post('/api/ai/questions', async (req, res) => {
    if (!isAiEnabled()) {
      res.status(503).json({
        ok: false,
        error:
          'Der optionale KI-Fragen-Generator benötigt eine gesetzte GEMINI_API_KEY Umgebungsvariable auf dem Server.',
      });
      return;
    }

    try {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic : '';
      const run = await generateAiQuestionRun(topic);
      res.json({
        ok: true,
        title: run.title,
        questions: run.questions,
        swapPool: run.swapPool,
        generatedCount: run.generatedCount,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'KI-Fragen konnten nicht erzeugt werden.',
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
