import { useAuthActions } from "@convex-dev/auth/react";
import { Bell, CircleHelp, KeyRound, LogOut, Menu, X } from "lucide-react";
import * as React from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { Logo } from "@/components/layout/logo";
import { navByRole, roleMeta, titleForPath } from "@/components/layout/nav";
import { Avatar } from "@/components/ui/misc";
import { useCampusRide } from "@/data/store";
import { COLLEGE, type Role } from "@/data/types";
import { cn } from "@/lib/utils";


export function AppShell({ role }: { role: Role }) {
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [passwordOpen, setPasswordOpen] = React.useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { db, viewer } = useCampusRide();
  const { signOut } = useAuthActions();

  React.useEffect(() => {
    setDrawerOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);

  const items = navByRole[role];
  const title = titleForPath(role, pathname);
  const unread = db.notifications.filter((item) => !item.read).length;
  const person = {
    name: viewer?.name ?? roleMeta[role].label,
    meta: role === "admin" ? "Transport admin" : roleMeta[role].label,
  };

  const handleSignOut = () => {
    void signOut();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-hairline bg-white lg:flex">
        <div className="px-5 pb-5 pt-6">
          <Logo to={roleMeta[role].dashboard} />
        </div>

        <div className="px-3">
          <div className="rounded-xl border border-hairline bg-white px-3 py-2.5">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
              Signed in as
            </span>
            <span className="block truncate text-[13px] font-semibold text-ink">
              {roleMeta[role].label}
            </span>
          </div>
        </div>

        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {items.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-brand-50 text-brand-800 shadow-[inset_0_0_0_1px_rgb(209_250_229)]"
                    : "text-ink-soft hover:bg-canvas hover:text-ink",
                )
              }
            >
              <item.icon className="size-[18px] shrink-0" />
              <span className="flex-1 truncate">{item.label}</span>
              {item.badgeKey === "notifications" && unread > 0 ? (
                <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unread}
                </span>
              ) : null}
            </NavLink>
          ))}
        </nav>

        <div className="m-3 rounded-2xl border border-hairline bg-canvas p-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <CircleHelp className="size-4 text-brand-700" />
            Transport desk
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            {COLLEGE.transportDesk}
            <br />
            Mon–Sat, 7 AM – 7 PM
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => setPasswordOpen(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-ink-soft hover:text-brand-700"
            >
              Change password <KeyRound className="size-3" />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800"
            >
              Sign out <LogOut className="size-3" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-ink/30 animate-fade-in"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 flex w-[288px] flex-col bg-white shadow-lifted animate-fade-in">
            <div className="flex items-center justify-between px-5 py-5">
              <Logo to={roleMeta[role].dashboard} />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-2 text-ink-muted hover:bg-canvas"
                aria-label="Close menu"
              >
                <X className="size-4" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-6">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                      isActive ? "bg-brand-50 text-brand-800" : "text-ink-soft hover:bg-canvas",
                    )
                  }
                >
                  <item.icon className="size-[18px]" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="space-y-3 border-t border-hairline px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  setPasswordOpen(true);
                }}
                className="flex items-center gap-2 text-sm font-medium text-ink-soft"
              >
                <KeyRound className="size-4" /> Change password
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center gap-2 text-sm font-medium text-ink-soft"
              >
                <LogOut className="size-4" /> Sign out
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 border-b border-hairline bg-white/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-2 text-ink-soft hover:bg-canvas lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </button>

            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                {roleMeta[role].label}
              </p>
              <h1 className="truncate text-[15px] font-semibold text-ink">{title}</h1>
            </div>

            <span className="hidden items-center gap-1.5 rounded-full border border-hairline bg-white px-2.5 py-1 text-[11px] font-medium text-ink-muted sm:flex">
              <span className="size-1.5 rounded-full bg-brand-500" />
              Convex · reactive
            </span>

            {role === "student" ? (
              <Link
                to="/student/notifications"
                aria-label={`Notifications, ${unread} unread`}
                className="relative rounded-lg p-2 text-ink-soft transition-colors hover:bg-canvas"
              >
                <Bell className="size-[18px]" />
                {unread > 0 ? (
                  <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-rose-500 ring-2 ring-white" />
                ) : null}
              </Link>
            ) : null}

            <div className="flex items-center gap-2.5 border-l border-hairline pl-3">
              <Avatar name={person.name} size="sm" />
              <div className="hidden leading-tight sm:block">
                <p className="max-w-[140px] truncate text-[13px] font-semibold text-ink">
                  {person.name}
                </p>
                <p className="text-[11px] text-ink-muted">{person.meta}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1180px] px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
          <div key={pathname} className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="flex items-stretch justify-around">
          {items
            .filter((item) => item.primary)
            .slice(0, 4)
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-medium transition-colors",
                    isActive ? "text-brand-700" : "text-ink-muted",
                  )
                }
              >
                <item.icon className="size-5" />
                {item.label}
              </NavLink>
            ))}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[10px] font-medium text-ink-muted"
          >
            <Menu className="size-5" />
            More
          </button>
        </div>
      </nav>

      <ChangePasswordDialog open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}

