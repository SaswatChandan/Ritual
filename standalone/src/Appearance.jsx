import React, { useState, useEffect, useRef } from "react";
import { Sun, Moon, ImagePlus } from "lucide-react";
export function Theme() {
  const [dark, set] = useState(() =>
    localStorage.ritualTheme
      ? localStorage.ritualTheme === "dark"
      : matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  return (
    <button
      className="theme"
      title={dark ? "Light mode" : "Night mode"}
      aria-label={dark ? "Light mode" : "Night mode"}
      onClick={() => {
        localStorage.ritualTheme = dark ? "light" : "dark";
        set(!dark);
      }}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
async function compress(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1600 / bitmap.width, 1200 / bitmap.height);
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const q of [0.86, 0.7, 0.52, 0.35]) {
    let result = canvas.toDataURL("image/jpeg", q);
    if (result.length < 600000) return result;
  }
  throw Error();
}
export function Cover({ db, owner, children }) {
  const [photo, set] = useState(""),
    [error, warn] = useState(""),
    [busy, lock] = useState(true);
  const picker = useRef(null);
  useEffect(() => {
    let active = true;
    db.from("ritual_covers")
      .select("photo")
      .eq("owner", owner)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) {
          if (error) warn("Could not load cover. Refresh to retry.");
          set(data?.photo || "");
          lock(false);
        }
      });
    return () => {
      active = false;
    };
  }, [owner, db]);
  async function change(f) {
    lock(true);
    warn("");
    try {
      let next = f ? await compress(f) : "";
      const table = db.from("ritual_covers");
      const { error } = await (next
        ? table.upsert({ owner, photo: next })
        : table.delete().eq("owner", owner));
      if (error) throw error;
      set(next);
    } catch {
      warn(
        "Could not save. Check your connection or try a smaller JPG, PNG or WebP under 12 MB.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <section
        className={"hero " + (photo ? "custom" : "")}
        style={
          photo
            ? {
                backgroundImage:
                  'linear-gradient(90deg,rgba(0,0,0,.85),rgba(0,0,0,.45) 66%,rgba(0,0,0,.1)),url("' +
                  photo +
                  '")',
              }
            : {}
        }
      >
        {children}
        <div className="covers">
          <input
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            ref={picker}
            onChange={(e) => {
              let file = e.target.files?.[0];
              e.target.value = "";
              if (file) change(file);
            }}
          />
          {photo && (
            <button disabled={busy} onClick={() => change(null)}>
              Reset
            </button>
          )}
          <button
            aria-label="Change wallpaper"
            title="Change wallpaper"
            disabled={busy}
            onClick={() => picker.current.click()}
          >
            <ImagePlus />
          </button>
        </div>
      </section>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Password({ db }) {
  const [msg, set] = useState("");
  return (
    <details>
      <summary>Set or change password</summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const f = e.currentTarget;
          set("Saving…");
          const { error } = await db.auth.updateUser({
            password: f.password.value,
          });
          set(
            error
              ? error.message
              : "Password saved. Use it to sign in on your other devices.",
          );
          if (!error) f.reset();
        }}
      >
        <label>
          New password
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={10}
            placeholder="At least 10 characters"
          />
        </label>
        <button className="primary">Save password</button>
        <p role="status">{msg}</p>
      </form>
    </details>
  );
}
