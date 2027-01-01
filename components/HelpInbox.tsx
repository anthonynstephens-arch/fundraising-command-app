import HelpPush from "@/components/HelpPush";
import { createAdminClient } from "@/lib/supabase/admin";
import Help from "@/components/ManakoaHelp";
export default async function Inbox() {
  const { data, error } = await createAdminClient()
    .from("manakoa_help")
    .select(
      "thread,source,body,staff,ai,human,handoff_note,created_at,contact_name,contact_email,player_label,has_image",
    )
    .order("id", { ascending: false })
    .limit(500);
  if (error) throw Error("Unable to load conversations");
  const { data: config } = await createAdminClient()
    .from("portal_push_config")
    .select("public_key")
    .eq("id", true)
    .single();
  const seen = new Set<string>();
  return (
    <section>
      <h1>Manakoa help</h1>
      {config?.public_key && <HelpPush publicKey={config.public_key} />}
      <p>Recent conversations · Refresh to see new requests</p>
      {data.map((m) => {
        if (seen.has(m.thread)) return null;
        seen.add(m.thread);
        return (
          <p key={m.thread}>
            <a href={"#" + m.thread}>
              <strong>
                {m.ai
                  ? "AI replied"
                  : m.staff
                    ? "Team replied"
                    : m.human
                      ? "Needs your reply"
                      : "AI reviewing"}
                <br />
                {m.contact_name && (
                  <>
                    {m.contact_name} · {m.player_label || "Guest"}
                    <br />
                    {m.contact_email}
                    <br />
                  </>
                )}
                {m.has_image ? "Screenshot · " : ""}
                {m.source} · {m.thread.slice(0, 6)}
              </strong>{" "}
              ·{" "}
              {new Date(m.created_at).toLocaleString("en-US", {
                timeZone: "America/Detroit",
              })}{" "}
              ET
              <br />
              {m.ai ? "AI" : m.staff ? "You" : "Customer"} —{" "}
              {m.body.slice(0, 100)}
            </a>
            {m.handoff_note && (
              <>
                <br />
                {m.handoff_note}
              </>
            )}{" "}
          </p>
        );
      })}
      <Help owner />
    </section>
  );
}
