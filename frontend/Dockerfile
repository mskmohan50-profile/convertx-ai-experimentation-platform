# Build stage only. Runtime image contains static files, no source and no secrets.
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# These are public/client-side values only. Never pass an organisation Api-Key here:
# the Flagsmith Management API token is backend-only and must not enter this image.
ARG VITE_API_URL=http://localhost:8000
ARG VITE_FLAGSMITH_ENVIRONMENT_KEY=""
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_FLAGSMITH_ENVIRONMENT_KEY=$VITE_FLAGSMITH_ENVIRONMENT_KEY
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
