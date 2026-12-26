import { getUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const { rows } = await db.query(
    `SELECT id, name, cuisine, rating, is_open, price_band FROM restaurants
     WHERE city = $1 AND ($2::text IS NULL OR cuisine ILIKE $2) AND rating >= $3
     ORDER BY rating DESC`,
    [user.city, q.get("cuisine"), Number(q.get("minRating")) || 0]
  );
  return Response.json(rows);
}
