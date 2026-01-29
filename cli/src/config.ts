import dotenv from 'dotenv';

dotenv.config();

function readString(name: string, fallback: string): string {
  return (process.env[name] ?? fallback).trim();
}

function readNumber(name: string, fallback: number): number {
  const value = process.env[name];
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const cliConfig = {
  defaultServerUrl: readString('CHAT_SERVER_URL', 'http://localhost:3000').replace(/\/$/, ''),
  requestTimeoutMs: readNumber('CHAT_REQUEST_TIMEOUT_MS', 8000)
};
