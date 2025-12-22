import { MongoService } from '../db/mongo';
import { RoomDoc } from '../types';

export class RoomRepository {
  constructor(private readonly mongo: MongoService) {}

  async create(room: RoomDoc): Promise<RoomDoc> {
    await this.mongo.rooms.insertOne(room);
    return room;
  }

  async findByRoomId(roomId: string): Promise<RoomDoc | null> {
    return this.mongo.rooms.findOne({ roomId });
  }

  async findByInviteToken(inviteToken: string): Promise<RoomDoc | null> {
    return this.mongo.rooms.findOne({ inviteToken });
  }
}
