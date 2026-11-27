FROM node:24.24.0-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm run build && pnpm prune --prod && chown -R node:node .next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["pnpm", "start"]
