# Example: basic Universal QE workflow

## Setup

```bash
npm run setup
npm run init
```

## Configure

```bash
npm run uqe -- config set --url https://www.thiagopivatto.com/
npm run uqe -- config set --api-url https://httpbin.org
```

Or open the dashboard: `npm run dashboard`

## Run

```bash
npm run run:all
npm run uqe -- report --junit
npm run uqe -- integrate status
npm run uqe -- ai status
```

## API

```bash
npm run serve
# Authorization: Bearer $(type .uqe\secrets\api-token)
curl -H "Authorization: Bearer <token>" http://127.0.0.1:4174/v1/health
curl -H "Authorization: Bearer <token>" http://127.0.0.1:4174/v1/projects
```
