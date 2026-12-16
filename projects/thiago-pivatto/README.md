# Thiago Pivatto website

System under test for https://www.thiagopivatto.com/

## Tests

| Path | Style |
|------|--------|
| `tests/web/*.ts` | Programmed (TypeScript) |
| `tests/api/*.ts` | Programmed API |
| `tests/nl/*.md` | Natural language (instant step runner, no AI required) |

## Commands

```bash
npm run uqe -- project use thiago-pivatto
npm run uqe -- run
npm run uqe -- run nl tests/nl/home-smoke.md
npm run uqe -- generate tests/nl/home-smoke.md
```
