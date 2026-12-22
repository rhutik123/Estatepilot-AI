import { ShieldCheck } from "lucide-react";
import { useState, useRef } from "react";
import { api, date, type Row } from "./api";
export default function Team({ refresh }: { refresh: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [events, setEvents] = useState<Row[]>();
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditOffset, setAuditOffset] = useState(0);
  const [auditEntity, setAuditEntity] = useState("");
  const [auditAction, setAuditAction] = useState("");
  const [error, setError] = useState("");
  const [pairs, setPairs] = useState<{ pair: Row[]; matches: string[] }[]>([]);
  const [accounts, setAccounts] = useState<(Row & { active: boolean })[]>([]);
  const [archived, setArchived] = useState<Row[]>([]);
  const [privacy, setPrivacy] = useState<{
    expired_sessions: number;
    old_read_notifications: number;
    anonymizable_leads: number;
  }>();
  const [purgeMsg, setPurgeMsg] = useState("");
  async function loadAudit(offset = auditOffset, entity = auditEntity, action = auditAction) {
    const params = new URLSearchParams({
      offset: String(offset),
      limit: "25",
    });
    if (entity) params.set("entity", entity);
    if (action) params.set("action", action);
    const res = await api<{ total: number; items: Row[] }>("audit/search?" + params);
    setAuditTotal(res.total);
    setEvents(res.items);
  }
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
            setPrivacy(await api("privacy/status"));
            setPurgeMsg("");
            setAuditOffset(0);
            await loadAudit(0, auditEntity, auditAction);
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
          <p key={a.id} className="flex items-center gap-2">
            <span>{a.name}</span>
            <button
              disabled={busy}
              className="quiet"
              onClick={() => change("leads/" + a.id + "/archive/restore")}
            >
              Restore paused
            </button>
            {!String(a.name).startsWith("Anonymized Lead ") && (
              <button
                disabled={busy}
                className="quiet"
                onClick={() => {
                  if (
                    !confirm(
                      "Permanently scrub PII for this archived lead? Aggregate analytics remain.",
                    )
                  )
                    return;
                  void (async () => {
                    setBusy(true);
                    try {
                      await api("privacy/leads/" + a.id + "/anonymize", {});
                      setArchived(await api<Row[]>("leads/archived"));
                      setPrivacy(await api("privacy/status"));
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  })();
                }}
              >
                Anonymize PII
              </button>
            )}
          </p>
        ))}
        <h3>Privacy & retention</h3>
        {privacy && (
          <div className="my-2 text-sm space-y-1">
            <p>
              Expired sessions: {privacy.expired_sessions} · Old read
              notifications (90d+): {privacy.old_read_notifications} ·
              Anonymizable archived leads: {privacy.anonymizable_leads}
            </p>
            <button
              className="quiet"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await api<{
                    expired_sessions: number;
                    old_read_notifications: number;
                  }>("privacy/purge", { dry_run: true, notification_days: 90 });
                  setPurgeMsg(
                    `Dry run: would purge ${res.expired_sessions} expired sessions and ${res.old_read_notifications} old read notifications.`,
                  );
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Preview retention purge
            </button>
            {purgeMsg && <p role="status">{purgeMsg}</p>}
          </div>
        )}
        <h3>Audit log</h3>
        <div className="flex flex-wrap gap-2 my-2">
          <select
            aria-label="Audit entity"
            value={auditEntity}
            onChange={(e) => {
              const v = e.target.value;
              setAuditEntity(v);
              setAuditOffset(0);
              void loadAudit(0, v, auditAction);
            }}
          >
            <option value="">All entities</option>
            {[
              "users",
              "leads",
              "units",
              "projects",
              "interactions",
              "followup_tasks",
              "sequences",
              "documents",
              "agent_runs",
              "messages",
            ].map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          <select
            aria-label="Audit action"
            value={auditAction}
            onChange={(e) => {
              const v = e.target.value;
              setAuditAction(v);
              setAuditOffset(0);
              void loadAudit(0, auditEntity, v);
            }}
          >
            <option value="">All actions</option>
            {["insert", "update", "login", "logout"].map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        {events?.map((r, i) => (
          <p key={i} className="border-b border-slate-200 py-2 text-sm">
            {date(r.created_at)} · {r.username || "System"} · {r.action} ·{" "}
            {r.entity} <small>{r.record_id?.slice(0, 8)}</small>
          </p>
        ))}
        <div className="flex items-center justify-between py-2 text-sm">
          <span>
            {auditTotal} entries · Page {Math.floor(auditOffset / 25) + 1}
          </span>
          <div className="flex gap-1">
            <button
              className="quiet"
              disabled={!auditOffset}
              onClick={() => {
                const next = Math.max(0, auditOffset - 25);
                setAuditOffset(next);
                void loadAudit(next, auditEntity, auditAction);
              }}
            >
              Previous
            </button>
            <button
              className="quiet"
              disabled={auditOffset + 25 >= auditTotal}
              onClick={() => {
                const next = auditOffset + 25;
                setAuditOffset(next);
                void loadAudit(next, auditEntity, auditAction);
              }}
            >
              Next
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
