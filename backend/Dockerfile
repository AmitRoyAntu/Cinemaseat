# syntax=docker/dockerfile:1.7
# ---------- deps stage ----------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

# ---------- runtime stage ----------
FROM node:20-alpine AS runtime
WORKDIR /app

# tini for clean PID-1 signal handling
RUN apk add --no-cache tini wget

# Non-root user
RUN addgroup -S app && adduser -S app -G app

ENV NODE_ENV=production \
    PORT=5001 \
    RUN_DIRECT=true

# Copy production node_modules from deps stage
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --chown=app:app package.json ./
COPY --chown=app:app src ./src

USER app
EXPOSE 5001

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:5001/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/app.js"]

