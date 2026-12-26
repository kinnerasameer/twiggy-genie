import { db } from "@/lib/db";

type User = { diet: string; allergens: string[] };

export async function getMenu(user: User, restaurantId: string) {
  const { rows: [r] } = await db.query("SELECT is_open FROM restaurants WHERE id = $1", [restaurantId]);
  if (!r) throw new Error("Restaurant not found");
  const blocked = user.allergens.map((a) => a.toLowerCase().replace(/s+$/, ""));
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
}
