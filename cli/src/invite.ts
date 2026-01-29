import { JoinTarget } from './types';

function parsePath(pathname: string): Pick<JoinTarget, 'roomId' | 'token'> {
  const parts = pathname.split('/').filter(Boolean);

  if (parts.length === 2 && parts[0] === 'r') {
    return { roomId: parts[1] };
  }

  if (parts.length === 2 && parts[0] === 'join') {
    return { token: parts[1] };
  }

  return {};
}

export function parseInviteInput(rawInput: string, fallbackServerUrl: string): JoinTarget {
  const input = rawInput.trim();

  if (input.startsWith('http://') || input.startsWith('https://')) {
    const url = new URL(input);
    const parsed = parsePath(url.pathname);

    if (!parsed.roomId && !parsed.token) {
      throw new Error('Invite URL must be in /r/<roomId> or /join/<token> format');
    }

    return {
      serverUrl: `${url.protocol}//${url.host}`,
      ...parsed
    };
  }

  if (input.startsWith('/')) {
    const parsed = parsePath(input);
    if (!parsed.roomId && !parsed.token) {
      throw new Error('Invalid invite path. Use /r/<roomId> or /join/<token>');
    }

    return {
      serverUrl: fallbackServerUrl,
      ...parsed
    };
  }

  if (!input || input.length < 6) {
    throw new Error('Invalid invite. Provide a full invite URL or a room id.');
  }

  return {
    serverUrl: fallbackServerUrl,
    roomId: input
  };
}
