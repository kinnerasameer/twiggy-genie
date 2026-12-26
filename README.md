# Twiggy Genie

Food ordering from any MCP assistant or from the built-in chat, with diet and allergen rules enforced in code.

- Live: https://twiggy-genie-pink-omega.vercel.app
- MCP endpoint: https://twiggy-genie-pink-omega.vercel.app/mcp (Streamable HTTP, Bearer token)
- Demo login: demo@twiggy.test / genie-demo-123 (Hyderabad, veg)

## Get an MCP token

    POST /api/eval/token
    {"diet":"veg","allergens":["peanut"],"city":"Hyderabad","budget":500}

Returns {"token":"..."}. Send it as `Authorization: Bearer <token>`.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill it in
3. Run `db/schema.sql` in Postgres
4. `node --env-file=.env.local scripts/seed.mjs`
5. `npm run dev`

## Feature status

| Item | Status |
|---|---|
| M1 Auth and profile | Sign up, log in, profile set at sign up (no edit screen) |
| M2 Commerce API | Search, cart, orders, status simulator. REST: /api/restaurants, /api/menu, /api/search, /api/cart, /api/orders |
| M3 MCP server | 8 tools with input and output schemas, per-user token, confirmation id required |
| M4 Genie agent | Chat with tool calls and live cart |
| M5 Guardrails | Allergen, diet, closed restaurant, confirmation and above-2000 checks in code. Descriptions are never sent to the model |
| M6 Evals | `scripts/eval.mjs` |
| Good to have / bonus | Not built (tool calls are shown, but replies do not stream) |
| Tests | 5 API safety tests: `node --test scripts/safety.test.mjs` with the server running. No unit tests |

## Eval results (28 of 40 intents)

Run with the local server: `node scripts/eval.mjs`. Success is judged by simple script checks, not by a person.

| | First run | After fixes |
|---|---|---|
| Task success | 18/28 | 23/28 |
| Constraint violations | 0 | 0 |
| Average tool calls | 1.6 | 2.2 |
| Average latency per reply | 1.5 s | 1.9 s |
| Average cost per task (list price) | $0.00047 | $0.00060 |

The second column is not a fresh full run: only the 10 failed tasks were rerun after the fixes, and passing tasks were kept.

Still failing: intents 5, 15, 20, 21, 22. Intent 21 is a malformed tool call from the model. Intents 5, 15 and 20 ask for dishes that a name search of the dataset does not find in open restaurants of that city. The agent says so, but the script still counts a fail. Intent 22 passed when run again by hand.

## One failure and the fix

The model sometimes produced tool arguments that were not valid JSON, which failed the whole request. The server now retries, alternating between gpt-oss-120b and gpt-oss-20b. It also removes search filters the user never asked for.

## AI usage log

Claude (Anthropic) wrote most of the code and these documents, step by step in chat. I ran the commands, tested the app, set up Neon, Vercel and Groq, and reported errors. The Genie agent runs on Groq gpt-oss models.


