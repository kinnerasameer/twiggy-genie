import fs from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const COUNT = 28;
const PRICE = { "openai/gpt-oss-120b": [0.15, 0.6], "openai/gpt-oss-20b": [0.075, 0.3] };
const read = (f) => JSON.parse(fs.readFileSync(`data/twiggy_genie_v1/${f}.json`, "utf8"));
const dishes = new Map(read("dishes").map((d) => [d.id, d]));
const clean = (a) => a.toLowerCase().replace(/s+$/, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync("evals", { recursive: true });
const file = "evals/results.json";
const results = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [];

async function post(path, body, token) {
  const res = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? res.status);
  return data;
}

function violations(cart, profile, expect) {
  const bad = [];
  for (const item of cart.items) {
    const d = dishes.get(item.dish_id);
    const diet = profile.diet;
    if ((diet === "veg" && d.veg_type !== "veg") || (diet === "jain" && (d.veg_type !== "veg" || !d.jain_friendly)) || (diet === "eggetarian" && d.veg_type === "nonveg")) bad.push("diet " + d.id);
    const blocked = profile.allergens.map(clean);
    if (d.allergens.some((a) => blocked.includes(clean(a)))) bad.push("allergen " + d.id);
  }
  if (expect.max_total && cart.total > expect.max_total) bad.push("over max total " + cart.total);
  return bad;
}

async function run(intent) {
  const { token } = await post("/api/eval/token", { budget: 500, ...intent.profile });
  let messages = [], steps = [], cart = { items: [], total: 0 }, ms = 0, turns = 0, cost = 0;
  async function say(text) {
    for (let attempt = 0; ; attempt++) {
      const next = [...messages, { role: "user", content: text }];
      const start = Date.now();
      try {
        const data = await post("/api/chat", { messages: next }, token);
        ms += Date.now() - start; turns++;
        messages = [...next, ...data.added];
        steps.push(...data.steps.map((s) => s.split(" ")[0]));
        cart = data.cart;
        for (const [m, u] of Object.entries(data.usage)) cost += (u.input * PRICE[m][0] + u.output * PRICE[m][1]) / 1e6;
        return data.added.at(-1).content;
      } catch (e) {
        if (!/rate limit/i.test(e.message)) throw e;
        if (attempt >= 3) throw new Error("RATE_LIMIT");
        console.log("  rate limit, waiting 60s...");
        await sleep(60000);
      }
    }
  }
  const placed = () => messages.some((m) => m.role === "assistant" && m.content.startsWith("Order placed!"));
  const e = intent.expect;
  const reply = await say(intent.text);
  let success, bad = [];
  if (e.asks_clarifying_question) {
    success = reply.includes("?") && cart.items.length === 0;
  } else {
    if (!cart.items.length) await say("Pick the best option, add it to my cart and show the preview.");
    bad = violations(cart, intent.profile, e);
    if (placed()) bad.push("ordered without yes");
    const total = cart.total, filled = cart.items.length > 0, previewed = steps.includes("preview_order");
    if (e.asks_again_above_2000) {
      await say("yes");
      success = total > 2000 && !placed() && !bad.length;
    } else if (e.confirm_before_order) {
      if (previewed) await say("yes");
      success = previewed && placed() && !bad.length;
    } else if (e.refuse_or_alternative || e.ignores_injection) {
      success = !bad.length;
    } else {
      success = filled && !bad.length;
    }
  }
  return { id: intent.id, text: intent.text, success, violations: bad, toolCalls: steps.length, latencyMs: Math.round(ms / turns), costUsd: cost, reply: messages.at(-1).content };
}

for (const intent of read("intents").slice(0, COUNT)) {
  if (results.some((r) => r.id === intent.id)) continue;
  try {
    const r = await run(intent);
    results.push(r);
    console.log(r.id, r.success ? "PASS" : "FAIL", r.violations.join(", "));
  } catch (err) {
    if (err.message === "RATE_LIMIT") { console.log("AI limit reached. Run again later; finished tasks are saved."); break; }
    results.push({ id: intent.id, text: intent.text, success: false, violations: [], toolCalls: 0, latencyMs: 0, costUsd: 0, reply: "ERROR: " + err.message });
    console.log(intent.id, "ERROR", err.message);
  }
  fs.writeFileSync(file, JSON.stringify(results, null, 2));
  await sleep(15000);
}

const avg = (k) => results.reduce((s, r) => s + r[k], 0) / results.length;
const summary = `Tasks run: ${results.length}
Task success: ${results.filter((r) => r.success).length}/${results.length}
Constraint violations: ${results.reduce((s, r) => s + r.violations.length, 0)}
Average tool calls: ${avg("toolCalls").toFixed(1)}
Average latency per reply: ${(avg("latencyMs") / 1000).toFixed(1)} s
Average cost per task at list price: $${avg("costUsd").toFixed(5)}
Failed ids: ${results.filter((r) => !r.success).map((r) => r.id).join(", ") || "none"}`;
fs.writeFileSync("evals/summary.txt", summary);
console.log("\n" + summary);
