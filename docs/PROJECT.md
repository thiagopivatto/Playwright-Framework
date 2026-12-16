# Thiago Pivatto

Test project created with **Universal QE**.

## Configured targets

- Web: `https://www.thiagopivatto.com/`
- API: `https://httpbin.org`
- Engine defaults: Playwright (Chromium) + API

## Run

```bash
npm run uqe -- config show
npm run uqe -- run
npm run uqe -- run api
```

## Change targets

```bash
npm run uqe -- config set --url https://my-app.com
npm run uqe -- config set --api-url https://api.my-app.com
```
