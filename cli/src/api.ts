import axios, { AxiosInstance } from 'axios';
import { ResolvedInvite } from './types';

export class ChatApiClient {
  private readonly client: AxiosInstance;

  constructor(baseUrl: string, timeoutMs: number) {
    this.client = axios.create({
      baseURL: baseUrl.replace(/\/$/, ''),
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  async createRoom(input: {
    name: string;
    createdBy: string;
    isPrivate: boolean;
  }): Promise<{ room: { roomId: string; name: string; isPrivate: boolean }; inviteLink: string }> {
    const response = await this.client.post('/api/rooms', input);
    return response.data;
  }

  async resolveInvite(input: {
    roomId?: string;
    token?: string;
    inviteUrl?: string;
  }): Promise<ResolvedInvite> {
    const response = await this.client.get('/api/invites/resolve', {
      params: {
        roomId: input.roomId,
        token: input.token,
        inviteUrl: input.inviteUrl
      }
    });

    return response.data;
  }

  static describeError(error: unknown): string {
    if (axios.isAxiosError(error)) {
      if (error.response?.data?.error) {
        return `Server error: ${error.response.data.error}`;
      }
      if (error.code === 'ECONNABORTED') {
        return 'Request timed out while contacting server';
      }
      if (error.message.includes('Network Error')) {
        return 'Cannot reach server. Check server URL and network access.';
      }
    }

    return error instanceof Error ? error.message : 'Unknown error';
  }
}
