import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { hashToken, newToken } from "@/lib/auth";
import { db } from "@/lib/db";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const DIETS = ["veg", "jain", "eggetarian", "nonveg"];
const hash = (password: string, salt: string) => scryptSync(password, salt, 32).toString("hex");
const fail = (error: string) => Response.json({ error }, { status: 400 });

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const email = String(b?.email ?? "").trim().toLowerCase();
  const password = String(b?.password ?? "");
  if (!email.includes("@") || password.length < 6) return fail("Enter an email and a password of 6+ characters");
  const token = newToken();

  if (b.action === "login") {
    const { rows: [u] } = await db.query("SELECT id, password_hash FROM users WHERE email = $1", [email]);
    const [salt, saved] = (u?.password_hash ?? "").split(":");
    if (!saved || !timingSafeEqual(Buffer.from(saved, "hex"), Buffer.from(hash(password, salt), "hex"))) {
      return fail("Wrong email or password");
    }
    await db.query("UPDATE users SET token_hash = $1 WHERE id = $2", [hashToken(token), u.id]);
    return Response.json({ token });
  }

  if (!CITIES.includes(b.city) || !DIETS.includes(b.diet) || !(Number(b.budget) > 0)) return fail("Check city, diet and budget");
  const salt = randomBytes(16).toString("hex");
  const allergens = String(b.allergens ?? "").split(",").map((a) => a.trim().toLowerCase()).filter(Boolean);
  try {
    await db.query(
      `INSERT INTO users (email, password_hash, token_hash, address, city, diet, allergens, budget, lat, lng)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, avg(lat), avg(lng) FROM restaurants WHERE city = $5`,
      [email, `${salt}:${hash(password, salt)}`, hashToken(token), String(b.address ?? ""), b.city, b.diet, allergens, Math.round(Number(b.budget))]
    );
  } catch {
    return fail("Could not sign up. Is this email already registered?");
  }
  return Response.json({ token });
}
