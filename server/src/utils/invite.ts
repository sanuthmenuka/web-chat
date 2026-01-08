export interface ParsedInvite {
  roomId?: string;
  token?: string;
}

export function parseInvitePath(pathname: string): ParsedInvite {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length !== 2) {
    return {};
  }

  const [prefix, value] = segments;
  if (prefix === 'r') {
    return { roomId: value };
  }

  if (prefix === 'join') {
    return { token: value };
  }

  return {};
}

export function parseInviteUrl(inviteUrl: string): ParsedInvite {
  const url = new URL(inviteUrl);
  return parseInvitePath(url.pathname);
}
