import { ChatUser } from '../types';

export class PresenceService {
  private roomUsers = new Map<string, Map<string, ChatUser>>();

  add(roomId: string, user: ChatUser): ChatUser[] {
    const usersBySocket = this.roomUsers.get(roomId) ?? new Map<string, ChatUser>();
    usersBySocket.set(user.socketId, user);
    this.roomUsers.set(roomId, usersBySocket);
    return Array.from(usersBySocket.values());
  }

  remove(roomId: string, socketId: string): ChatUser[] {
    const usersBySocket = this.roomUsers.get(roomId);
    if (!usersBySocket) {
      return [];
    }

    usersBySocket.delete(socketId);
    if (usersBySocket.size === 0) {
      this.roomUsers.delete(roomId);
      return [];
    }

    return Array.from(usersBySocket.values());
  }

  list(roomId: string): ChatUser[] {
    return Array.from(this.roomUsers.get(roomId)?.values() ?? []);
  }
}
