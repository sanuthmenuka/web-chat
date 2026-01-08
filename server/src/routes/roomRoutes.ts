import { Router } from 'express';
import { customAlphabet } from 'nanoid';
import { RoomRepository } from '../repositories/roomRepository';
import { RoomDoc } from '../types';
import { createRoomSchema } from '../validation/schemas';
import { sanitizeName } from '../utils/sanitize';

const roomIdGenerator = customAlphabet('1234567890abcdefghijklmnopqrstuvwxyz', 10);
const inviteTokenGenerator = customAlphabet('1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', 20);

export function buildRoomRouter(roomRepository: RoomRepository, publicUrl: string): Router {
  const router = Router();

  router.post('/rooms', async (req, res, next) => {
    try {
      const parsed = createRoomSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: 'VALIDATION_ERROR',
          details: parsed.error.flatten()
        });
      }

      const input = parsed.data;
      let room: RoomDoc | null = null;

      for (let attempt = 1; attempt <= 3; attempt += 1) {
        try {
          room = await roomRepository.create({
            roomId: roomIdGenerator(),
            name: sanitizeName(input.name),
            createdAt: new Date(),
            createdBy: sanitizeName(input.createdBy),
            inviteToken: input.isPrivate ? inviteTokenGenerator() : undefined,
            isPrivate: input.isPrivate
          });
          break;
        } catch (error) {
          const duplicateKeyError =
            typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            (error as { code?: number }).code === 11000;

          if (!duplicateKeyError || attempt === 3) {
            throw error;
          }
        }
      }

      if (!room) {
        throw new Error('Room creation failed after retries');
      }

      const inviteLink = room.isPrivate
        ? `${publicUrl}/join/${room.inviteToken}`
        : `${publicUrl}/r/${room.roomId}`;

      return res.status(201).json({
        room: {
          roomId: room.roomId,
          name: room.name,
          createdAt: room.createdAt,
          createdBy: room.createdBy,
          isPrivate: room.isPrivate
        },
        inviteLink
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/rooms/:roomId', async (req, res, next) => {
    try {
      const room = await roomRepository.findByRoomId(req.params.roomId);
      if (!room) {
        return res.status(404).json({ error: 'ROOM_NOT_FOUND' });
      }

      return res.json({
        room: {
          roomId: room.roomId,
          name: room.name,
          createdAt: room.createdAt,
          createdBy: room.createdBy,
          isPrivate: room.isPrivate
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
