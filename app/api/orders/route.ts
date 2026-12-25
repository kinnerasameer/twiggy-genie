import { getUser } from "@/lib/auth";
import { cancelOrder, placeOrder, previewOrder, trackOrder } from "@/lib/orders";

export async function POST(req: Request) {
  const user = await getUser(req);
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  try {
    if (body?.action === "preview") return Response.json(await previewOrder(user));
    if (body?.action === "place") {
      return Response.json(await placeOrder(user, String(body.confirmationId), body.confirmLargeOrder === true));
    }
    if (body?.action === "track") return Response.json(await trackOrder(user, Number(body.orderId)));
    if (body?.action === "cancel") return Response.json(await cancelOrder(user, Number(body.orderId)));
    throw new Error("Unknown action");
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
