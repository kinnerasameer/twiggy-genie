import { db } from "@/lib/db";
import { hashToken, newToken } from "@/lib/auth";

const DIETS = ["veg", "jain", "eggetarian", "nonveg"];

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { diet, allergens, city, budget } = body ?? {};
  if (!DIETS.includes(diet) || !Array.isArray(allergens) || typeof city !== "string" || !(budget > 0)) {
    return Response.json({ error: "Invalid profile" }, { status: 400 });
  }
  const token = newToken();
  await db.query(
    `INSERT INTO users (token_hash, city, diet, allergens, budget, lat, lng)
     SELECT $1, $2, $3, $4, $5, avg(lat), avg(lng) FROM restaurants WHERE city = $2`,
    [hashToken(token), city, diet, allergens.map((a) => String(a).toLowerCase()), Math.round(budget)]
  );
  return Response.json({ token });
}
