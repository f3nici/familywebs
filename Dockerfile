# syntax=docker/dockerfile:1

# Familywebs: a static single-page app. Stage 1 builds it with Vite, stage 2
# serves the built files with nginx.
#
# Both base images are pinned by digest so a build cannot silently pick up a
# different image under the same tag. Dependabot (.github/dependabot.yml)
# proposes the update when a tag moves, as a pull request that CI tests.

# ----------------------------------------------------------------------------
# Stage 1: build
# ----------------------------------------------------------------------------
# The output is the same static files on every platform, so this stage runs
# natively on the build machine instead of under emulation.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# The time zone ages are worked out in (STANDARDS.md section 10). The app is
# static files, so it is fixed at build time.
ARG APP_TZ=Australia/Perth
RUN VITE_TZ="$APP_TZ" npm run build

# ----------------------------------------------------------------------------
# Stage 2: serve
# ----------------------------------------------------------------------------
# nginx-unprivileged runs the whole server as uid 101. The slim variant leaves
# out the optional modules (njs, xslt, image-filter, geoip) and the libraries
# they pull in.
FROM nginxinc/nginx-unprivileged:1.31-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7

LABEL org.opencontainers.image.title="Familywebs" \
      org.opencontainers.image.description="Interactive family tree app, served by nginx." \
      org.opencontainers.image.source="https://github.com/f3nici/familywebs" \
      org.opencontainers.image.licenses="PolyForm-Noncommercial-1.0.0"

USER root

# apk upgrade applies every Alpine security fix released since the base image
# was built. The app's files belong to root, so nginx (uid 101) can read them
# but a bug in nginx cannot rewrite them.
RUN apk upgrade --no-cache \
    && rm -f /etc/nginx/conf.d/default.conf \
    && mkdir -p /var/www/html

COPY --from=build /app/dist/ /var/www/html/
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template

USER 101

# PORT is the port nginx listens on inside the container. The filter keeps the
# template step away from nginx's own $variables.
ENV PORT=8080 \
    NGINX_ENVSUBST_FILTER="^PORT\$"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider "http://127.0.0.1:${PORT}/healthz" || exit 1
