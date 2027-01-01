import webpush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import { validPushSubscription } from "@/lib/portal/push-validation";

export async function notifyHelp(
  thread: string,
  source: string,
  only?: string,
) {
  const db = createAdminClient();
  let query = db.from("manakoa_owner_push").select("endpoint,subscription");
  if (only) query = query.eq("endpoint", only);
  const [{ data: devices }, { data: keys }] = await Promise.all([
    query,
    db
      .from("portal_push_config")
      .select("public_key,private_key")
      .eq("id", true)
      .single(),
  ]);
  if (!devices?.length || !keys) return false;
  const results = await Promise.all(
    devices.map(async ({ endpoint, subscription }) => {
      if (
        !validPushSubscription(subscription) ||
        subscription.endpoint !== endpoint
      )
        return false;
      let status = 0;
      try {
        const result = await webpush.sendNotification(
          subscription,
          JSON.stringify({
            id: "help-" + thread,
            title: thread
              ? "Manakoa · New chat"
              : "Manakoa · Test notification",
            body: thread
              ? source + " · Tap to reply."
              : "This device is ready for chat alerts.",
            href: "/dashboard/manakoa-help" + (thread ? "#" + thread : ""),
          }),
          {
            vapidDetails: {
              subject: "mailto:support@fundraisercommand.com",
              publicKey: keys.public_key,
              privateKey: keys.private_key,
            },
            urgency: "high",
            TTL: 3600,
            timeout: 8000,
          },
        );
        status = result.statusCode;
      } catch (e) {
        status = (e as { statusCode?: number }).statusCode || 0;
      }
      const table = db.from("manakoa_owner_push");
      if (status === 404 || status === 410)
        await table.delete().eq("endpoint", endpoint);
      else
        await table
          .update({
            last_status: status,
            last_attempt: new Date().toISOString(),
          })
          .eq("endpoint", endpoint);
      return status >= 200 && status < 300;
    }),
  );
  return results.some(Boolean);
}
