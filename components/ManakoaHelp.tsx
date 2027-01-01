"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "./manakoa-help.css";
import { screenshot } from "./help-image";

const pages: Record<string, string> = {
  "/stores/play-manakoa": "Manakoa",
  "/stores/play-manakoa/volleyball": "Volleyball",
  "/stores/play-manakoa/flag-football": "Flag Football",
  "/customize/manakoa-volleyball": "Volleyball designer",
  "/customize/manakoa-flag-football": "Flag Football designer",
};
type Msg = {
  ai: boolean;
  human: boolean;
  handoff_note?: string;
  has_image: boolean;
  contact_name?: string;
  contact_email?: string;
  player_label?: string;
  id: number;
  staff: boolean;
  body: string;
  source: string;
};
export default function Help({ owner = false }: { owner?: boolean }) {
  const source = pages[usePathname().replace(/\/$/, "")];
  const [account, reset] = useState(0);
  useEffect(() => {
    const update = () => reset((n) => n + 1);
    window.addEventListener("mk-help-account", update);
    return () => window.removeEventListener("mk-help-account", update);
  }, []);
  const [thread, setThread] = useState("");
  useEffect(() => {
    if (!owner) return;
    const read = () => setThread(location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [owner]);
  if ((owner && !thread) || (!owner && !source)) return null;
  return (
    <Chat
      key={thread + source + account}
      owner={owner}
      source={source}
      thread={thread}
    />
  );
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
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [session, identify] = useState("");
  const [label, setLabel] = useState("");
  const [saved, hasEmail] = useState(false);
  const [ready, loaded] = useState(owner);
  const [started, start] = useState(owner);
  const storage = "mk-contact-" + (session || "guest");
  useEffect(() => {
    if (owner || !open) return;
    let alive = true;
    loaded(false);
    fetch(url + "?profile=" + encodeURIComponent(source), { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((p) => {
        if (!alive) return;
        let old;
        try {
          old = JSON.parse(
            sessionStorage.getItem("mk-contact-" + (p.session || "guest")) ||
              "null",
          );
        } catch {}
        if (session !== (p.session || "")) {
          setMessages([]);
          edit("");
        }
        identify(p.session || "");
        setLabel(p.label || "");
        hasEmail(!!p.saved);
        setName(p.name || old?.name || "");
        setEmail(old?.email || "");
        setToken(old?.token || "");
        start(!!old?.token);
        loaded(true);
      })
      .catch(() => {
        if (alive) warn("Could not check sign-in. Close and reopen Help.");
      });
    return () => {
      alive = false;
    };
  }, [open, owner, source]);
  function begin() {
    const id =
      token ||
      crypto.randomUUID().replaceAll("-", "") +
        crypto.randomUUID().replaceAll("-", "");
    try {
      sessionStorage.setItem(
        storage,
        JSON.stringify({ token: id, name, email }),
      );
    } catch {}
    setToken(id);
    start(true);
    warn("");
  }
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
  const human = !!last && (last.human || (last.staff && !last.ai));
  useEffect(() => {
    if (open) {
      read(last?.id || 0);
      const el = bottom.current;
      if (el) el.scrollTop = el.scrollHeight;
    }
  }, [open, last?.id]);
  useEffect(() => {
    if (open && started) input.current?.focus();
  }, [open, started]);
  async function send(capture = false, requestHuman = false, resume = false) {
    if ((!draft.trim() && !capture && !requestHuman && !resume) || busy) return;
    sending(true);
    warn("");
    try {
      let image = "";
      if (capture) {
        try {
          image = await screenshot();
        } catch {
          warn(
            "Could not capture this page. Nothing was sent. Try again once it loads.",
          );
          return;
        }
      }
      const r = await fetch(url, {
        method: "POST",
        headers: { "x-chat": token, "Content-Type": "application/json" },
        body: JSON.stringify({
          body: resume
            ? ""
            : draft.trim() ||
              (requestHuman ? "I’d like to talk to a human." : "Screenshot"),
          ai: !requestHuman,
          human: requestHuman,
          resume,
          source,
          name,
          email,
          session,
          image: image.split(",")[1],
        }),
      });
      if (r.status === 409) {
        window.dispatchEvent(new Event("mk-help-account"));
        return;
      }
      if (r.status === 422) {
        start(false);
        warn("Check your name and email address.");
        return;
      }
      if (r.status === 413 || r.status === 415) {
        warn("Could not send this screenshot. Please try again.");
        return;
      }
      if (!r.ok) {
        warn(
          r.status === 429
            ? "Please wait a minute before sending again."
            : "Message failed. Please try again.",
        );
        return;
      }
      const data = await r.json();
      if (resume) {
        warn("AI resumed.");
        input.current?.focus();
        return;
      }
      edit("");
      if (data.human && !owner)
        warn(
          "Your message is in the team’s inbox. Keep this tab open for replies.",
        );
      else if (capture) warn("Screenshot sent to Manakoa support.");
      if (data.alertFailed)
        warn("Message saved, but the alert failed. A reply may take longer.");
    } catch {
      warn("Connection lost. Check the chat before resending.");
    } finally {
      sending(false);
    }
  }
  function show() {
    warn("");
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
          {!ready ? (
            <small>{error || "Checking sign-in…"}</small>
          ) : !started ? (
            <form
              className="mkContact"
              onSubmit={(e) => {
                e.preventDefault();
                begin();
              }}
            >
              <strong>
                {label ? "Signed in · " + label : "How can we reach you?"}
              </strong>
              <label>
                Name
                <input
                  autoComplete="name"
                  required
                  maxLength={120}
                  pattern=".*\S.*"
                  value={name}
                  readOnly={!!label}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                {saved ? "Use parent email on file or enter another" : "Email"}
                <input
                  type="email"
                  autoComplete="email"
                  placeholder={
                    saved ? "Parent email on file" : "you@example.com"
                  }
                  required={!saved}
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <small>
                {error ||
                  "AI answers first. Messages and screenshots may be reviewed by AI and our team. Leave out private details. You can ask for a person anytime."}
              </small>
              <button>Start chat</button>
            </form>
          ) : (
            <>
              {owner && last?.contact_email && (
                <small>
                  {last.contact_name} · {last.player_label || "Guest"}
                  <br />
                  <a href={"mailto:" + last.contact_email}>
                    {last.contact_email}
                  </a>
                </small>
              )}
              {!owner && !human && (
                <button
                  className="mkHuman"
                  disabled={busy}
                  onClick={() => send(false, true)}
                >
                  Talk to a human
                </button>
              )}
              {!owner && human && (
                <button
                  className="mkHuman"
                  disabled={busy}
                  onClick={() => send(false, false, true)}
                >
                  Resume AI
                </button>
              )}
              {owner && last?.handoff_note && (
                <small>{last.handoff_note}</small>
              )}
              <div ref={bottom} role="log">
                {!owner && (
                  <p>
                    I’m Manakoa’s AI assistant. Tell me what’s going wrong or
                    ask about shirts, fit or designs.
                  </p>
                )}
                {messages.map((m) => (
                  <p key={m.id} data-mine={m.staff === owner && !m.ai}>
                    {m.staff && (
                      <strong style={{ display: "block" }}>
                        {m.ai ? "Manakoa AI" : "Support team"}
                      </strong>
                    )}
                    {m.body}
                    {m.has_image &&
                      (owner ? (
                        <a
                          className="mkPhoto"
                          href={"/api/manakoa/help?owner=1&image=" + m.id}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <img
                            alt="Customer screenshot"
                            src={"/api/manakoa/help?owner=1&image=" + m.id}
                          />
                          Open full screenshot ↗
                        </a>
                      ) : (
                        <strong> · Screenshot sent</strong>
                      ))}
                  </p>
                ))}
              </div>
              {!owner && (
                <div className="mkAttach">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => send(true)}
                  >
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path d="M3 6h5l2-3h4l2 3h5v14H3z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    Capture &amp; send screenshot
                  </button>
                </div>
              )}
              <small role="status">
                {busy
                  ? "Sending…"
                  : error ||
                    (offline
                      ? "Reconnecting…"
                      : owner
                        ? "Reply to this customer"
                        : "Captures this page for AI and team review. Chat and form fields are hidden.")}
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
                  onKeyDown={(e) => {
                    if (
                      e.key !== "Enter" ||
                      e.shiftKey ||
                      e.nativeEvent.isComposing ||
                      e.keyCode === 229
                    )
                      return;
                    e.preventDefault();
                    if (!e.repeat) void send();
                  }}
                  value={draft}
                  onChange={(e) => edit(e.target.value)}
                />
                <button disabled={busy || !draft.trim()}>
                  {busy ? "…" : "Send"}
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </div>
  );
}
