import { Bell, Check, CheckCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, date, pretty, type Row } from "./api";

type Payload = { unread: number; total: number; items: Row[] };

export default function Notifications({
  openTarget,
}: {
  openTarget: (kind: "tasks" | "leads") => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Row[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load(onlyUnread = unreadOnly) {
    setError("");
    try {
      const qs = onlyUnread ? "?unread_only=true" : "";
      const data = await api<Payload>("notifications" + qs);
      setUnread(data.unread);
      setItems(data.items);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    void load(false);
  }, []);

  async function markOne(id: string) {
    setBusy(true);
    try {
      await api("notifications/" + id + "/read", {});
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function markAll() {
    setBusy(true);
    try {
      await api("notifications/read-all", {});
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        className="quiet"
        aria-label={
          unread ? `Notifications (${unread} unread)` : "Notifications"
        }
        onClick={() => {
          dialog.current?.showModal();
          void load();
        }}
      >
        <Bell size={18} />
        {unread > 0 && <span className="badge high">{unread}</span>}
      </button>
      <dialog ref={dialog} aria-label="Notifications">
        <div className="flex items-center justify-between gap-2">
          <h2>Notifications</h2>
          <button className="quiet" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <div className="flex items-center justify-between gap-2 my-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                const next = e.target.checked;
                setUnreadOnly(next);
                void load(next);
              }}
            />
            Unread only
          </label>
          {unread > 0 && (
            <button className="quiet" disabled={busy} onClick={markAll}>
              <CheckCheck size={15} /> Mark all read
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {!items.length && !error && (
          <p className="py-6 text-center text-sm text-slate-600">
            You are all caught up.
          </p>
        )}
        <div className="divide-y divide-slate-200">
          {items.map((n) => (
            <div
              key={n.id}
              className={"py-3 text-sm " + (n.read_at ? "opacity-70" : "")}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p>
                    <b>{n.title}</b>{" "}
                    <small className="text-slate-500">{pretty(n.kind)}</small>
                  </p>
                  {n.detail && <p className="text-slate-700">{n.detail}</p>}
                  <small className="text-slate-500">{date(n.created_at)}</small>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {n.link_kind === "tasks" || n.link_kind === "leads" ? (
                    <button
                      className="quiet"
                      onClick={() => {
                        dialog.current?.close();
                        openTarget(n.link_kind as "tasks" | "leads");
                      }}
                    >
                      Open
                    </button>
                  ) : null}
                  {!n.read_at && (
                    <button
                      className="quiet"
                      aria-label="Mark read"
                      disabled={busy}
                      onClick={() => markOne(n.id)}
                    >
                      <Check size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}
