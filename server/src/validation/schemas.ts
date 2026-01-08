import { z } from 'zod';

const SAFE_TEXT_REGEX = /^[\p{L}\p{N}\s._\-@]{1,}$/u;

export const createRoomSchema = z.object({
  name: z.string().trim().min(1).max(80),
  createdBy: z.string().trim().min(2).max(24).regex(SAFE_TEXT_REGEX, 'Invalid creator name'),
  isPrivate: z.boolean().optional().default(false)
});

export const resolveInviteQuerySchema = z.object({
  roomId: z.string().trim().min(6).max(40).optional(),
  token: z.string().trim().min(8).max(64).optional(),
  inviteUrl: z.string().trim().url().optional()
});

export const joinPayloadSchema = z
  .object({
    roomId: z.string().trim().min(6).max(40).optional(),
    token: z.string().trim().min(8).max(64).optional(),
    senderId: z.string().trim().min(6).max(64),
    username: z.string().trim().min(2).max(24).regex(SAFE_TEXT_REGEX, 'Invalid username')
  })
  .refine((payload) => Boolean(payload.roomId) || Boolean(payload.token), {
    message: 'Either roomId or token is required'
  });

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(500)
});

export const typingPayloadSchema = z.object({
  isTyping: z.boolean()
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type ResolveInviteQueryInput = z.infer<typeof resolveInviteQuerySchema>;
export type JoinPayloadInput = z.infer<typeof joinPayloadSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type TypingPayloadInput = z.infer<typeof typingPayloadSchema>;
