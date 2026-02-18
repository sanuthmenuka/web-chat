FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json ./
COPY server/package.json ./server/package.json
COPY cli/package.json ./cli/package.json
RUN npm install --workspace server --include-workspace-root

FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.base.json ./
COPY server ./server
RUN npm run --workspace server build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/server/dist ./server/dist
COPY --from=deps /app/node_modules ./node_modules
COPY server/package.json ./server/package.json
WORKDIR /app/server
EXPOSE 3000
CMD ["node", "dist/index.js"]
