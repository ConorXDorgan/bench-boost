"use client";

import { useState, FormEvent } from "react";
import { AlertCircle, ArrowRight } from "lucide-react";
import Spinner from "@/components/Spinner";
import BrandMark from "@/components/BrandMark";

type Mode = "admin" | "viewer";

export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("viewer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(mode === "admin" ? "/api/auth/login" : "/api/auth/viewer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "admin" ? { email, password } : { password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
        setLoading(false);
        return;
      }
      setSignedIn(true);
      window.location.assign("/");
    } catch {
      setError("Couldn't reach the server. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-[color:var(--acn-ink)] p-12 text-white lg:flex lg:flex-col">
        <div className="flex items-center gap-2">
          <BrandMark size={20} />
          <span className="text-base font-semibold tracking-tight">Bench Tool</span>
        </div>
        <div className="mt-auto max-w-md">
          <p className="acn-eyebrow text-white/50">Resource availability</p>
          <p className="mt-3 text-4xl font-semibold leading-tight tracking-tight">
            Find who&apos;s free,
            <br />
            and who&apos;s next<span className="text-[color:var(--acn-purple)]">.</span>
          </p>
          <p className="mt-4 text-sm leading-6 text-white/60">
            The latest bench snapshot, searchable by skill, level and availability.
          </p>
        </div>
        <BrandMark
          size={520}
          className="pointer-events-none absolute -right-40 top-1/2 -translate-y-1/2 opacity-[0.08]"
        />
      </aside>

      {/* Form */}
      <section className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="relative w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <BrandMark size={20} />
            <span className="text-base font-semibold tracking-tight">Bench Tool</span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
          <p className="mt-1.5 text-sm text-[color:var(--acn-muted)]">
            {mode === "viewer"
              ? "Use the shared viewer password to see the bench and skills."
              : "Admins sign in with their Accenture email."}
          </p>

          <div role="tablist" aria-label="Sign-in type" className="acn-segment mt-6 grid w-full grid-cols-2">
            {(["viewer", "admin"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
                className="acn-segment-item"
              >
                {m === "viewer" ? "Viewer" : "Admin"}
              </button>
            ))}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-lg border border-rose-200 bg-[color:var(--acn-danger-50)] px-3 py-2.5 text-sm text-[color:var(--acn-danger-ink)]"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "admin" && (
              <div>
                <label htmlFor="email" className="acn-label">
                  Accenture email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="acn-input h-10"
                  placeholder="jane.smith@accenture.com"
                />
              </div>
            )}
            <div>
              <label htmlFor="password" className="acn-label">
                {mode === "admin" ? "Password" : "Viewer password"}
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="acn-input h-10"
              />
            </div>
            <button type="submit" disabled={loading} className="acn-btn acn-btn-primary h-10 w-full">
              {loading ? (
                <>
                  <Spinner label="Signing in" />
                  Signing in…
                </>
              ) : (
                <>
                  Sign in
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          </form>

          {signedIn && (
            <div className="absolute -inset-4 flex flex-col items-center justify-center gap-3 rounded-xl bg-[color:var(--acn-bg)]/90 backdrop-blur-sm">
              <Spinner className="h-6 w-6 text-[color:var(--acn-purple)]" label="Signing you in" />
              <p className="text-sm font-medium">Signing you in…</p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
