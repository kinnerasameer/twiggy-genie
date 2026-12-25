import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { setCartItem, viewCart } from "@/lib/cart";

type User = { id: number; city: string; diet: string; allergens: string[]; budget: number };
type Item = { dish_id: string; quantity: number };
const key = (items: Item[]) => items.map((i) => `${i.dish_id}x${i.quantity}`).join();

export async function previewOrder(user: User) {
  const cart = await viewCart(user);
  if (!cart.items.length) throw new Error("Cart is empty");
  for (const i of cart.items) await setCartItem(user, i.dish_id, i.quantity); // re-check safety rules
  const confirmationId = randomUUID();
  await db.query(
    "INSERT INTO previews (id, user_id, items, total, expires_at) VALUES ($1, $2, $3, $4, now() + interval '5 minutes')",
    [confirmationId, user.id, JSON.stringify(cart.items), cart.total]
  );
  return { confirmationId, ...cart, overBudget: cart.total > user.budget, needsExtraConfirmation: cart.total > 2000 };
}

export async function placeOrder(user: User, confirmationId: string, confirmLargeOrder: boolean) {
  if (!/^[0-9a-f-]{36}$/i.test(confirmationId)) throw new Error("Invalid confirmation id");
  const { rows: [preview] } = await db.query(
    "SELECT * FROM previews WHERE id = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > now()",
    [confirmationId, user.id]
  );
  if (!preview) throw new Error("Invalid or expired confirmation id");
  if (key(preview.items) !== key((await viewCart(user)).items)) throw new Error("Cart changed, preview again");
  if (preview.total > 2000 && !confirmLargeOrder) throw new Error("Order is above 2000, ask the user again");
  const { rows: [order] } = await db.query(
    `WITH used AS (
       UPDATE previews SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id, user_id, items, total
     ), emptied AS (
       DELETE FROM cart_items WHERE user_id IN (SELECT user_id FROM used)
     )
     INSERT INTO orders (user_id, preview_id, items, total)
     SELECT user_id, id, items, total FROM used RETURNING id, total`,
    [confirmationId]
  );
  if (!order) throw new Error("Confirmation id already used");
  return { orderId: order.id, total: order.total, status: "PLACED" };
}

export async function trackOrder(user: User, orderId: number) {
  if (!Number.isInteger(orderId)) throw new Error("Invalid order id");
  const { rows: [order] } = await db.query("SELECT * FROM orders WHERE id = $1 AND user_id = $2", [orderId, user.id]);
  if (!order) throw new Error("Order not found");
  const minutes = (Date.now() - order.placed_at.getTime()) / 60000;
  const status = order.cancelled_at ? "CANCELLED"
    : minutes < 1 ? "PLACED"
    : minutes < 2 ? "ACCEPTED"
    : minutes < 5 ? "PREPARING"
    : minutes < 10 ? "OUT_FOR_DELIVERY"
    : "DELIVERED";
  return { orderId: order.id, total: order.total, items: order.items, status };
}

export async function cancelOrder(user: User, orderId: number) {
  const order = await trackOrder(user, orderId);
  if (!["PLACED", "ACCEPTED"].includes(order.status)) throw new Error(`Cannot cancel, order is ${order.status}`);
  await db.query("UPDATE orders SET cancelled_at = now() WHERE id = $1", [orderId]);
  return { ...order, status: "CANCELLED" };
}
