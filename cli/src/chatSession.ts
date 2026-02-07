import { io, Socket } from 'socket.io-client';
import { nanoid } from 'nanoid';
import { sanitizeForTerminal } from './sanitize';
import { JoinTarget, ChatMessage, UserInfo } from './types';
import { TerminalUI } from './ui';

interface ChatSessionOptions {
  serverUrl: string;
  username: string;
  joinTarget: JoinTarget;
  roomNameHint?: string;
}

interface JoinResultPayload {
  room: {
    roomId: string;
    name: string;
    isPrivate: boolean;
  };
  users: Array<{ senderId: string; senderName: string }>;
}

function formatTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function renderMessage(message: ChatMessage): string {
  const sender = sanitizeForTerminal(message.senderName || 'unknown');
  const body = sanitizeForTerminal(message.body || '');
  const time = formatTime(message.timestamp);

  if (message.system) {
    return `[${time}] * ${body}`;
  }

  return `[${time}] ${sender}: ${body}`;
}

function validateUsername(username: string): string {
  const clean = sanitizeForTerminal(username);
  if (!/^[\w .@-]{2,24}$/.test(clean)) {
    throw new Error('Username must be 2-24 chars and only use letters, numbers, spaces, ., -, _, @');
  }
  return clean;
}

export class ChatSession {
  private readonly ui = new TerminalUI();
  private readonly senderId = nanoid(12);
  private readonly username: string;
  private readonly socket: Socket;
  private readonly joinPayload: { roomId?: string; token?: string; senderId: string; username: string };

  private users = new Map<string, string>();
  private messages = new Map<string, ChatMessage>();
  private joined = false;
  private isLeaving = false;
  private typingTimeout?: NodeJS.Timeout;
  private resolveRun?: () => void;
  private currentRoomId?: string;
  private currentRoomName?: string;
  private finalized = false;

  constructor(private readonly options: ChatSessionOptions) {
    this.username = validateUsername(options.username);
    this.joinPayload = {
      roomId: options.joinTarget.roomId,
      token: options.joinTarget.token,
      senderId: this.senderId,
      username: this.username
    };

    this.socket = io(options.serverUrl, {
      transports: ['websocket'],
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 5000,
      timeout: 8000
    });
  }

  async run(): Promise<void> {
    this.ui.start({
      onSubmit: (value) => this.handleInput(value),
      onExit: () => this.leave(),
      onInputChanged: (value) => this.handleTyping(value)
    });

    this.bindSocketEvents();

    this.ui.setHeader(this.options.roomNameHint ?? '-', 0);
    this.ui.setStatus(`connecting to ${this.options.serverUrl}`, 'warn');
    this.ui.appendMessage('Type /help for commands.');

    this.socket.connect();

    await new Promise<void>((resolve) => {
      this.resolveRun = resolve;
    });
  }

