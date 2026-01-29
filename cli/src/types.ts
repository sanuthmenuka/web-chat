export interface RoomInfo {
  roomId: string;
  name: string;
  isPrivate: boolean;
}

export interface UserInfo {
  senderId: string;
  senderName: string;
}

export interface ChatMessage {
  roomId: string;
  messageId: string;
  senderId: string;
  senderName: string;
  body: string;
  timestamp: string | Date;
  system: boolean;
}

export interface JoinTarget {
  roomId?: string;
  token?: string;
  serverUrl: string;
}

export interface ResolvedInvite {
  room: {
    roomId: string;
    name: string;
    createdAt: string;
    createdBy: string;
    isPrivate: boolean;
  };
  join: {
    roomId: string;
    token?: string;
  };
}
