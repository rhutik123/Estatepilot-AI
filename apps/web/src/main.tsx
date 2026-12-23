import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Eye, EyeOff, ArrowRight, LockKeyhole, UserRound } from "lucide-react";
import { api, type Profile } from "./api";
import { checkHealth } from "./health";
import Workspace from "./Workspace";
import "./style.css";

import { Brand, City } from "./Identity";
function App() {
  const [user, setUser] = useState<Profile | null>();
  const [error, setError] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<boolean>();
  const [portal, setPortal] = useState<"Sales" | "Admin" | "Accounts">("Sales");
  function refresh() {
    setOnline(undefined);
    void checkHealth().then(setOnline);
  }
  useEffect(() => {
    const expire = () => {
      setUser(null);
      setReveal(false);
    };
    window.addEventListener("expired", expire);
    refresh();
    api<Profile>("me").then(setUser).catch(expire);
    return () => window.removeEventListener("expired", expire);
  }, []);
  if (user === undefined) return <p role="status">Opening workspace…</p>;
  if (user)
    return (
      <Workspace
        user={user}
        exit={() => {
          setUser(null);
          setReveal(false);
          refresh();
        }}
      />
    );
  return (
    <main className="login">
      <section>
        <div className="loginInner">
          <Brand />
          <div>
            <h1>Welcome back</h1>
            <p>Sign in to your {portal.toLowerCase()} workspace.</p>
          </div>
          <div className="ep-tabs w-full" role="tablist" aria-label="Sign-in portal">
            {(["Sales", "Admin", "Accounts"] as const).map((entry) => (
              <button
                key={entry}
                type="button"
                role="tab"
                className="flex-1"
                aria-selected={portal === entry}
                onClick={() => setPortal(entry)}
              >
                {entry}
              </button>
            ))}
          </div>
          <small className="text-xs text-stone-500 -mt-2">
            Permissions are enforced by your account, not the selected tab.
          </small>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                setUser(
                  await api<Profile>(
                    "login",
                    Object.fromEntries(new FormData(e.currentTarget)),
                  ),
                );
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <label>
              Username
              <span className="credential">
                <UserRound size={18} />
                <input
                  name="username"
                  placeholder="Enter username"
                  required
                  autoComplete="username"
                />
              </span>
            </label>
            <label>
              Password
              <span className="credential">
                <LockKeyhole size={18} />
                <input
                  name="password"
                  placeholder="Enter password"
                  type={reveal ? "text" : "password"}
                  required
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="quiet"
                  aria-label={reveal ? "Hide characters" : "Reveal characters"}
                  onClick={() => setReveal(!reveal)}
                >
                  {reveal ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy}>
              {busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
            </button>
          </form>
          <button
            className="quiet connection"
            data-online={online}
            onClick={refresh}
          >
            {online === undefined
              ? "Checking API…"
              : online
                ? "Local workspace connected"
                : "API unavailable · Retry"}
          </button>
        </div>
      </section>
      <aside aria-hidden="true">
        <City />
      </aside>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
