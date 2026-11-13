import { useMutation, useQuery } from "convex/react";
import {
  Bell,
  BellRing,
  BusFront,
  CheckCheck,
  Clock,
  Loader2,
  Send,
  Settings2,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { api } from "@convex/_generated/api";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import type { NotificationKind } from "@/data/types";
import {
  isWebPushSupported,
  notificationPermission,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
} from "@/lib/push";
import { notificationTone } from "@/lib/status";
import { cn, formatRelative } from "@/lib/utils";

const filters: { id: "all" | "unread" | NotificationKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "route", label: "Route" },
  { id: "delay", label: "Delays" },
  { id: "system", label: "System" },
];

const kindIcon: Record<NotificationKind, typeof Bell> = {
  route: BusFront,
  delay: Clock,
  trip: BellRing,
  system: ShieldAlert,
};

export default function Notifications() {
  const { db, markNotificationRead, markAllNotificationsRead } = useCampusRide();
  const [filter, setFilter] = React.useState<(typeof filters)[number]["id"]>("all");

  const preferences = useQuery(api.notifications.preferences);
  const pushStatus = useQuery(api.push.status);
  const keyInfo = useQuery(api.push.publicKey);
  const updatePreferences = useMutation(api.notifications.updatePreferences);
  const subscribePush = useMutation(api.push.subscribe);
  const unsubscribePush = useMutation(api.push.unsubscribe);
  const sendTest = useMutation(api.push.sendTest);

  const [pushBusy, setPushBusy] = React.useState(false);
  const [pushMessage, setPushMessage] = React.useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [permission, setPermission] = React.useState(() => notificationPermission());
  const supported = isWebPushSupported();

  const notifications = React.useMemo(() => {
    const sorted = [...db.notifications].sort((a, b) => b.at.localeCompare(a.at));
    if (filter === "all") return sorted;
    if (filter === "unread") return sorted.filter((item) => !item.read);
    return sorted.filter((item) => item.kind === filter);
  }, [db.notifications, filter]);

  const unread = db.notifications.filter((item) => !item.read).length;
  const pushConfigured = keyInfo?.configured ?? pushStatus?.configured ?? false;
  const hasSubscription = pushStatus?.hasSubscription ?? false;

  const handlePushToggle = async (enabled: boolean) => {
    setPushMessage(null);
    setPushBusy(true);
    try {
      if (enabled) {
        if (!supported) throw new Error("This browser does not support Web Push.");
        if (!pushConfigured || !keyInfo?.key) {
          throw new Error(
            "Web Push is not configured on this deployment. Ask the operator to set the VAPID keys.",
          );
        }
        const subscription = await subscribeBrowserPush(keyInfo.key);
        await subscribePush({
          endpoint: subscription.endpoint,
          p256dh: subscription.p256dh,
          auth: subscription.auth,
          userAgent: navigator.userAgent.slice(0, 200),
        });
        await updatePreferences({ pushEnabled: true });
        setPushMessage({
          tone: "ok",
          text: "This device is subscribed. Alerts can now arrive while the app is closed. Delivery still depends on the browser and operating system.",
        });
      } else {
        const endpoint = await unsubscribeBrowserPush();
        await unsubscribePush({ endpoint: endpoint ?? undefined });
        await updatePreferences({ pushEnabled: false });
        setPushMessage({
          tone: "ok",
          text: "Browser push is off for this device. Notifications will still be stored in the app.",
        });
      }
    } catch (error) {
      setPushMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not update push settings.",
      });
    } finally {
      setPermission(notificationPermission());
      setPushBusy(false);
    }
  };

  const handleTest = async () => {
    setPushMessage(null);
    try {
      await sendTest({});
      setPushMessage({
        tone: "ok",
        text: "A test notification was created and appears in the list below. A push is attempted only when browser push is enabled.",
      });
    } catch (error) {
      setPushMessage({
        tone: "error",
        text: error instanceof Error ? error.message : "Could not create the test notification.",
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="Arrival alerts, trip updates and messages from the transport office, stored in Convex."
        backTo="/student"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={markAllNotificationsRead}
              disabled={unread === 0}
            >
              <CheckCheck className="size-4" /> Mark all read
            </Button>
            <a
              href="#notification-preferences"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-hairline bg-white px-3.5 text-[13px] font-semibold text-ink-soft hover:border-brand-200 hover:text-brand-700"
            >
              <Settings2 className="size-4" /> Preferences
            </a>
          </>
        }
      />

      <Card id="notification-preferences" className="scroll-mt-24 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[13px] font-semibold text-ink">Notification preferences</p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Choose which events create a record for your account.
            </p>
          </div>
          <Badge tone={hasSubscription ? "brand" : "neutral"} size="sm" dot={hasSubscription}>
            {hasSubscription ? "Push subscribed" : "Push off"}
          </Badge>
        </div>

        <div className="mt-4 space-y-4">
          <Switch
            checked={preferences?.busApproaching ?? true}
            onChange={(value) => updatePreferences({ busApproaching: value })}
            label="Bus approaching my stop"
            description="When the bus is within 600 m of your pickup point, checked on the server for each GPS ping."
          />
          <div className="h-px bg-hairline" />
          <Switch
            checked={preferences?.tripStarted ?? true}
            onChange={(value) => updatePreferences({ tripStarted: value })}
            label="Trip started"
            description="When the driver starts your route's trip."
          />
          <div className="h-px bg-hairline" />
          <Switch
            checked={preferences?.tripCancelled ?? true}
            onChange={(value) => updatePreferences({ tripCancelled: value })}
            label="Trip cancelled"
            description="When the transport office or driver cancels a trip on your route."
          />
          <div className="h-px bg-hairline" />
          <Switch
            checked={preferences?.pushEnabled ?? false}
            onChange={(value) => void handlePushToggle(value)}
            disabled={pushBusy || !supported}
            label={pushBusy ? "Updating browser push…" : "Browser push on this device"}
            description={
              !supported
                ? "This browser does not support Web Push. In-app notifications still work."
                : !pushConfigured
                  ? "Web Push is not configured on this deployment (VAPID keys missing). In-app notifications still work."
                  : permission === "denied"
                    ? "Notifications are blocked for this site. Allow them in the browser settings to subscribe."
                    : "Alerts can arrive while the app is closed. Delivery depends on the browser and operating system."
            }
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void handleTest()}>
              <Send className="size-3.5" /> Send test notification
            </Button>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Smartphone className="size-3.5" />
              Browser permission: {permission}
            </span>
          </div>

          {pushBusy ? (
            <p className="flex items-center gap-2 text-[11px] text-ink-muted">
              <Loader2 className="size-3.5 animate-spin" /> Contacting the browser push service…
            </p>
          ) : null}
          {pushMessage ? (
            <p
              className={cn(
                "rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed",
                pushMessage.tone === "ok"
                  ? "border-brand-200 bg-brand-50 text-brand-900"
                  : "border-rose-200 bg-rose-50 text-rose-700",
              )}
            >
              {pushMessage.text}
            </p>
          ) : null}
          {!hasSubscription && (preferences?.pushEnabled ?? false) ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
              Push is enabled in your preferences, but this deployment has no stored browser
              subscription. Turn push off and on again to register this browser.
            </p>
          ) : null}
        </div>
      </Card>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
        {filters.map((item) => (
          <button
            key={item.id}
            onClick={() => setFilter(item.id)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold capitalize transition-colors",
              filter === item.id
                ? "border-brand-200 bg-brand-50 text-brand-800"
                : "border-hairline bg-white text-ink-muted hover:text-ink",
            )}
          >
            {item.label}
            {item.id === "unread" && unread > 0 ? (
              <span className="ml-1.5 rounded-full bg-brand-600 px-1.5 text-[10px] font-bold text-white">
                {unread}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {notifications.length === 0 ? (
          <EmptyState
            icon={Bell}
            title="No notifications here"
            description="Arrival alerts, trip starts and cancellations appear here. They are stored in Convex, even when browser push is off."
          />
        ) : (
          <ul className="divide-y divide-hairline">
            {notifications.map((item) => {
              const Icon = kindIcon[item.kind];
              return (
                <li
                  key={item.id}
                  className={cn(
                    "relative flex gap-3.5 px-4 py-4 transition-colors sm:px-5",
                    !item.read && "bg-brand-50/40",
                  )}
                >
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 ring-1 ring-hairline">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-ink">{item.title}</p>
                      <Badge tone={notificationTone[item.kind]} size="sm" className="capitalize">
                        {item.kind}
                      </Badge>
                      {!item.read ? <span className="size-1.5 rounded-full bg-brand-600" /> : null}
                    </div>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-muted">{item.body}</p>
                    <div className="mt-1.5 flex items-center gap-3">
                      <span className="text-[11px] text-ink-muted">{formatRelative(item.at)}</span>
                      {!item.read ? (
                        <button
                          onClick={() => markNotificationRead(item.id)}
                          className="text-[11px] font-semibold text-brand-700 hover:text-brand-800"
                        >
                          Mark as read
                        </button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <p className="px-1 text-[11px] leading-relaxed text-ink-muted">
        Every alert above is an in-app record stored in Convex. Browser push is attempted only when
        you enable it and the deployment has VAPID keys configured; the server records whether the
        push service accepted it, and this page never claims a push was delivered.{" "}
        <Link to="/student/tracking" className="font-medium text-brand-700 hover:text-brand-800">
          Open live tracking
        </Link>
      </p>
    </div>
  );
}
