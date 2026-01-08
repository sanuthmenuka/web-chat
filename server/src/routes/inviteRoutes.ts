import { Router } from 'express';
import { RoomRepository } from '../repositories/roomRepository';
import { parseInviteUrl } from '../utils/invite';
import { resolveInviteQuerySchema } from '../validation/schemas';

export function buildInviteRouter(roomRepository: RoomRepository): Router {
  const router = Router();

  router.get('/invites/resolve', async (req, res, next) => {
    try {
      const parsed = resolveInviteQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }

      let { roomId, token, inviteUrl } = parsed.data;

      if (inviteUrl) {
        const parsedInvite = parseInviteUrl(inviteUrl);
        roomId = parsedInvite.roomId;
        token = parsedInvite.token;
      }

      if (!roomId && !token) {
        return res.status(400).json({ error: 'INVALID_INVITE' });
      }

      const room = token
        ? await roomRepository.findByInviteToken(token)
        : await roomRepository.findByRoomId(roomId as string);

      if (!room) {
        return res.status(404).json({ error: 'INVITE_NOT_FOUND' });
      }

      return res.json({
        room: {
          roomId: room.roomId,
          name: room.name,
          createdAt: room.createdAt,
          createdBy: room.createdBy,
          isPrivate: room.isPrivate
        },
        join: {
          roomId: room.roomId,
          token: token ?? undefined
        }
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
