import {notifyHelp} from "@/lib/manakoa/help-push";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { canReadActivity } from "@/lib/activity/owner";
import { emailSender, emailTransport } from "@/lib/portal/email-transport";

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const fail = (status: number) => Response.json({ error: true }, { status });
const sources = [
  "Manakoa",
  "Volleyball",
  "Flag Football",
  "Volleyball designer",
  "Flag Football designer",
];
async function handle(req: Request) {
  const url = new URL(req.url);
  const staff = url.searchParams.has("owner");
  if (staff && !(await canReadActivity())) return fail(403);
  const key = req.headers.get("x-chat") || "";
  if (!/^[a-f0-9]{64}$/.test(key)) return fail(400);
  const thread = staff ? key : hash(key);
  const table = () => createAdminClient().from("manakoa_help");
  if (req.method === "GET") {
    const { data, error } = await table()
      .select("id,body,staff,created_at,source")
      .eq("thread", thread)
      .order("id", { ascending: false })
      .limit(100);
    return error
      ? fail(503)
      : Response.json(data.reverse(), {
          headers: { "Cache-Control": "private, no-store" },
        });
  }
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return fail(415);
  const input = await req.json().catch(() => null);
  const body = typeof input?.body === "string" ? input.body.trim() : "";
  let source = input?.source;
  if (!body || body.length > 1500) return fail(400);
  let client = null;
  if (staff) {
    const { data } = await table()
      .select("source")
      .eq("thread", thread)
      .limit(1)
      .maybeSingle();
    if (!data) return fail(404);
    source = data.source;
  } else {
    if (!sources.includes(source)) return fail(400);
    client = hash(
      req.headers.get("x-vercel-forwarded-for") ||
        req.headers.get("x-real-ip") ||
        "unknown",
    );
    const { count, error } = await table()
      .select("id", { head: true, count: "exact" })
      .eq("client", client)
      .gte("created_at", new Date(Date.now() - 60000).toISOString());
    if (error) return fail(503);
    if ((count || 0) >= 10) return fail(429);
  }
  const { error } = await table().insert({
    thread,
    source,
    body,
    staff,
    client,
  });
  if (error) return fail(503);
  if (!staff) {
    const push = notifyHelp(thread,source).catch(()=>false);
    try {
      const sender = emailSender();
      const info = await emailTransport().sendMail({
        from: sender.from,
        to: sender.bcc,
        priority: "high",
        subject: "Manakoa help · " + source + " · " + thread.slice(0, 6),
        text:
          body +
          "\n\nReply in Fundraiser Command\nhttps://www.fundraisercommand.com/dashboard/manakoa-help#" +
          thread,
      });
      if (!info.accepted.length) throw Error();
      await push;
    } catch {
      console.error("Manakoa alert failed", thread.slice(0, 6));
      return Response.json({ alertFailed: !(await push) });
    }
  }
  return Response.json({ ok: true });
}
export { handle as GET, handle as POST };
