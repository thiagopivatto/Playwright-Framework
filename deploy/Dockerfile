# Universal QE — local/self-host image (dashboard + API + CLI)
FROM node:22-bookworm-slim

WORKDIR /app

RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ca-certificates \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    xdg-utils \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
COPY apps ./apps
COPY packages ./packages
COPY engines ./engines
COPY scripts ./scripts
COPY tests ./tests
COPY config ./config
COPY README.md ./

RUN npm install \
  && node scripts/build-all.mjs \
  && npx playwright install-deps chromium \
  && npx playwright install chromium \
  && mkdir -p .uqe/evidence .uqe/history .uqe/reports .uqe/data .uqe/secrets .uqe/store .uqe/audit \
  && printf '%s\n' \
    'project:' \
    '  name: Universal QE' \
    '  slug: universal-qe' \
    '  application: Universal QE' \
    'defaultEngine: playwright' \
    'activeEnvironment: local' \
    'environments:' \
    '  local:' \
    '    baseUrl: https://example.com/' \
    '    apiBaseUrl: https://httpbin.org' \
    '    variables: {}' \
    'engines:' \
    '  playwright:' \
    '    browser: chromium' \
    '    headless: true' \
    '    screenshotOnFinish: true' \
    '  api:' \
    '    timeoutMs: 30000' \
    '  database:' \
    '    driver: sqlite' \
    '    database: .uqe/data/local.db' \
    '    allowWrite: false' \
    '    timeoutMs: 15000' \
    'ai:' \
    '  enabled: false' \
    > .uqe/config.yaml

ENV UQE_DASHBOARD_PORT=4173
ENV UQE_API_PORT=4174
EXPOSE 4173 4174

CMD ["node", "apps/dashboard/server.mjs"]
