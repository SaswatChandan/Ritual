import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { createClient } from "@supabase/supabase-js";
import Ritual from "./Ritual";
import "./globals.css";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const db = url && key && createClient(url, key);

function journal(owner) {
  return async (_, options) => {
    const table = db.from("ritual_journals");
    if (options.method !== "POST") {
      const { data, error } = await table
        .select("items,version")
        .eq("owner", owner)
        .maybeSingle();
      if (error) throw error;
      return Response.json(data ?? { items: null, version: 0 });
    }
    const { items, version } = JSON.parse(options.body);
    const row = { owner, items, version: version + 1 };
    const query =
      version === 0
        ? table.insert(row)
        : table.update(row).eq("owner", owner).eq("version", version);
    const { data, error } = await query.select("version").maybeSingle();
    if (error && error.code !== "23505") throw error;
    return new Response(null, { status: data ? 204 : 409 });
  };
}
import { Theme } from "./Appearance";
function App() {
  const [user, setUser] = useState(undefined),
    [mode, switchTo] = useState("Sign in");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      setUser(session?.user.id ?? null);
      if (event === "SIGNED_OUT") {
        setMessage("");
        switchTo("Sign in");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function login(e) {
    e.preventDefault();
    const email = e.currentTarget.email.value.trim(),
      password = e.currentTarget.password?.value;
    setBusy(true);
    setMessage("");
    try {
      const { error, data } = await (mode === "Sign in"
        ? db.auth.signInWithPassword({ email, password })
        : mode === "Register"
          ? db.auth.signUp({ email, password })
          : db.auth.signInWithOtp({
              email,
              options: {
                shouldCreateUser: false,
                emailRedirectTo: location.origin,
              },
            }));
      if (error)
        setMessage(
          error.status === 429
            ? "Too many attempts. Wait before retrying or sign in with your password."
            : error.message,
        );
      else if (!data.session)
        setMessage(
          mode === "Email link"
            ? "Check your inbox for a sign-in link."
            : "Check your email for confirmation.",
        );
    } catch {
      setMessage("Unable to connect. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  if (user === undefined) return <main>Loading…</main>;
  if (user)
    return (
      <Ritual
        key={user}
        db={db}
        owner={user}
        request={journal(user)}
        logout={() => db.auth.signOut({ scope: "local" })}
      />
    );
  return (
    <main>
      <section className="hero">
        <h1>Ritual</h1>
        <p>Your daily habits</p>
        <div className="covers">
          <Theme />
        </div>
      </section>
      <form className="login" onSubmit={login}>
        <div className="switch">
          {["Sign in", "Register", "Email link"].map((m) => (
            <button
              type="button"
              key={m}
              disabled={busy}
              aria-pressed={mode === m}
              onClick={() => {
                switchTo(m);
                setMessage("");
              }}
            >
              {m}
            </button>
          ))}
        </div>
        <h2>
          {mode === "Register"
            ? "Create your account"
            : mode === "Sign in"
              ? "Welcome back"
              : "Sign in by email"}
        </h2>
        <p>
          {mode === "Email link"
            ? "For existing project team members only. If you used a link before, set a password after signing in."
            : mode === "Register"
              ? "Use your own email. Addresses are unverified. Save your password — email recovery is unavailable."
              : "New here? Choose Register. Previously used a magic link? Choose Email link."}
        </p>
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" required />
        </label>
        {mode !== "Email link" && (
          <label>
            Password
            <input
              key={mode}
              type="password"
              name="password"
              minLength={mode === "Register" ? 10 : 1}
              placeholder={mode === "Register" ? "At least 10 characters" : ""}
              autoComplete={
                mode === "Register" ? "new-password" : "current-password"
              }
              required
            />
          </label>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "Please wait…"
            : mode === "Email link"
              ? "Email me a link"
              : mode}
        </button>
        <p role="status">{message}</p>
      </form>
    </main>
  );
}
createRoot(document.getElementById("root")).render(
  db ? <App /> : <main>Supabase connection settings are missing.</main>,
);
