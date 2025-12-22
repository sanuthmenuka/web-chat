import { MongoClient, Db, Collection } from 'mongodb';
import { config } from '../config';
import { MessageDoc, RoomDoc } from '../types';

export class MongoService {
  private client: MongoClient;
  private db?: Db;

  constructor() {
    this.client = new MongoClient(config.mongoUri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      connectTimeoutMS: 10000,
      serverSelectionTimeoutMS: 10000
    });
  }

  async connectWithRetry(): Promise<void> {
    let attempt = 0;

    while (attempt < config.mongoConnectMaxRetries) {
      attempt += 1;
      try {
        await this.client.connect();
        this.db = this.client.db(config.mongoDbName);
        await this.ensureIndexes();
        console.log(`[mongo] Connected on attempt ${attempt}`);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`[mongo] Connection attempt ${attempt} failed: ${message}`);
        if (attempt >= config.mongoConnectMaxRetries) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, config.mongoConnectRetryMs));
      }
    }
  }

  get rooms(): Collection<RoomDoc> {
    return this.getDb().collection<RoomDoc>('rooms');
  }

  get messages(): Collection<MessageDoc> {
    return this.getDb().collection<MessageDoc>('messages');
  }

  getDb(): Db {
    if (!this.db) {
      throw new Error('MongoDB is not connected');
    }
    return this.db;
  }

  async close(): Promise<void> {
    await this.client.close();
    console.log('[mongo] Connection closed');
  }

  private async ensureIndexes(): Promise<void> {
    const rooms = this.getDb().collection<RoomDoc>('rooms');
    const messages = this.getDb().collection<MessageDoc>('messages');

    await rooms.createIndex({ roomId: 1 }, { unique: true });
    await rooms.createIndex({ inviteToken: 1 }, { unique: true, sparse: true });
    await messages.createIndex({ roomId: 1, timestamp: -1 });

    if (config.roomTtlDays && config.roomTtlDays > 0) {
      await rooms.createIndex(
        { createdAt: 1 },
        { expireAfterSeconds: Math.floor(config.roomTtlDays * 24 * 60 * 60), name: 'ttl_rooms_createdAt' }
      );
    }

    if (config.messageTtlDays && config.messageTtlDays > 0) {
      await messages.createIndex(
        { timestamp: 1 },
        {
          expireAfterSeconds: Math.floor(config.messageTtlDays * 24 * 60 * 60),
          name: 'ttl_messages_timestamp'
        }
      );
    }
  }
}
