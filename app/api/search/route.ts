import { getUser } from "@/lib/auth";
import { searchDishes } from "@/lib/search";

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const num = (key: string) => (q.get(key) ? Number(q.get(key)) : undefined);
  return Response.json(await searchDishes(user, {
    cuisine: q.get("cuisine") ?? undefined,
    veg: q.get("veg") === "true",
    maxPrice: num("maxPrice"),
    minRating: num("minRating"),
    maxEta: num("maxEta"),
    minSpice: num("minSpice"),
  }));
}
