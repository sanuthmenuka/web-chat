#!/usr/bin/env node
import { Command } from 'commander';
import { ChatApiClient } from './api';
import { ChatSession } from './chatSession';
import { cliConfig } from './config';
import { parseInviteInput } from './invite';

function validateRoomName(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new Error('Room name must be between 2 and 80 characters');
  }
  return trimmed;
}

function validateUsername(value: string): string {
  const trimmed = value.trim();
  if (!/^[\w .@-]{2,24}$/.test(trimmed)) {
    throw new Error('Username must be 2-24 chars and only use letters, numbers, spaces, ., -, _, @');
  }
  return trimmed;
}

async function startSession(args: {
  serverUrl: string;
  username: string;
  roomId?: string;
  token?: string;
  roomNameHint?: string;
}): Promise<void> {
  const session = new ChatSession({
    serverUrl: args.serverUrl,
    username: args.username,
    joinTarget: {
      serverUrl: args.serverUrl,
      roomId: args.roomId,
      token: args.token
    },
    roomNameHint: args.roomNameHint
  });

  await session.run();
}

const program = new Command();

program
  .name('chat')
  .description('Terminal real-time internet chat CLI')
  .version('0.1.0');

program
  .command('create')
  .description('Create a new chat room')
  .requiredOption('--name <name>', 'Room name')
  .requiredOption('--username <username>', 'Your username')
  .option('--private', 'Create a private room with invite token', false)
  .option('--server <url>', 'Server base URL, e.g. https://chat.example.com')
  .option('--no-auto-join', 'Do not auto-join room after creation')
  .action(async (options: {
    name: string;
    username: string;
    private: boolean;
    server?: string;
    autoJoin: boolean;
  }) => {
    const serverUrl = (options.server ?? cliConfig.defaultServerUrl).replace(/\/$/, '');

    try {
      const api = new ChatApiClient(serverUrl, cliConfig.requestTimeoutMs);
      const room = await api.createRoom({
        name: validateRoomName(options.name),
        createdBy: validateUsername(options.username),
        isPrivate: Boolean(options.private)
      });

      console.log(`Room created: ${room.room.name} (${room.room.roomId})`);
      console.log(`Invite link: ${room.inviteLink}`);

      if (!options.autoJoin) {
        return;
      }

      const parsedInvite = parseInviteInput(room.inviteLink, serverUrl);

      await startSession({
        serverUrl: parsedInvite.serverUrl,
        username: options.username,
        roomId: parsedInvite.roomId,
        token: parsedInvite.token,
        roomNameHint: room.room.name
      });
    } catch (error) {
      console.error(ChatApiClient.describeError(error));
      process.exit(1);
    }
  });

program
  .command('join')
  .description('Join a room using invite link')
  .argument('<invite>', 'Invite link in /r/<roomId> or /join/<token> format')
  .requiredOption('--username <username>', 'Your username')
  .option('--server <url>', 'Fallback server URL for plain room IDs')
  .action(async (invite: string, options: { username: string; server?: string }) => {
    const fallbackServer = (options.server ?? cliConfig.defaultServerUrl).replace(/\/$/, '');

    try {
      const parsedInvite = parseInviteInput(invite, fallbackServer);
      const api = new ChatApiClient(parsedInvite.serverUrl, cliConfig.requestTimeoutMs);

      const resolved = await api.resolveInvite({
        roomId: parsedInvite.roomId,
        token: parsedInvite.token,
        inviteUrl: invite.startsWith('http') ? invite : undefined
      });

      if (resolved.room.isPrivate && !parsedInvite.token) {
        throw new Error('Private room requires an invite token URL: /join/<token>');
      }

      await startSession({
        serverUrl: parsedInvite.serverUrl,
        username: validateUsername(options.username),
        roomId: resolved.join.roomId,
        token: parsedInvite.token,
        roomNameHint: resolved.room.name
      });
    } catch (error) {
      console.error(ChatApiClient.describeError(error));
      process.exit(1);
    }
  });

program.parseAsync(process.argv);
