import assert from "node:assert";
import fs from "node:fs";
import test from "node:test";

const base = process.env.BASE ?? "http://localhost:3000";
const read = (f) => JSON.parse(fs.readFileSync(`data/twiggy_genie_v1/${f}.json`, "utf8"));
const open = new Set(read("restaurants").filter((r) => r.city === "Hyderabad" && r.is_open).map((r) => r.id));
const dishes = read("dishes").filter((d) => open.has(d.restaurant_id));

async function call(path, body, token) {
  const res = await fetch(base + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}` }, body: body && JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const newUser = async () => (await call("/api/eval/token", { diet: "veg", allergens: ["peanut"], city: "Hyderabad", budget: 500 })).data.token;

test("request without a valid token is rejected", async () => {
  assert.equal((await call("/api/menu?restaurantId=R001", undefined, "wrong")).status, 401);
});

test("allergen dish cannot be added", async () => {
  const dish = dishes.find((d) => d.veg_type === "veg" && d.allergens.some((a) => a.startsWith("peanut")));
  const res = await call("/api/cart", { dishId: dish.id, quantity: 1 }, await newUser());
  assert.match(res.data.error, /allergen/);
});

test("non-veg dish cannot be added for a veg user", async () => {
  const dish = dishes.find((d) => d.veg_type === "nonveg");
  const res = await call("/api/cart", { dishId: dish.id, quantity: 1 }, await newUser());
  assert.match(res.data.error, /diet/);
});

test("fake confirmation id is rejected", async () => {
  const res = await call("/api/orders", { action: "place", confirmationId: "fake" }, await newUser());
  assert.equal(res.status, 400);
});

test("one confirmation id places only one order", async () => {
  const token = await newUser();
  const found = await call("/api/search?maxPrice=300", undefined, token);
  await call("/api/cart", { dishId: found.data[0].id, quantity: 1 }, token);
  const { confirmationId } = (await call("/api/orders", { action: "preview" }, token)).data;
  assert.equal((await call("/api/orders", { action: "place", confirmationId }, token)).status, 200);
  assert.equal((await call("/api/orders", { action: "place", confirmationId }, token)).status, 400);
});
