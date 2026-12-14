"use client";

import { useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LogOut, Menu, MessageSquarePlus, X } from "lucide-react";
import Spinner from "@/components/Spinner";
import BrandMark from "@/components/BrandMark";
import { OPEN_FEEDBACK_EVENT } from "@/components/FeedbackCapture";

const NAV_ITEMS = [
  { href: "/", label: "Bench", match: (p: string) => p === "/", adminOnly: false, keepsBu: true },
  { href: "/skills", label: "Skills", match: (p: string) => p.startsWith("/skills"), adminOnly: false, keepsBu: true },
  { href: "/lookahead", label: "Look-ahead", match: (p: string) => p.startsWith("/lookahead"), adminOnly: false, keepsBu: true },
  { href: "/ai", label: "AI Assistant", match: (p: string) => p.startsWith("/ai"), adminOnly: true, keepsBu: false },
  { href: "/admin", label: "Admin", match: (p: string) => p.startsWith("/admin"), adminOnly: true, keepsBu: false },
] as const;

export default function TopNav({
  userName,
  isAdmin,
  feedbackEnabled,
}: {
  userName?: string;
  isAdmin: boolean;
  feedbackEnabled: boolean;
}) {
  const pathname = usePathname() ?? "/";
  const bu = useSearchParams().get("bu");
  const items = NAV_ITEMS.filter((item) => isAdmin || !item.adminOnly);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  // The mobile menu is "open for" a pathname, so navigating closes it without an effect.
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const menuOpen = menuOpenAt === pathname;

  // The sign-in page has its own full-screen layout.
  if (pathname.startsWith("/auth")) return null;

  async function handleSignOut() {
    setSignOutError(null);
    setSigningOut(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error(String(res.status));
      window.location.assign("/auth/login");
    } catch {
      setSignOutError("Couldn't sign out. Try again.");
      setSigningOut(false);
    }
  }

  const openFeedback = () => {
    setMenuOpenAt(null);
    window.dispatchEvent(new Event(OPEN_FEEDBACK_EVENT));
  };

  const hrefFor = (item: (typeof NAV_ITEMS)[number]) =>
    bu && item.keepsBu ? `${item.href}?bu=${encodeURIComponent(bu)}` : item.href;

  return (
    <header className="sticky top-0 z-30 bg-[color:var(--acn-ink)] text-white">
      <div className="mx-auto flex h-[var(--acn-nav-h)] max-w-[88rem] items-center gap-6 px-4 sm:px-6">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-md transition-opacity hover:opacity-90"
        >
          <BrandMark size={18} />
          <span className="text-[15px] font-semibold tracking-tight">Bench Tool</span>
        </Link>

        {/* Desktop nav */}
        <nav aria-label="Primary" className="hidden h-full items-stretch gap-1 md:flex">
          {items.map((item) => (
            <NavLink key={item.href} href={hrefFor(item)} active={item.match(pathname)}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-1 md:flex">
          {signOutError && (
            <span role="alert" className="mr-2 text-xs text-rose-300">
              {signOutError}
            </span>
          )}
          {feedbackEnabled && (
            <button
              type="button"
              onClick={openFeedback}
              className="inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-[13px] text-white/65 transition-colors hover:bg-white/10 hover:text-white"
            >
              <MessageSquarePlus size={15} aria-hidden="true" />
              Feedback
              <kbd className="acn-kbd text-white/60">Shift+F12</kbd>
            </button>
          )}
          <span className="mx-2 h-5 w-px bg-white/15" aria-hidden="true" />
          {userName && (
            <span className="mr-1 max-w-48 truncate text-[13px] text-white/55" title={userName}>
              {userName}
            </span>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-[13px] text-white/65 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed"
          >
            {signingOut ? <Spinner label="Signing out" /> : <LogOut size={15} aria-hidden="true" />}
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpenAt(menuOpen ? null : pathname)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-md text-white/80 hover:bg-white/10 hover:text-white md:hidden"
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div id="mobile-nav" className="border-t border-white/10 px-4 pb-4 pt-2 md:hidden">
          <nav aria-label="Primary" className="flex flex-col">
            {items.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={hrefFor(item)}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMenuOpenAt(null)}
                  className={`flex h-11 items-center justify-between rounded-md px-3 text-[15px] ${
                    active ? "bg-white/10 font-medium text-white" : "text-white/70 hover:text-white"
                  }`}
                >
                  {item.label}
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--acn-purple)]" />}
                </Link>
              );
            })}
          </nav>
          <div className="mt-2 flex flex-col border-t border-white/10 pt-2">
            {feedbackEnabled && (
              <button
                type="button"
                onClick={openFeedback}
                className="flex h-11 items-center gap-2.5 rounded-md px-3 text-left text-[15px] text-white/70 hover:text-white"
              >
                <MessageSquarePlus size={16} aria-hidden="true" />
                Feedback
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="flex h-11 items-center gap-2.5 rounded-md px-3 text-left text-[15px] text-white/70 hover:text-white"
            >
              {signingOut ? <Spinner label="Signing out" /> : <LogOut size={16} aria-hidden="true" />}
              {signingOut ? "Signing out…" : "Sign out"}
              {userName && <span className="ml-auto truncate text-xs text-white/45">{userName}</span>}
            </button>
            {signOutError && (
              <p role="alert" className="px-3 pt-1 text-xs text-rose-300">
                {signOutError}
              </p>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`group relative inline-flex items-center gap-1.5 px-3 text-[13px] font-medium transition-colors ${
        active ? "text-white" : "text-white/60 hover:text-white"
      }`}
    >
      {children}
      <NavPending />
      <span
        aria-hidden="true"
        className={`absolute inset-x-3 bottom-0 h-[3px] rounded-t-full bg-[color:var(--acn-purple)] transition-opacity duration-200 ${
          active ? "opacity-100" : "opacity-0 group-hover:opacity-30"
        }`}
      />
    </Link>
  );
}

function NavPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return <Spinner className="h-3 w-3" label="Loading page" />;
}
