import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import { config } from './config';
import { MongoService } from './db/mongo';
import { MessageRepository } from './repositories/messageRepository';
import { RoomRepository } from './repositories/roomRepository';
import { healthRouter } from './routes/health';
import { buildInviteRouter } from './routes/inviteRoutes';
import { buildRoomRouter } from './routes/roomRoutes';
import { PresenceService } from './services/presenceService';
import { registerSocketHandlers } from './socket/handlers';
import { parseInvitePath } from './utils/invite';

export interface AppContext {
  app: express.Express;
  httpServer: http.Server;
  io: SocketIOServer;
  mongo: MongoService;
}

export async function createApp(): Promise<AppContext> {
  const app = express();
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer);

  const mongo = new MongoService();
  await mongo.connectWithRetry();

  const roomRepository = new RoomRepository(mongo);
  const messageRepository = new MessageRepository(mongo);
  const presenceService = new PresenceService();

  app.use(express.json({ limit: '64kb' }));

  app.use('/api', healthRouter);
  app.use('/api', buildRoomRouter(roomRepository, config.publicUrl));
  app.use('/api', buildInviteRouter(roomRepository));

  app.get('/r/:roomId', (req, res) => {
    const roomId = req.params.roomId;
    res.json({
      ok: true,
      roomId,
      joinHint: `chat join ${config.publicUrl}/r/${roomId} --username <your-name>`
    });
  });

  app.get('/join/:token', (req, res) => {
    const token = req.params.token;
    res.json({
      ok: true,
      token,
      joinHint: `chat join ${config.publicUrl}/join/${token} --username <your-name>`
    });
  });

  app.post('/api/invites/parse', (req, res) => {
    const inviteUrl = typeof req.body?.inviteUrl === 'string' ? req.body.inviteUrl : '';
    if (!inviteUrl) {
      return res.status(400).json({ error: 'INVALID_INVITE' });
    }

    try {
      const parsed = new URL(inviteUrl);
      return res.json({ parsed: parseInvitePath(parsed.pathname) });
    } catch {
      return res.status(400).json({ error: 'INVALID_INVITE' });
    }
  });

  registerSocketHandlers(io, roomRepository, messageRepository, presenceService);

  app.use((req, res) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      path: req.path
    });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unknown server error';
    console.error('[http] unhandled error', err);
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message
    });
  });

  return { app, httpServer, io, mongo };
}
