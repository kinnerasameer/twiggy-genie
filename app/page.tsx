"use client";
import { useEffect, useState } from "react";

const box = "border border-gray-400 rounded px-3 py-2";

export default function Home() {
  const [token, setToken] = useState("");
  const [form, setForm] = useState({ email: "", password: "", address: "", city: "Hyderabad", diet: "veg", allergens: "", budget: "500" });
  const [messages, setMessages] = useState<any[]>([]);
  const [steps, setSteps] = useState<string[]>([]);
  const [cart, setCart] = useState<any>({ items: [], total: 0 });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setToken(localStorage.getItem("token") ?? ""), []);

  async function auth(action: string) {
    const res = await fetch("/api/auth", { method: "POST", body: JSON.stringify({ ...form, action }) });
    const data = await res.json();
    if (!res.ok) return setError(data.error);
    localStorage.setItem("token", data.token);
    setToken(data.token);
    setError("");
  }

  function logout() {
    localStorage.removeItem("token");
    setToken(""); setMessages([]); setSteps([]); setCart({ items: [], total: 0 });
  }

  async function send() {
    if (!text.trim() || busy) return;
    const next = [...messages, { role: "user", content: text }];
    setMessages(next); setText(""); setBusy(true); setError("");
    try {
      const res = await fetch("/api/chat", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ messages: next }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages([...next, ...data.added]);
      setSteps((s) => [...s, ...data.steps]);
      setCart(data.cart);
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  const field = (key: keyof typeof form, label: string, type = "text") => (
    <input className={box} type={type} placeholder={label} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );
  const select = (key: "city" | "diet", options: string[]) => (
    <select className={box} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
      {options.map((o) => <option key={o} className="text-black">{o}</option>)}
    </select>
  );

  if (!token) return (
    <main className="mx-auto flex max-w-sm flex-col gap-3 p-6">
      <h1 className="text-2xl font-bold">Twiggy Genie</h1>
      {field("email", "Email", "email")}
      {field("password", "Password (6+ characters)", "password")}
      <p>For sign up only:</p>
      {field("address", "Address")}
      {select("city", ["Hyderabad", "Bengaluru", "Mumbai", "Delhi", "Chennai", "Pune"])}
      {select("diet", ["veg", "jain", "eggetarian", "nonveg"])}
      {field("allergens", "Allergens, e.g. peanut, dairy")}
      {field("budget", "Budget in Rs", "number")}
      <button className={box} onClick={() => auth("signup")}>Sign up</button>
      <button className={box} onClick={() => auth("login")}>Log in</button>
      <p className="text-red-500">{error}</p>
    </main>
  );

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:flex-row">
      <section className="flex flex-1 flex-col gap-3">
        <div className="flex justify-between">
          <h1 className="text-2xl font-bold">Twiggy Genie</h1>
          <button className={box} onClick={logout}>Log out</button>
        </div>
        {messages.filter((m) => m.role !== "tool" && m.content).map((m, i) => (
          <p key={i} className={`${box} whitespace-pre-wrap ${m.role === "user" ? "self-end" : ""}`}>{m.content}</p>
        ))}
        {busy && <p>Thinking...</p>}
        <p className="text-red-500">{error}</p>
        <div className="flex gap-2">
          <input className={`${box} flex-1`} value={text} placeholder="Something spicy under 300" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          <button className={box} onClick={send}>Send</button>
        </div>
      </section>
      <aside className="flex flex-col gap-3 md:w-72">
        <div className={box}>
          <h2 className="font-bold">Cart</h2>
          {cart.items.map((i: any) => <p key={i.dish_id}>{i.quantity} x {i.name} - Rs {i.price * i.quantity}</p>)}
          <p className="font-bold">Total: Rs {cart.total}</p>
        </div>
        <details className={box} open>
          <summary>Tool calls</summary>
          {steps.map((s, i) => <p key={i} className="break-all text-xs">{s}</p>)}
        </details>
      </aside>
    </main>
  );
}
