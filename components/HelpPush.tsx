"use client";
import { useEffect, useState } from "react";
export default function HelpPush({ publicKey }: { publicKey: string }) {
  const [status, set] = useState("");
  const [busy, wait] = useState(false);
  const [ready, prepare] = useState(false);
  useEffect(() => {
    let active = true;
    async function init() {
      const apple =
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      if (
        apple &&
        !window.matchMedia("(display-mode: standalone)").matches &&
        !(navigator as Navigator & { standalone?: boolean }).standalone
      ) {
        set(
          "Open Manakoa Help in Safari, tap Share → Add to Home Screen, then open the new Manakoa Help icon.",
        );
        return;
      }
      if (
        !("PushManager" in window) ||
        !("Notification" in window) ||
        !navigator.serviceWorker
      ) {
        set(
          "Push is unavailable in this browser. Open Manakoa Help from your Home Screen.",
        );
        return;
      }
      await navigator.serviceWorker.register("/sw.js");
      const sub = await (
        await navigator.serviceWorker.ready
      ).pushManager.getSubscription();
      if (!active) return;
      if (Notification.permission === "denied")
        set(
          "Notifications are blocked. Allow Manakoa Help in device notification settings, then reopen it.",
        );
      else if (!sub) set("This device is not registered yet.");
      else {
        const response = await fetch("/api/manakoa/help/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...sub.toJSON(), check: true }),
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (active)
          set(
            data.registered
              ? "This device is registered for chat alerts."
              : "This device is not registered yet.",
          );
      }
      if (active) prepare(true);
    }
    init().catch(() => {
      if (active) {
        set("Unable to verify this device. Try enabling alerts again.");
        prepare(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);
  async function setup(disable: boolean) {
    wait(true);
    try {
      if (
        !("PushManager" in window) ||
        !("Notification" in window) ||
        !navigator.serviceWorker
      )
        return set(
          "On iPhone, add this page to your Home Screen and open it there. Otherwise use a browser with push support.",
        );
      if (!disable && (await Notification.requestPermission()) !== "granted")
        return set(
          "Allow notifications for Fundraiser Command in your device settings.",
        );
      await navigator.serviceWorker.register("/sw.js");
      const manager = (await navigator.serviceWorker.ready).pushManager;
      let sub = await manager.getSubscription();
      if (!sub && disable) return set("Alerts are off on this device.");
      if (!sub)
        sub = await manager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: Uint8Array.from(
            atob(
              publicKey
                .replace(/-/g, "+")
                .replace(/_/g, "/")
                .padEnd(Math.ceil(publicKey.length / 4) * 4, "="),
            ),
            (c) => c.charCodeAt(0),
          ),
        });
      const r = await fetch("/api/manakoa/help/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...sub.toJSON(), disable }),
      });
      if (r.status === 403)
        return set("Sign in with your owner email, then try again.");
      if (r.status === 400)
        return set("This browser provided an unsupported push subscription.");
      if (!r.ok || !(await r.json()).ok)
        return set(
          "The push service could not confirm your test. Please retry.",
        );
      set(
        disable
          ? "Chat alerts disabled on this device."
          : "Chat alerts enabled. Check this device for a test notification.",
      );
    } catch {
      set("Could not confirm notifications. Check permissions and try again.");
    } finally {
      wait(false);
    }
  }
  return (
    <div>
      <p>
        <a style={{ textDecoration: "underline" }} href="/manakoa-help">
          Open Manakoa Help for Home Screen setup
        </a>
      </p>
      <button
        type="button"
        disabled={busy || !ready}
        onClick={() => setup(false)}
        style={{
          background: "#53259b",
          color: "white",
          borderRadius: 12,
          padding: "12px 16px",
        }}
      >
        Enable &amp; test chat alerts
      </button>{" "}
      <button
        type="button"
        disabled={busy || !ready}
        onClick={() => setup(true)}
      >
        Disable on this device
      </button>
      <p role="status">{busy ? "Updating…" : status}</p>
    </div>
  );
}
