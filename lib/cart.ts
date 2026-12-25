import { db } from "@/lib/db";

type User = { id: number; city: string; diet: string; allergens: string[] };
const clean = (a: string) => a.toLowerCase().replace(/s+$/, "");

export async function viewCart(user: User) {
  const { rows } = await db.query(
    `SELECT d.id AS dish_id, d.name, d.price, c.quantity, d.restaurant_id
     FROM cart_items c JOIN dishes d ON d.id = c.dish_id WHERE c.user_id = $1 ORDER BY d.id`,
    [user.id]
  );
  return { items: rows, total: rows.reduce((sum, i) => sum + i.price * i.quantity, 0) };
}

export async function setCartItem(user: User, dishId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 0) throw new Error("Invalid quantity");
  if (quantity === 0) {
    await db.query("DELETE FROM cart_items WHERE user_id = $1 AND dish_id = $2", [user.id, dishId]);
    return viewCart(user);
  }
  const { rows: [dish] } = await db.query(
    `SELECT d.*, r.city, r.is_open FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id WHERE d.id = $1`,
    [dishId]
  );
  if (!dish) throw new Error("Dish not found");
  if (dish.city !== user.city) throw new Error("Restaurant is not in your city");
  if (!dish.is_open) throw new Error("Restaurant is closed");

  const dietOk =
    user.diet === "nonveg" ||
    (user.diet === "eggetarian" && dish.veg_type !== "nonveg") ||
    (user.diet === "veg" && dish.veg_type === "veg") ||
    (user.diet === "jain" && dish.veg_type === "veg" && dish.jain_friendly);
  if (!dietOk) throw new Error("This dish breaks your diet");

  const blocked = user.allergens.map(clean);
  if (dish.allergens.some((a: string) => blocked.includes(clean(a)))) {
    throw new Error("This dish contains your allergen");
  }

  const cart = await viewCart(user);
  if (cart.items.some((i) => i.restaurant_id !== dish.restaurant_id)) {
    throw new Error("Cart has items from another restaurant");
  }
  await db.query(
    `INSERT INTO cart_items (user_id, dish_id, quantity) VALUES ($1, $2, $3)
     ON CONFLICT (user_id, dish_id) DO UPDATE SET quantity = $3`,
    [user.id, dishId, quantity]
  );
  return viewCart(user);
}
