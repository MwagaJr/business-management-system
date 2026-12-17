# syntax=docker/dockerfile:1
#
# Web image: the Angular build served by Nginx, which also forwards API traffic to PHP-FPM.
# Build from the repository root:
#   docker build -f docker/nginx/Dockerfile -t meridian-web .

# ---- Build the Angular app ------------------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./
# `prebuild` generates the icon sprite, then `ng build` writes dist/frontend/browser.
RUN npm run build

# ---- Serve it ---------------------------------------------------------------------------
FROM nginx:1.28-alpine AS runtime

COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

HEALTHCHECK --interval=10s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
