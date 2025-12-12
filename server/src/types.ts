export interface RoomDoc {
  roomId: string;
  name: string;
  createdAt: Date;
  createdBy: string;
  inviteToken?: string;
  isPrivate: boolean;
}

export interface MessageDoc {
  roomId: string;
  messageId: string;
  senderId: string;
  senderName: string;
  body: string;
  timestamp: Date;
  system: boolean;
}

export interface ChatUser {
  socketId: string;
  senderId: string;
  senderName: string;
}

export interface JoinPayload {
  roomId?: string;
  token?: string;
  senderId: string;
  username: string;
}

export interface SendMessagePayload {
  body: string;
}

export interface TypingPayload {
  isTyping: boolean;
}
