# syntax=docker/dockerfile:1
FROM node:24-alpine AS base
RUN npm i -g pnpm@12.25.1
WORKDIR /repo

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm turbo run build --filter=@kuchbhi/api...
RUN pnpm --filter=@kuchbhi/api deploy --prod /out

FROM node:24-alpine AS runner
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]
