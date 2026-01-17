import { Server, Socket } from 'socket.io';
import { customAlphabet } from 'nanoid';
import { config } from '../config';
import { MessageRepository } from '../repositories/messageRepository';
import { RoomRepository } from '../repositories/roomRepository';
import { PresenceService } from '../services/presenceService';
import { RateLimiter } from '../services/rateLimiter';
import { JoinPayloadInput, joinPayloadSchema, sendMessageSchema, typingPayloadSchema } from '../validation/schemas';
import { sanitizeMessage, sanitizeName } from '../utils/sanitize';
import { MessageDoc } from '../types';

const messageIdGenerator = customAlphabet('1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', 16);

interface SocketState {
  roomId?: string;
  senderId?: string;
  senderName?: string;
}

function createSystemMessage(roomId: string, body: string): MessageDoc {
  return {
    roomId,
    messageId: messageIdGenerator(),
    senderId: 'system',
    senderName: 'system',
    body,
    timestamp: new Date(),
    system: true
  };
}

export function registerSocketHandlers(
  io: Server,
  roomRepository: RoomRepository,
  messageRepository: MessageRepository,
  presenceService: PresenceService
): void {
  const messageRateLimiter = new RateLimiter(config.rateLimitCount, config.rateLimitWindowMs);

  io.on('connection', (socket) => {
    socket.on('room:join', async (rawPayload: unknown) => {
      try {
        const parsed = joinPayloadSchema.safeParse(rawPayload);
        if (!parsed.success) {
          socket.emit('room:error', { code: 'VALIDATION_ERROR', message: 'Invalid join payload' });
          return;
        }

        const payload: JoinPayloadInput = parsed.data;
        const senderName = sanitizeName(payload.username);
        if (!senderName || senderName.length > config.maxUsernameLength) {
          socket.emit('room:error', { code: 'VALIDATION_ERROR', message: 'Invalid username length' });
          return;
        }

        const room = payload.token
          ? await roomRepository.findByInviteToken(payload.token)
          : await roomRepository.findByRoomId(payload.roomId as string);

        if (!room) {
          socket.emit('room:error', { code: 'ROOM_NOT_FOUND', message: 'Room not found' });
          return;
        }

        if (room.isPrivate && payload.token !== room.inviteToken) {
          socket.emit('room:error', { code: 'INVALID_INVITE', message: 'Invalid invite token' });
          return;
        }

        const state = socket.data as SocketState;

        if (state.roomId) {
          socket.leave(state.roomId);
          presenceService.remove(state.roomId, socket.id);
        }

        state.roomId = room.roomId;
        state.senderId = payload.senderId;
        state.senderName = senderName;

        socket.join(room.roomId);

        const users = presenceService.add(room.roomId, {
          socketId: socket.id,
          senderId: payload.senderId,
          senderName
        });

        const history = await messageRepository.recentByRoom(room.roomId);
        socket.emit('room:history', { messages: history });

        socket.emit('room:joined', {
          room: {
            roomId: room.roomId,
            name: room.name,
            isPrivate: room.isPrivate
          },
          users
        });

        const joinedMessage = createSystemMessage(room.roomId, `${senderName} joined the room`);
        await messageRepository.create(joinedMessage);

        io.to(room.roomId).emit('message:new', joinedMessage);
        socket.to(room.roomId).emit('user:joined', {
          senderId: payload.senderId,
          senderName,
          users
        });
      } catch (error) {
        console.error('[socket] room:join error', error);
        socket.emit('room:error', { code: 'INTERNAL_ERROR', message: 'Failed to join room' });
      }
    });

    socket.on('message:send', async (rawPayload: unknown) => {
      try {
        const state = socket.data as SocketState;
        if (!state.roomId || !state.senderId || !state.senderName) {
          socket.emit('room:error', { code: 'NOT_IN_ROOM', message: 'Join a room before sending messages' });
          return;
        }

        if (!messageRateLimiter.consume(socket.id)) {
          socket.emit('room:error', { code: 'RATE_LIMITED', message: 'Too many messages; slow down' });
          return;
        }

        const parsed = sendMessageSchema.safeParse(rawPayload);
        if (!parsed.success) {
          socket.emit('room:error', { code: 'VALIDATION_ERROR', message: 'Invalid message payload' });
          return;
        }

        const cleanBody = sanitizeMessage(parsed.data.body);
        if (!cleanBody || cleanBody.length > config.maxMessageLength) {
          socket.emit('room:error', { code: 'VALIDATION_ERROR', message: 'Invalid message length' });
          return;
        }

        const message: MessageDoc = {
          roomId: state.roomId,
          messageId: messageIdGenerator(),
          senderId: state.senderId,
          senderName: state.senderName,
          body: cleanBody,
          timestamp: new Date(),
          system: false
        };

        await messageRepository.create(message);
        io.to(state.roomId).emit('message:new', message);
      } catch (error) {
        console.error('[socket] message:send error', error);
        socket.emit('room:error', { code: 'INTERNAL_ERROR', message: 'Message send failed' });
      }
    });

    socket.on('user:typing', (rawPayload: unknown) => {
      const state = socket.data as SocketState;
      if (!state.roomId || !state.senderId || !state.senderName) {
        return;
      }

      const parsed = typingPayloadSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return;
      }

      socket.to(state.roomId).emit('user:typing', {
        senderId: state.senderId,
        senderName: state.senderName,
        isTyping: parsed.data.isTyping
      });
    });

    socket.on('room:leave', async () => {
      try {
        await leaveCurrentRoom(socket, io, presenceService, messageRepository);
      } catch (error) {
        console.error('[socket] room:leave error', error);
      }
    });

    socket.on('disconnect', async () => {
      try {
        await leaveCurrentRoom(socket, io, presenceService, messageRepository);
      } catch (error) {
        console.error('[socket] disconnect cleanup error', error);
      }
      messageRateLimiter.clear(socket.id);
    });
  });
}

async function leaveCurrentRoom(
  socket: Socket,
  io: Server,
  presenceService: PresenceService,
  messageRepository: MessageRepository
): Promise<void> {
  const state = socket.data as SocketState;
  if (!state.roomId || !state.senderName || !state.senderId) {
    return;
  }

  const roomId = state.roomId;
  const senderName = state.senderName;
  const senderId = state.senderId;

  socket.leave(roomId);
  const users = presenceService.remove(roomId, socket.id);
  socket.data = {};

  const leftMessage = createSystemMessage(roomId, `${senderName} left the room`);
  await messageRepository.create(leftMessage);

  io.to(roomId).emit('message:new', leftMessage);
  io.to(roomId).emit('user:left', {
    senderId,
    senderName,
    users
  });
}
