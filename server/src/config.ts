import dotenv from 'dotenv';

dotenv.config();

function readString(name: string, defaultValue?: string): string {
  const value = process.env[name] ?? defaultValue;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function readNumber(name: string, defaultValue: number): number {
  const value = process.env[name];
  if (!value) {
    return defaultValue;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid number for ${name}: ${value}`);
  }
  return parsed;
}

function readOptionalNumber(name: string): number | undefined {
  const value = process.env[name];
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid number for ${name}: ${value}`);
  }
  return parsed;
}

export const config = {
  host: readString('HOST', '0.0.0.0'),
  port: readNumber('PORT', 3000),
  publicUrl: readString('SERVER_PUBLIC_URL', 'http://localhost:3000').replace(/\/$/, ''),
  mongoUri: readString('MONGODB_URI'),
  mongoDbName: readString('MONGODB_DB_NAME', 'terminal_chat'),
  mongoConnectMaxRetries: readNumber('MONGO_CONNECT_MAX_RETRIES', 20),
  mongoConnectRetryMs: readNumber('MONGO_CONNECT_RETRY_MS', 2000),
  messageHistoryLimit: readNumber('MESSAGE_HISTORY_LIMIT', 50),
  maxMessageLength: readNumber('MAX_MESSAGE_LENGTH', 500),
  maxUsernameLength: readNumber('MAX_USERNAME_LENGTH', 24),
  rateLimitCount: readNumber('RATE_LIMIT_COUNT', 8),
  rateLimitWindowMs: readNumber('RATE_LIMIT_WINDOW_MS', 4000),
  messagePersistenceLimitPerRoom: readOptionalNumber('MESSAGE_PERSISTENCE_LIMIT_PER_ROOM'),
  messageTtlDays: readOptionalNumber('MESSAGE_TTL_DAYS'),
  roomTtlDays: readOptionalNumber('ROOM_TTL_DAYS')
};
