/**
 * Browser Web Push helpers.
 *
 * Kept separate from React and from Convex so a native Android implementation
 * can register its own provider (for example an FCM token bridge) without
 * changing the notification backend.
 */

export const PUSH_SERVICE_WORKER = "/sw.js";

export function isWebPushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

/** Base64url VAPID key -> Uint8Array for `applicationServerKey`. */
export function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const normalised = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalised);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

async function activeRegistration() {
  const registration = await navigator.serviceWorker.register(PUSH_SERVICE_WORKER, {
    scope: "/",
  });
  await navigator.serviceWorker.ready;
  return registration;
}

export interface BrowserPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/**
 * Requests permission (call only after explaining the purpose) and creates a
 * browser push subscription. Throws with a user-readable message when the
 * browser cannot subscribe.
 */
export async function subscribeBrowserPush(
  publicKey: string,
): Promise<BrowserPushSubscription> {
  if (!isWebPushSupported()) throw new Error("This browser does not support Web Push.");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked for this site. Allow them in the browser settings and try again."
        : "Notification permission was not granted.",
    );
  }

  const registration = await activeRegistration();
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));

  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) {
    throw new Error("The browser returned an incomplete push subscription.");
  }

  return { endpoint: json.endpoint, p256dh, auth };
}

export async function unsubscribeBrowserPush() {
  if (!isWebPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration(PUSH_SERVICE_WORKER);
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  return endpoint;
}
