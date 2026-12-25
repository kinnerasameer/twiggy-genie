import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";

export const newToken = () => randomBytes(32).toString("hex");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function getUser(req: Request) {
  const token = req.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const { rows } = await db.query("SELECT * FROM users WHERE token_hash = $1", [hashToken(token)]);
  return rows[0] ?? null;
}
