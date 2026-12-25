import { getUser } from "@/lib/auth";
import { setCartItem, viewCart } from "@/lib/cart";

export async function GET(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return Response.json(await viewCart(user));
}

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  try {
    return Response.json(await setCartItem(user, String(body?.dishId), Number(body?.quantity)));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
