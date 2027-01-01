import { cookies } from "next/headers";
import { member, cookie, stores, digest } from "./server";
import { createAdminClient } from "@/lib/supabase/admin";
export const validEmail = (s: string) =>
  s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export async function profile(source: string) {
  const jar = await cookies();
  const ids = jar
    .getAll()
    .filter((c) => /^__Host-mk-[a-f0-9-]{36}$/.test(c.name))
    .map((c) => c.name.slice("__Host-mk-".length));
  if (!ids.length) return null;
  const { data, error } = await createAdminClient()
    .from("campaigns")
    .select("id,slug")
    .in("id", ids)
    .in("slug", stores)
    .eq("status", "active");
  if (error) throw error;
  const matches = data.filter(
    (c) =>
      source === "Manakoa" ||
      c.slug === (source.startsWith("Volleyball") ? stores[0] : stores[1]),
  );
  if (matches.length !== 1) return null;
  const c = matches[0],
    p = await member(c.id);
  if (!p) return null;
  const name = [p.first_name, p.last_name].filter(Boolean).join(" ");
  const label =
    (c.slug === stores[0] ? "Volleyball" : "Flag Football") + " #" + p.jersey;
  return {
    name,
    label,
    email: String(p.parent_email || "").trim(),
    session: digest("help:" + jar.get(cookie(c.id))!.value),
  };
}
