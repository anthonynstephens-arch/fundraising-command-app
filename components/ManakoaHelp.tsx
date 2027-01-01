"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "./manakoa-help.css";

const pages: Record<string, string> = {
  "/stores/play-manakoa": "Manakoa",
  "/stores/play-manakoa/volleyball": "Volleyball",
  "/stores/play-manakoa/flag-football": "Flag Football",
  "/customize/manakoa-volleyball": "Volleyball designer",
  "/customize/manakoa-flag-football": "Flag Football designer",
};
type Msg = { id: number; staff: boolean; body: string; source: string };
export default function Help({ owner = false }: { owner?: boolean }) {
  const source = pages[usePathname().replace(/\/$/, "")];
  const [thread, setThread] = useState("");
  useEffect(() => {
    if (!owner) return;
    const read = () => setThread(location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [owner]);
  if ((owner && !thread) || (!owner && !source)) return null;
  return <Chat key={thread} owner={owner} source={source} thread={thread} />;
}
function Chat({
  owner,
  source,
  thread,
}: {
  owner: boolean;
  source: string;
  thread: string;
}) {
  const [open, toggle] = useState(owner);
  const [token, setToken] = useState(thread);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, edit] = useState("");
  const [error, warn] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, sending] = useState(false);
  const [seen, read] = useState(0);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const url = "/api/manakoa/help" + (owner ? "?owner=1" : "");
  useEffect(() => {
    if (owner) return;
    try {
      setToken(sessionStorage.getItem("mk-help") || "");
    } catch {}
  }, [owner]);
  useEffect(() => {
    if (!token) return;
    let alive = true,
      timer: number;
    async function poll() {
      try {
        const r = await fetch(url, {
          headers: { "x-chat": token },
          cache: "no-store",
        });
        if (!r.ok) throw Error();
        const list = await r.json();
        if (alive) {
          setMessages(list);
          setOffline(false);
        }
      } catch {
        if (alive) setOffline(true);
      }
      if (alive) timer = window.setTimeout(poll, open ? 3000 : 15000);
    }
    poll();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [token, url, open, busy]);
  const last = messages.at(-1);
  useEffect(() => {
    if (open) {
      read(last?.id || 0);
      const el = bottom.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [open, last?.id]);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  async function send() {
    if (!draft.trim() || busy) return;
    sending(true);
    warn("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "x-chat": token, "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft, source }),
      });
      if (!r.ok) {
        warn(
          r.status === 429
            ? "Please wait a minute before sending again."
            : "Message failed. Please try again.",
        );
        return;
      }
      const data = await r.json();
      edit("");
      if (data.alertFailed)
        warn("Message saved, but the alert failed. A reply may take longer.");
    } catch {
      warn("Connection lost. Check the chat before resending.");
    } finally {
      sending(false);
    }
  }
  function show() {
    if (!token) {
      const id =
        crypto.randomUUID().replaceAll("-", "") +
        crypto.randomUUID().replaceAll("-", "");
      setToken(id);
      try {
        sessionStorage.setItem("mk-help", id);
      } catch {}
    }
    toggle(true);
  }
  return (
    <div
      className="mkHelp"
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") toggle(false);
      }}
    >
      {!open ? (
        <button className="mkCall" onClick={show}>
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden
          >
            <path d="M3 4h18v13H9l-6 4zM7 9h10M7 13h6" />
          </svg>
          {last && last.staff !== owner && last.id > seen
            ? "New reply"
            : "Help"}
        </button>
      ) : (
        <section role="dialog" aria-label="Manakoa help">
          <header>
            {owner ? last?.source || "Manakoa" : "Manakoa support"}
            <button aria-label="Minimize chat" onClick={() => toggle(false)}>
              ×
            </button>
          </header>
          <div ref={bottom} role="log">
            {!owner && (
              <p>
                Please explain what’s going wrong. Someone will assist you
                momentarily.
              </p>
            )}
            {messages.map((m) => (
              <p key={m.id} data-mine={m.staff === owner}>
                {m.body}
              </p>
            ))}
          </div>
          <small role="status">
            {error ||
              (offline
                ? "Reconnecting…"
                : owner
                  ? "Reply to this customer"
                  : "Keep this tab open for replies. Please leave out passwords and payment details.")}
          </small>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <textarea
              ref={input}
              aria-label="Message"
              rows={2}
              placeholder="Type a message…"
              maxLength={1500}
              readOnly={busy}
              value={draft}
              onChange={(e) => edit(e.target.value)}
            />
            <button disabled={busy || !draft.trim()}>
              {busy ? "…" : "Send"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
