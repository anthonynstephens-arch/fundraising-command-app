import { advise, needsHuman } from "@/lib/manakoa/help-ai";
export const maxDuration = 60;
import sharp from "sharp";
import { profile, validEmail } from "@/lib/manakoa/help-contact";
import { notifyHelp } from "@/lib/manakoa/help-push";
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
  if (req.method === "GET" && url.searchParams.has("profile")) {
    const source = url.searchParams.get("profile") || "";
    if (!sources.includes(source)) return fail(400);
    const p = await profile(source);
    return Response.json(
      p
        ? {
            name: p.name,
            label: p.label,
            session: p.session,
            saved: validEmail(p.email),
          }
        : {},
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  if (staff && req.method === "GET" && url.searchParams.has("image")) {
    const id = url.searchParams.get("image");
    if (!id || !/^\d+$/.test(id)) return fail(400);
    const { data } = await createAdminClient()
      .from("manakoa_help")
      .select("screenshot")
      .eq("id", id)
      .maybeSingle();
    if (!data?.screenshot) return fail(404);
    return new Response(
      new Uint8Array(Buffer.from(data.screenshot, "base64")),
      {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  }
  const key = req.headers.get("x-chat") || "";
  if (!/^[a-f0-9]{64}$/.test(key)) return fail(400);
  const thread = staff ? key : hash(key);
  const table = () => createAdminClient().from("manakoa_help");
  if (req.method === "GET") {
    const { data, error } = await table()
      .select(
        staff
          ? "id,body,staff,ai,human,created_at,source,has_image,handoff_note,contact_name,contact_email,player_label"
          : "id,body,staff,ai,human,created_at,source,has_image",
      )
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
  const resume = !staff && input?.resume === true;
  const body = resume
    ? "AI resumed. What can I help with?"
    : typeof input?.body === "string"
      ? input.body.trim()
      : "";
  let source = input?.source;
  if (!body || body.length > 1500) return fail(400);
  let contact_name = null,
    contact_email = null,
    player_label = null,
    screenshot = null;
  let client = null;
  if (staff) {
    const { data } = await table()
      .select("source,contact_name,contact_email,player_label")
      .eq("thread", thread)
      .limit(1)
      .maybeSingle();
    if (!data) return fail(404);
    source = data.source;
    ({ contact_name, contact_email, player_label } = data);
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
    const p = await profile(source);
    if ((input.session || "") !== (p?.session || "")) return fail(409);
    contact_name =
      p?.name || (typeof input.name === "string" ? input.name.trim() : "");
    contact_email =
      (typeof input.email === "string" ? input.email.trim() : "") ||
      p?.email ||
      "";
    player_label = p?.label || null;
    if (
      !contact_name ||
      contact_name.length > 120 ||
      /[\r\n]/.test(contact_name) ||
      !validEmail(contact_email)
    )
      return fail(422);
    if (!resume && input.image) {
      if (typeof input.image !== "string" || input.image.length > 3000000)
        return fail(413);
      try {
        const img = sharp(Buffer.from(input.image, "base64"), {
          limitInputPixels: 12000000,
        });
        if ((await img.metadata()).format !== "jpeg") return fail(415);
        screenshot = (
          await img
            .resize(2000, 2000, { fit: "inside", withoutEnlargement: true })
            .jpeg({ quality: 88 })
            .toBuffer()
        ).toString("base64");
      } catch {
        return fail(415);
      }
    }
  }
  const prior = await table()
    .select("id,resumed")
    .eq("thread", thread)
    .or("resumed.eq.true,human.eq.true,and(staff.eq.true,ai.eq.false)")
    .order("id", { ascending: false })
    .limit(1);
  const paused = !!prior.data?.length && !prior.data[0].resumed;
  if (resume) {
    if (prior.error) return fail(503);
    if (!paused) return Response.json({ ok: true });
    const { error } = await table().insert({
      thread,
      source,
      body,
      client,
      contact_name,
      contact_email,
      player_label,
      resumed: true,
      staff: true,
      ai: true,
    });
    return error ? fail(503) : Response.json({ ok: true });
  }
  const human =
    staff ||
    !!prior.error ||
    paused ||
    input.ai !== true ||
    input.human === true ||
    needsHuman(body);
  const { error, data: sent } = await table()
    .insert({
      human,
      thread,
      source,
      body,
      staff,
      client,
      contact_name,
      contact_email,
      player_label,
      screenshot,
    })
    .select("id")
    .single();
  if (error) return fail(503);
  if (!staff) {
    let note = paused ? "Customer follow-up" : "Customer requested a person";
    if (!human) {
      try {
        const result = await advise(
          thread,
          source,
          body,
          screenshot,
          !!player_label,
        );
        const { data: latest } = await table()
          .select("id")
          .eq("thread", thread)
          .order("id", { ascending: false })
          .limit(1)
          .single();
        if (latest && latest.id !== sent.id) return Response.json({ ok: true });
        if (latest && !result.human && result.answer) {
          const saved = await table().insert({
            thread,
            source,
            body: result.answer,
            staff: true,
            ai: true,
            contact_name,
            contact_email,
            player_label,
          });
          if (!saved.error) return Response.json({ ok: true, ai: true });
        }
        note = result.summary || "Needs staff review";
      } catch (e) {
        console.error(
          "Manakoa AI fallback",
          e instanceof Error && /^Gateway [0-9]+$/.test(e.message)
            ? e.message
            : "unavailable",
        );
        note = "AI unavailable. Please reply directly.";
      }
    }
    await table().update({ human: true, handoff_note: note }).eq("id", sent.id);
    const push = notifyHelp(thread, source).catch(() => false);
    try {
      const sender = emailSender();
      const info = await emailTransport().sendMail({
        from: sender.from,
        to: sender.bcc,
        priority: "high",
        subject:
          "Manakoa · Human help needed · " +
          source +
          " · " +
          thread.slice(0, 6),
        text:
          note +
          "\n\n" +
          contact_name +
          " <" +
          contact_email +
          "> " +
          (player_label || "") +
          "\n" +
          body +
          (screenshot ? "\nScreenshot attached in Help." : "") +
          "\n\nReply in Fundraiser Command\nhttps://www.fundraisercommand.com/manakoa-help#" +
          thread,
      });
      if (!info.accepted.length) throw Error();
      await push;
    } catch {
      console.error("Manakoa alert failed", thread.slice(0, 6));
      return Response.json({ human: true, alertFailed: !(await push) });
    }
  }
  return Response.json({ ok: true, human: true });
}
export { handle as GET, handle as POST };
