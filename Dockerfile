FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server ./dist-server
COPY --from=builder /app/data/twiggy_genie_v1 ./data/twiggy_genie_v1
RUN mkdir -p /data
ENV DATABASE_PATH=/data/twiggy.db
EXPOSE 3000
CMD ["node", "dist-server/index.js"]
