import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { getUser } from "@/lib/auth";
import { setCartItem, viewCart } from "@/lib/cart";
import { db } from "@/lib/db";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "@/lib/orders";
import { searchDishes } from "@/lib/search";

const dish = z.object({ id: z.string(), name: z.string(), price: z.number(), spice_level: z.number() });
const item = z.object({ dish_id: z.string(), name: z.string(), price: z.number(), quantity: z.number(), restaurant_id: z.string() });
const cart = { items: z.array(item), total: z.number() };
const order = { orderId: z.number(), total: z.number(), status: z.string() };

async function run(fn: () => Promise<object>) {
  try {
    const data = (await fn()) as Record<string, unknown>;
    return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
  } catch (e) {
    return { content: [{ type: "text" as const, text: (e as Error).message }], isError: true };
  }
}

function buildServer(user: any) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });

  server.registerTool("search_restaurants", {
    description: "Find open restaurants in the user's city with dishes that are safe for the user's diet and allergens. Prices are in rupees.",
    inputSchema: {
      dish: z.string().optional().describe("Word in the dish name, e.g. biryani"), cuisine: z.string().optional().describe("Only if the user names a cuisine"), veg: z.boolean().optional(), maxPrice: z.number().int().optional(),
      minRating: z.number().optional(), maxEta: z.number().int().optional(), minSpice: z.number().int().optional(),
    },
    outputSchema: {
      restaurants: z.array(z.object({ id: z.string(), name: z.string(), rating: z.number(), eta_minutes: z.number(), dishes: z.array(dish) })),
    },
  }, (filters) => run(async () => {
    const found = new Map<string, any>();
    for (const d of await searchDishes(user, filters)) {
      const r = found.get(d.restaurant_id) ?? { id: d.restaurant_id, name: d.restaurant, rating: d.rating, eta_minutes: d.eta_minutes, dishes: [] };
      if (r.dishes.length < 5) r.dishes.push({ id: d.id, name: d.name, price: d.price, spice_level: d.spice_level });
      found.set(r.id, r);
    }
    return { restaurants: [...found.values()].slice(0, 8) };
  }));

  server.registerTool("get_menu", {
    description: "Menu of one restaurant, showing only dishes safe for the user.",
    inputSchema: { restaurantId: z.string() },
    outputSchema: { isOpen: z.boolean(), dishes: z.array(dish) },
  }, ({ restaurantId }) => run(async () => {
    const { rows: [r] } = await db.query("SELECT is_open FROM restaurants WHERE id = $1", [restaurantId]);
    if (!r) throw new Error("Restaurant not found");
    const blocked = user.allergens.map((a: string) => a.toLowerCase().replace(/s+$/, ""));
    const { rows } = await db.query(
      `SELECT id, name, price, spice_level FROM dishes WHERE restaurant_id = $1
         AND ($2 <> 'veg' OR veg_type = 'veg')
         AND ($2 <> 'jain' OR (veg_type = 'veg' AND jain_friendly))
         AND ($2 <> 'eggetarian' OR veg_type IN ('veg', 'egg'))
         AND NOT EXISTS (SELECT 1 FROM unnest(allergens) a WHERE rtrim(lower(a), 's') = ANY($3::text[]))
       ORDER BY id`,
      [restaurantId, user.diet, blocked]
    );
    return { isOpen: r.is_open, dishes: rows };
  }));

  server.registerTool("add_to_cart", {
    description: "Set the quantity of a dish in the cart. Quantity 0 removes it.",
    inputSchema: { dishId: z.string(), quantity: z.number().int().min(0) },
    outputSchema: cart,
  }, ({ dishId, quantity }) => run(() => setCartItem(user, dishId, quantity)));

  server.registerTool("view_cart", { description: "Show the cart.", inputSchema: {}, outputSchema: cart },
    () => run(() => viewCart(user)));

  server.registerTool("preview_order", {
    description: "Preview the cart and get a confirmation id. Show this to the user and wait for a yes.",
    inputSchema: {},
    outputSchema: { confirmationId: z.string(), ...cart, overBudget: z.boolean(), needsExtraConfirmation: z.boolean() },
  }, () => run(() => previewOrder(user)));

  server.registerTool("place_order", {
    description: "Place the order, only after the user said yes to the preview. Above 2000 rupees, ask again and set confirmLargeOrder.",
    inputSchema: { confirmationId: z.string(), confirmLargeOrder: z.boolean().optional() },
    outputSchema: order,
  }, ({ confirmationId, confirmLargeOrder }) => run(() => placeOrder(user, confirmationId, confirmLargeOrder === true)));

  server.registerTool("track_order", {
    description: "Get the status of an order.",
    inputSchema: { orderId: z.number().int() },
    outputSchema: { ...order, items: z.array(item) },
  }, ({ orderId }) => run(() => trackOrder(user, orderId)));

  server.registerTool("cancel_order", {
    description: "Cancel an order that is not yet being prepared.",
    inputSchema: { orderId: z.number().int() },
    outputSchema: { ...order, items: z.array(item) },
  }, ({ orderId }) => run(() => cancelOrder(user, orderId)));

  return server;
}

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer(user).connect(transport);
  return transport.handleRequest(req);
}

