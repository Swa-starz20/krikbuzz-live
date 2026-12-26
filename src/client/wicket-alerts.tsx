import { useEffect, useState } from "react";
import type { Session } from "../shared/auth";
import { api } from "./live";

function decodeKey(key: string) {
  return Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
}

export function WicketAlerts({ session, openAuth }: { session: Session | null; openAuth: () => void }) {
  const supported = isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [permission, setPermission] = useState(() => supported ? Notification.permission : "default");
  const [config, setConfig] = useState<string | null>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supported) return;
    let current = true;
    async function refresh() {
      setPermission(Notification.permission);
      try {
        const [worker, { publicKey }] = await Promise.all([
          navigator.serviceWorker.ready,
          api<{ publicKey: string | null }>("/api/push"),
        ]);
        const existing = await worker.pushManager.getSubscription();
        if (current) {
          setRegistration(worker);
          setSubscription(existing);
          setConfig(publicKey);
        }
      } catch {
        if (current) setConfig(null);
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      current = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [supported]);

  async function enable() {
    if (!session) { openAuth(); return; }
    if (!registration || !config) return;
    setBusy(true);
    setMessage("");
    let created: PushSubscription | null = null;
    try {
      const answer = await Notification.requestPermission();
      setPermission(answer);
      if (answer !== "granted") return;
      created = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(config) });
      await api("/api/push/subscribe", created.toJSON(), session.token);
      setSubscription(created);
    } catch (error) {
      await created?.unsubscribe().catch(() => {});
      setMessage(error instanceof Error && error.name === "Error"
        ? error.message : "This browser could not register for wicket alerts.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!subscription) return;
    setBusy(true);
    setMessage("");
    try {
      if (session) {
        await api("/api/push/unsubscribe", { endpoint: subscription.endpoint }, session.token).catch(() => {});
      }
      await subscription.unsubscribe();
      setSubscription(await registration?.pushManager.getSubscription() ?? null);
    } catch {
      setMessage("Could not turn off alerts. Try again when online.");
    } finally {
      setBusy(false);
    }
  }

  const status = !supported ? "Wicket alerts are unsupported in this browser."
    : permission === "denied" ? "Wicket alerts are blocked by browser permission."
      : subscription ? "Wicket alerts are on for this browser."
        : config === null ? "Wicket alerts are unavailable."
          : "Wicket alerts are off.";
  return <div className="wicket-controls">
    <p className={`wicket-status${!supported || permission === "denied" || config === null || message ? " is-limited" : subscription ? " is-on" : ""}`} role="status">{message || status}</p>
    {subscription ? <button className="button subtle" disabled={busy} onClick={disable}>Turn off wicket alerts</button>
      : supported && permission !== "denied" && config && registration
        ? <button className="button primary" disabled={busy} onClick={enable}>{session ? "Enable wicket alerts" : "Sign in to enable alerts"}</button>
        : null}
  </div>;
}
