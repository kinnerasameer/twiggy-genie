import { getUser } from "@/lib/auth";
import { getMenu } from "@/lib/menu";

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await getMenu(user, new URL(req.url).searchParams.get("restaurantId") ?? ""));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 404 });
  }
}
