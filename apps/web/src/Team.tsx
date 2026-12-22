import { ShieldCheck } from "lucide-react";
import { useState, useRef } from "react";
import { api, date, type Row } from "./api";
export default function Team({ refresh }: { refresh: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [events, setEvents] = useState<Row[]>();
  const [error, setError] = useState("");
  const [pairs, setPairs] = useState<{ pair: Row[]; matches: string[] }[]>([]);
  const [accounts, setAccounts] = useState<(Row & { active: boolean })[]>([]);
  const [archived, setArchived] = useState<Row[]>([]);
  async function change(path: string) {
    if (
      !confirm(
        path.endsWith("/archive")
          ? "Archive this lead and cancel pending tasks?"
          : "Confirm this change to the demo workspace?",
      )
    )
      return;
    setBusy(true);
    try {
      await api(path, {});
      dialog.current?.close();
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button
        className="quiet"
        onClick={async () => {
          dialog.current?.showModal();
          setError("");
          setEvents(undefined);
          try {
            setPairs(await api("duplicates"));
            setAccounts(await api("accounts"));
            setArchived(await api<Row[]>("leads/archived"));
            setEvents(await api<Row[]>("audit"));
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        <ShieldCheck size={18} />
        Team & audit
      </button>
      <dialog ref={dialog} aria-label="Team and audit">
        <div className="flex items-center justify-between">
          <h2>Add salesperson</h2>
          <button className="quiet" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            setBusy(true);
            try {
              await api("users", Object.fromEntries(new FormData(form)));
              form.reset();
              dialog.current?.close();
              refresh();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Sales username
            <input
              required
              minLength={3}
              maxLength={40}
              pattern="[a-z][a-z0-9_-]{2,39}"
              autoComplete="off"
              name="username"
              placeholder="Lowercase letters, digits, underscores or hyphens"
            />
          </label>
          <label>
            Initial password
            <input
              type="password"
              required
              autoComplete="new-password"
              name="password"
              minLength={14}
              maxLength={256}
            />
          </label>
          <button disabled={busy}>Create salesperson</button>
        </form>
        {error && <p role="alert">{error}</p>}
        <h3>Sales accounts</h3>
        {accounts.map((a) => (
          <p key={a.id}>
            {a.username}{" "}
            <button
              disabled={busy}
              className="quiet"
              onClick={() =>
                change(
                  "accounts/" + a.id + "/" + (a.active ? "disable" : "enable"),
                )
              }
            >
              {a.active ? "Disable" : "Enable"}
            </button>
          </p>
        ))}
        <h3>Potential duplicates</h3>
        {!pairs.length && <p>No candidates</p>}
        {pairs.map(({ pair, matches }) => (
          <section
            key={pair.map((x) => x.id).join()}
            className="my-3 p-2 bg-slate-50"
          >
            <strong>Matching {matches.join(", ")}</strong>
            {pair.map((row) => (
              <div key={row.id} className="my-2">
                {row.name} · {row.source} · {row.stage} · {date(row.created_at)}{" "}
                · {accounts.find((a) => a.id === row.owner_id)?.username}
                <button
                  className="quiet"
                  disabled={busy}
                  onClick={() => change("leads/" + row.id + "/archive/archive")}
                >
                  Archive {row.id.slice(0, 8)}
                </button>
              </div>
            ))}
            <button
              disabled={busy}
              onClick={() =>
                change(
                  "duplicates/" + pair[0].id + "/" + pair[1].id + "/distinct",
                )
              }
            >
              Keep separate
            </button>
          </section>
        ))}
        <h3>Archived leads</h3>
        {archived.map((a) => (
          <p key={a.id}>
            {a.name}
            <button
              disabled={busy}
              className="quiet"
              onClick={() => change("leads/" + a.id + "/archive/restore")}
            >
              Restore paused
            </button>
          </p>
        ))}
        <h3>Latest 100 audit entries</h3>
        {events?.map((r, i) => (
          <p key={i} className="border-b border-slate-200 py-2 text-sm">
            {date(r.created_at)} · {r.username || "System"} · {r.action} ·{" "}
            {r.entity} <small>{r.record_id?.slice(0, 8)}</small>
          </p>
        ))}
      </dialog>
    </>
  );
}
