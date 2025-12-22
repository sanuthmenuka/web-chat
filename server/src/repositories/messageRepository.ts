import { config } from '../config';
import { MongoService } from '../db/mongo';
import { MessageDoc } from '../types';

export class MessageRepository {
  constructor(private readonly mongo: MongoService) {}

  async create(message: MessageDoc): Promise<MessageDoc> {
    await this.mongo.messages.insertOne(message);
    await this.enforceRoomLimit(message.roomId);
    return message;
  }

  async recentByRoom(roomId: string, limit = config.messageHistoryLimit): Promise<MessageDoc[]> {
    const docs = await this.mongo.messages
      .find({ roomId })
      .sort({ timestamp: -1 })
      .limit(limit)
      .toArray();

    return docs.reverse();
  }

  private async enforceRoomLimit(roomId: string): Promise<void> {
    const limit = config.messagePersistenceLimitPerRoom;
    if (!limit || limit < 1) {
      return;
    }

    const newestWithinLimit = await this.mongo.messages
      .find({ roomId })
      .sort({ timestamp: -1 })
      .skip(limit - 1)
      .limit(1)
      .next();

    if (!newestWithinLimit) {
      return;
    }

    await this.mongo.messages.deleteMany({
      roomId,
      timestamp: { $lt: newestWithinLimit.timestamp }
    });
  }
}
