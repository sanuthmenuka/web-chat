# Terminal Internet Chat MVP

Production-ready MVP of a real-time internet chat application for terminal users.

- Server: Node.js + Express + Socket.IO + MongoDB driver
- Client: Node.js CLI + socket.io-client + Blessed
- IDs/tokens: Nano ID
- Config: dotenv

## Folder Structure

```text
.
├── server
│   ├── src
│   │   ├── db
│   │   ├── repositories
│   │   ├── routes
│   │   ├── services
│   │   ├── socket
│   │   ├── utils
│   │   ├── validation
│   │   ├── app.ts
│   │   ├── config.ts
│   │   ├── index.ts
│   │   └── types.ts
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
├── cli
│   ├── src
│   │   ├── api.ts
│   │   ├── chatSession.ts
│   │   ├── config.ts
│   │   ├── index.ts
│   │   ├── invite.ts
│   │   ├── sanitize.ts
│   │   ├── types.ts
│   │   └── ui.ts
│   ├── package.json
│   └── tsconfig.json
├── .env.example
├── package.json
├── tsconfig.base.json
└── README.md
```

## Features

### Server
- Express HTTP API
- Socket.IO real-time events
- `POST /api/rooms` room creation
- `GET /api/invites/resolve` invite validation/resolve
- `GET /api/health` health endpoint
- MongoDB startup retry and graceful shutdown
- Room persistence: `roomId`, `name`, `createdAt`, `createdBy`, optional `inviteToken`, `isPrivate`
- Message persistence: `roomId`, `messageId`, `senderId`, `senderName`, `body`, `timestamp`, `system`
- Recent message replay on join (`room:history`)
- Join/leave system messages
- Typing indicators
- Per-socket anti-spam rate limiting
- Input validation for HTTP and socket payloads
- MongoDB indexes:
  - unique `roomId`
  - unique sparse `inviteToken`
  - compound `roomId + timestamp`
- Optional TTL indexes with env variables
- Optional per-room retention cap with `MESSAGE_PERSISTENCE_LIMIT_PER_ROOM`

### CLI
- `chat create --name "Room name" --username alice`
- `chat create --name "Private" --username alice --private`
- `chat join https://YOUR_SERVER_DOMAIN/r/<roomId> --username bob`
- `chat join https://YOUR_SERVER_DOMAIN/join/<token> --username bob`
- Blessed terminal UI:
  - scrollable message panel
  - input box
  - status bar
  - room + user count header
- Slash commands:
  - `/help`
  - `/users`
  - `/leave`
  - `/history`
  - `/clear`
- Reconnect handling
- Terminal sanitization for displayed content

## Socket Events

- `room:join` (client -> server)
- `room:joined` (server -> client)
- `room:error` (server -> client)
- `message:send` (client -> server)
- `message:new` (server -> room)
- `user:typing` (client/server)
- `user:joined` (server -> room)
- `user:left` (server -> room)
- `room:history` (server -> client)

## Prerequisites

- Node.js 20+
- MongoDB Atlas cluster (or local MongoDB)

## Setup

1. Install dependencies:

```bash
npm install
```

2. Configure environment:

```bash
cp .env.example .env
# edit .env values, especially MONGODB_URI and SERVER_PUBLIC_URL
```

3. Build all packages:

```bash
npm run build
```

## Local Development

Run server:

```bash
npm run dev:server
```

Run CLI in another terminal:

```bash
npm run dev:cli -- create --name "General" --username alice
```

Join from another machine/network (using public server URL):

```bash
npm run dev:cli -- join https://YOUR_SERVER_DOMAIN/r/<roomId> --username bob
```

## Production Run

Server:

```bash
npm run start:server
```

CLI after build:

```bash
npm run start:cli -- join https://YOUR_SERVER_DOMAIN/r/<roomId> --username bob
```

## Deployment Notes

### Server deployment
1. Deploy `/server` to a public host (Render, Fly.io, Railway, ECS, VM, etc.).
2. Set env variables:
   - `PORT`
   - `HOST=0.0.0.0`
   - `SERVER_PUBLIC_URL=https://your-domain`
   - `MONGODB_URI`
   - `MONGODB_DB_NAME`
3. Ensure outbound access to MongoDB Atlas.
4. If using Atlas IP allow-list, allow deployment egress IPs.
5. Use HTTPS in front of the server (reverse proxy / load balancer).

### MongoDB Atlas
1. Create a cluster and database user.
2. Restrict network access to deployment IPs where possible.
3. Use TLS-enabled Atlas connection string in `MONGODB_URI`.
4. Monitor indexes and storage growth.

### Docker (server)

```bash
docker build -f server/Dockerfile -t terminal-chat-server .
docker run --env-file .env -p 3000:3000 terminal-chat-server
```

## Security and Robustness

- Username and message validation
- Message length limits
- Invite token validation for private rooms
- Nonexistent room protection
- Basic anti-spam per socket
- No hardcoded secrets
- Graceful shutdown of HTTP, Socket.IO, and MongoDB connections

## Optional E2E Smoke Test

1. Start server.
2. Terminal A:

```bash
npm run dev:cli -- create --name "Smoke" --username alice
```

3. Copy invite link output.
4. Terminal B (different machine/network if possible):

```bash
npm run dev:cli -- join <invite-link> --username bob
```

5. Verify:
- both see join system message
- messages sync both ways
- typing indicator appears
- `/users` returns both users
- disconnect/reconnect one client and verify recovery

## Extensibility

Current MVP uses session usernames only. You can add auth later by:
- attaching JWT verification middleware in Socket.IO handshake
- binding sender identity to auth claims
- adding room membership ACL collection in MongoDB
