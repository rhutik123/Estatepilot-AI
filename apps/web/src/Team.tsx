import { useState, useRef } from "react";
import { api, date, type Row } from "./api";
export default function Team({ refresh }: { refresh: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [events, setEvents] = useState<Row[]>();
  const [error, setError] = useState("");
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
            setEvents(await api<Row[]>("audit"));
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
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
              pattern="[a-z][a-z0-9_]{2,39}"
              autoComplete="off"
              name="username"
              placeholder="Lowercase letters, digits or underscores"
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
