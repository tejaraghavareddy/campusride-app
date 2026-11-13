/* CampusRide Web Push service worker.
 * Receives pushes sent by the Convex delivery action and opens the student's
 * notifications page when a notification is clicked.
 */
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "CampusRide", body: "You have a new transport notification." };
  }

  const title = payload.title || "CampusRide";
  const options = {
    body: payload.body || "You have a new transport notification.",
    icon: "/favicon.svg",
    badge: "/favicon.svg",
    tag: payload.tag || undefined,
    renotify: false,
    data: { url: payload.url || "/student/notifications" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/student/notifications", self.location.origin);

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            client.navigate(target.href);
            return client.focus();
          }
        }
        return self.clients.openWindow(target.href);
      }),
  );
});
