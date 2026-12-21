import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Building2, ArrowRight } from "lucide-react";
import { api, type Profile } from "./api";
import { checkHealth } from "./health";
import Workspace from "./Workspace";
import "./style.css";

export function Brand() {
  return (
    <div className="brand">
      <Building2 size={30} />
      EstatePilot <small>AI</small>
    </div>
  );
}
function App() {
  const [user, setUser] = useState<Profile | null>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [online, setOnline] = useState<boolean>();
  function refresh() {
    setOnline(undefined);
    void checkHealth().then(setOnline);
  }
  useEffect(() => {
    const expire = () => setUser(null);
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
          refresh();
        }}
      />
    );
  return (
    <main className="login">
      <section>
        <Brand />
        <div>
          <p className="eyebrow">SALES WORKSPACE</p>
          <h1>Welcome back</h1>
          <p>Sign in to manage leads and inventory.</p>
        </div>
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
            <input name="username" required autoComplete="username" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              autoComplete="current-password"
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button disabled={busy}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={17} />
          </button>
        </form>
        <button className="quiet" onClick={refresh}>
          {online === undefined
            ? "Checking API…"
            : online
              ? "● API connected"
              : "API unavailable · Retry"}
        </button>
      </section>
      <aside aria-hidden="true">
        {[5, 9, 14, 11, 7].map((n) => (
          <div key={n} style={{ height: n * 5 + "%" }}>
            {Array.from({ length: n * 4 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        ))}
      </aside>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
