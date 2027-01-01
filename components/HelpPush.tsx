"use client";
import { useState } from "react";
export default function HelpPush({ publicKey }: { publicKey: string }) {
  const [status, set] = useState("");
  const [busy, wait] = useState(false);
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
          applicationServerKey: publicKey,
        });
      const r = await fetch("/api/manakoa/help/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...sub.toJSON(), disable }),
      });
      if (!r.ok || !(await r.json()).ok) throw Error();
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
      <button
        type="button"
        disabled={busy}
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
      <button type="button" disabled={busy} onClick={() => setup(true)}>
        Disable on this device
      </button>
      <p role="status">{busy ? "Updating…" : status}</p>
    </div>
  );
}
