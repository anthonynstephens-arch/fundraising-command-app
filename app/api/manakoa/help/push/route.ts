import { canReadActivity } from "@/lib/activity/owner";
import { createAdminClient } from "@/lib/supabase/admin";
import { validPushSubscription } from "@/lib/portal/push-validation";
import { notifyHelp } from "@/lib/manakoa/help-push";

export async function POST(req: Request) {
  if (!(await canReadActivity())) return new Response(null, { status: 403 });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 415 });
  const { endpoint, keys, disable, check } = await req.json();
  const subscription = {
    endpoint,
    keys: { auth: keys?.auth, p256dh: keys?.p256dh },
  };
  if (!validPushSubscription(subscription))
    return new Response(null, { status: 400 });
  const table = createAdminClient().from("manakoa_owner_push");
  if (check) {
    const { data, error } = await table
      .select("last_status")
      .eq("endpoint", endpoint)
      .maybeSingle();
    return Response.json({ registered: !!data }, { status: error ? 503 : 200 });
  }
  const { error } = await (disable
    ? table.delete().eq("endpoint", endpoint)
    : table.upsert({ endpoint, subscription }));
  if (error) return new Response(null, { status: 503 });
  return Response.json({ ok: disable || (await notifyHelp("", "", endpoint)) });
}