  private bindSocketEvents(): void {
    this.socket.on('connect', () => {
      this.ui.setStatus('connected; joining room', 'ok');
      this.socket.emit('room:join', this.joinPayload);
    });

    this.socket.on('connect_error', (error) => {
      this.ui.setStatus('server unreachable; retrying', 'error');
      this.ui.appendMessage(`Connection error: ${sanitizeForTerminal(error.message)}`);
    });

    this.socket.io.on('reconnect_attempt', (attempt) => {
      this.ui.setStatus(`reconnecting (attempt ${attempt})`, 'warn');
    });

    this.socket.io.on('reconnect', () => {
      this.ui.setStatus('reconnected', 'ok');
    });

    this.socket.on('disconnect', (reason) => {
      if (this.isLeaving) {
        this.ui.setStatus('left room', 'warn');
        this.finalizeRun();
      } else {
        this.ui.setStatus(`disconnected: ${reason}`, 'warn');
      }
    });

    this.socket.on('room:error', (payload: { code?: string; message?: string }) => {
      const code = sanitizeForTerminal(payload.code ?? 'UNKNOWN_ERROR');
      const message = sanitizeForTerminal(payload.message ?? 'Unknown room error');
      this.ui.setStatus(`error ${code}`, 'error');
      this.ui.appendMessage(`[error] ${message}`);

      if (code === 'ROOM_NOT_FOUND' || code === 'INVALID_INVITE') {
        this.leave();
      }
    });

    this.socket.on('room:history', (payload: { messages: ChatMessage[] }) => {
      this.ui.appendMessage('--- recent history ---');
      for (const message of payload.messages) {
        if (!this.messages.has(message.messageId)) {
          this.messages.set(message.messageId, message);
          this.ui.appendMessage(renderMessage(message));
        }
      }
      this.ui.appendMessage('--- end history ---');
    });

    this.socket.on('room:joined', (payload: JoinResultPayload) => {
      this.joined = true;
      this.currentRoomId = payload.room.roomId;
      this.currentRoomName = payload.room.name;
      this.users.clear();

      for (const user of payload.users) {
        this.users.set(user.senderId, user.senderName);
      }

      this.ui.setHeader(`${payload.room.name} (${payload.room.roomId})`, this.users.size);
      this.ui.setStatus('joined', 'ok');
      this.ui.appendMessage(`Joined room ${sanitizeForTerminal(payload.room.name)}.`);
    });

    this.socket.on('message:new', (message: ChatMessage) => {
      if (this.messages.has(message.messageId)) {
        return;
      }

      this.messages.set(message.messageId, message);
      this.ui.appendMessage(renderMessage(message));
    });

    this.socket.on('user:typing', (payload: { senderName: string; isTyping: boolean }) => {
      if (!payload.isTyping) {
        this.ui.setTyping('');
        return;
      }

      const sender = sanitizeForTerminal(payload.senderName);
      if (sender !== this.username) {
        this.ui.setTyping(`${sender} is typing...`);
      }
    });

    this.socket.on('user:joined', (payload: { users?: UserInfo[] }) => {
      this.applyUsers(payload.users);
    });

    this.socket.on('user:left', (payload: { users?: UserInfo[] }) => {
      this.applyUsers(payload.users);
    });
  }

  private handleInput(rawValue: string): void {
    const value = rawValue.trim();
    if (!value) {
      return;
    }

    if (value.startsWith('/')) {
      this.runCommand(value);
      return;
    }

    if (!this.joined) {
      this.ui.appendMessage('[warn] You are not joined yet.');
      return;
    }

    this.socket.emit('message:send', { body: value });
    this.socket.emit('user:typing', { isTyping: false });
  }

  private handleTyping(value: string): void {
    if (!this.joined) {
      return;
    }

    const isTyping = value.trim().length > 0;
    this.socket.emit('user:typing', { isTyping });

    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }

    if (isTyping) {
      this.typingTimeout = setTimeout(() => {
        this.socket.emit('user:typing', { isTyping: false });
      }, 1200);
    }
  }

  private runCommand(commandLine: string): void {
    const [command] = commandLine.split(' ');

    if (command === '/help') {
      this.ui.appendMessage('Commands: /help /users /leave /history /clear');
      return;
    }

    if (command === '/users') {
      const userList = Array.from(this.users.values()).map((name) => sanitizeForTerminal(name));
      this.ui.appendMessage(`Online users (${userList.length}): ${userList.join(', ') || '-'}`);
      return;
    }

    if (command === '/leave') {
      this.leave();
      return;
    }

    if (command === '/history') {
      const all = Array.from(this.messages.values());
      const recent = all.slice(-20);
      this.ui.appendMessage(`Recent messages (${recent.length}):`);
      for (const message of recent) {
        this.ui.appendMessage(renderMessage(message));
      }
      return;
    }

    if (command === '/clear') {
      this.ui.clearMessages();
      return;
    }

    this.ui.appendMessage(`[warn] Unknown command: ${sanitizeForTerminal(commandLine)}`);
  }

  private applyUsers(users?: UserInfo[]): void {
    if (!users) {
      return;
    }

    this.users.clear();
    for (const user of users) {
      this.users.set(user.senderId, user.senderName);
    }

    const roomLabel = this.currentRoomName
      ? `${this.currentRoomName} (${this.currentRoomId ?? '-'})`
      : this.currentRoomId ?? this.joinPayload.roomId ?? '-';

    this.ui.setHeader(roomLabel, this.users.size);
  }

  private leave(): void {
    if (this.isLeaving) {
      return;
    }

    this.isLeaving = true;
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }

    if (this.socket.connected) {
      this.socket.emit('room:leave');
    }
    this.socket.disconnect();

    if (!this.socket.connected) {
      this.finalizeRun();
    }
  }

  private finalizeRun(): void {
    if (this.finalized) {
      return;
    }
    this.finalized = true;
    this.ui.destroy();
    const resolve = this.resolveRun;
    this.resolveRun = undefined;
    resolve?.();
  }
}
