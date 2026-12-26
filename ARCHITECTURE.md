# Architecture

```mermaid
flowchart LR
  U[User] --> W[Genie web page]
  W --> C[/api/chat agent/]
  C --> G[Groq LLM]
  C --> M[/mcp server/]
  X[Any MCP assistant] --> M
  M --> L[lib: search, cart, orders]
  R[REST API] --> L
  L --> D[(Neon Postgres)]
```

One Next.js app on Vercel. The web agent is an MCP client of our own server, so it and outside assistants follow the same rules.

## Data model

- restaurants, dishes: seeded from the dataset
- users: email, scrypt password hash, token hash, city, location, diet, allergens, budget
- cart_items: one row per user and dish, one restaurant per cart
- previews: confirmation id, items, total, 5 minute expiry, used_at
- orders: unique preview_id, so one confirmation gives at most one order

## Why the confirmation id lives in code

A prompt can be ignored or manipulated. place_order needs an unused, unexpired preview that belongs to the user and still matches the cart. The web agent also blocks place_order unless the latest message is a yes.

## Ask or act

The model asks one question when the request is vague. Code limits what it can do: unsafe dishes are filtered from search and rejected by the cart.

## Trade-offs

- Order status is calculated from elapsed time, so no background worker is needed on serverless.
- The user location is the centre of the city's restaurants; addresses are not geocoded. ETA is prep time plus 2.4 minutes per km.
- One active token per user: logging in again replaces it.
- An outside MCP client sets confirmLargeOrder itself; the server cannot see that the human really said yes.
- Free LLM limits can slow or stop the chat. A smaller model is used as a fallback.
