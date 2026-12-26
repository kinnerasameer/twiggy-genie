import { db } from "@/lib/db";

type User = { city: string; diet: string; allergens: string[]; lat: number; lng: number };
export type Filters = { cuisine?: string; veg?: boolean; maxPrice?: number; minRating?: number; maxEta?: number; minSpice?: number; dish?: string };

export async function searchDishes(user: User, f: Filters) {
  const blocked = user.allergens.map((a) => a.toLowerCase().replace(/s+$/, ""));
  const { rows } = await db.query(
    `SELECT * FROM (
       SELECT d.id, d.name, d.price, d.spice_level, r.id AS restaurant_id, r.name AS restaurant, r.rating,
         d.prep_minutes + CEIL(2.4 * 12742 * ASIN(SQRT(
           POWER(SIN(RADIANS(r.lat - $1::float8) / 2), 2) +
           COS(RADIANS($1::float8)) * COS(RADIANS(r.lat)) * POWER(SIN(RADIANS(r.lng - $2::float8) / 2), 2)
         )))::int AS eta_minutes
       FROM dishes d JOIN restaurants r ON r.id = d.restaurant_id
       WHERE r.city = $3 AND r.is_open
         AND ($4 <> 'veg' OR d.veg_type = 'veg')
         AND ($4 <> 'jain' OR (d.veg_type = 'veg' AND d.jain_friendly))
         AND ($4 <> 'eggetarian' OR d.veg_type IN ('veg', 'egg'))
         AND NOT EXISTS (SELECT 1 FROM unnest(d.allergens) a WHERE rtrim(lower(a), 's') = ANY($5::text[]))
         AND ($6::text IS NULL OR r.cuisine ILIKE $6)
         AND (NOT $7::boolean OR d.veg_type = 'veg')
         AND ($8::int IS NULL OR d.price <= $8)
         AND ($9::real IS NULL OR r.rating >= $9)
         AND ($10::int IS NULL OR d.spice_level >= $10) AND ($12::text IS NULL OR d.name ~* $12)
     ) x
     WHERE ($11::int IS NULL OR eta_minutes <= $11)
     ORDER BY rating DESC, price LIMIT 500`,
    [user.lat, user.lng, user.city, user.diet, blocked, f.cuisine ?? null, f.veg ?? false,
     f.maxPrice ?? null, f.minRating ?? null, f.minSpice ?? null, f.maxEta ?? null, f.dish ? (/dessert|sweet/i.test(f.dish) ? "brownie|custard|gulab|rasmalai|chikki" : f.dish.replace(/[^a-z0-9 ]/gi, "").replace(/biriyani|biriani|briyani/gi, "biryani")) : null]
  );
  return rows;
}






