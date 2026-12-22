import { useEffect, useRef, useState } from "react";
import { CalendarPlus, History, ArrowRight, Clock3 } from "lucide-react";
import { api, date, pretty, money, type Row } from "./api";
import { RefreshCw } from "lucide-react";
import { Avatar } from "./Sales";
import { dayRange } from "./metrics";
import { outcomes, stages } from "./Editor";

import { useList } from "./useList";
export type Context = { projects: Row[]; owners: Row[] };
export function Pager({
  total,
  index,
  setIndex,
  size = 10,
}: {
  total: number;
  index: number;
  setIndex: (n: number) => void;
  size?: number;
}) {
  return (
    <footer>
      {total} results · Page {index / size + 1}
      <button
        className="quiet"
        aria-label="Previous"
        disabled={!index}
        onClick={() => setIndex(index - size)}
      >
        ‹
      </button>
      <button
        className="quiet"
        aria-label="Next"
        disabled={index + size >= total}
        onClick={() => setIndex(index + size)}
      >
        ›
      </button>
    </footer>
  );
}
export function Select({
  label,
  options,
  value,
  change,
}: {
  label: string;
  options: Row[] | string[];
  value: string;
  change: (s: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">{label}</option>
      {options.map((item) =>
        typeof item === "string" ? (
          <option key={item} value={item}>
            {pretty(item)}
          </option>
        ) : (
          <option key={item.id} value={item.id}>
            {item.name ?? item.username}
          </option>
        ),
      )}
    </select>
  );
}
type BoardProps = {
  data: Context;
  filters: { state: string };
  revision: number;
  edit: (r: Row) => void;
  activity: (r: Row) => void;
};
export function Board(props: BoardProps) {
  return (
    <div className="pipeline" aria-label="Sales pipeline">
      {stages
        .filter((s) => !props.filters.state || props.filters.state === s)
        .map((stage) => (
          <Lane
            key={stage + JSON.stringify(props.filters) + props.revision}
            {...props}
            stage={stage}
          />
        ))}
    </div>
  );
}
function Lane({
  stage,
  data,
  filters,
  revision,
  edit,
  activity,
}: BoardProps & { stage: string }) {
  const [index, setIndex] = useState(0);
  const { result, error } = useList(
    "work/browse/leads",
    { ...filters, state: stage, limit: 5, offset: index },
    revision,
  );
  return (
    <section className="lane" aria-label={pretty(stage)}>
      <div className="flex justify-between items-center">
        <strong>{pretty(stage)}</strong>
        <span className={"badge " + stage}>{result?.total ?? "…"}</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {result?.items.map((r) => (
        <div className="deal" key={r.id}>
          <button className="quiet" onClick={() => edit(r)}>
            <Avatar name={r.name} />
            {r.name} <ArrowRight size={15} />
          </button>
          <p>
            {data.projects.find((p) => p.id === r.project_id)?.name ??
              "No project"}
          </p>
          <b>{money(r.budget_inr)}</b>
          <p>
            {pretty(r.priority)} priority ·{" "}
            {data.owners.find((o) => o.id === r.owner_id)?.username ??
              "Assigned to me"}
          </p>
          <button
            className="quiet"
            aria-label={"Activity " + r.name}
            onClick={() => activity(r)}
          >
            <Clock3 size={15} />
            {r.next_due ? date(r.next_due) : "Schedule"}
          </button>
        </div>
      ))}
      {result?.total === 0 && <p className="py-6 text-center">No leads</p>}
      {result && result.total > 5 && (
        <Pager
          index={index}
          setIndex={setIndex}
          size={5}
          total={result.total}
        />
      )}
    </section>
  );
}
function When({ value }: { value: string }) {
  const late = new Date(value).getTime() < Date.now();
  return (
    <span className={late ? "late" : ""}>
      {late ? "Overdue · " : ""}
      {date(value)}
    </span>
  );
}
export function Tasks({
  data,
  revision,
  activity,
  refresh,
}: {
  data: Context;
  revision: number;
  activity: (row: Row) => void;
  refresh: () => void;
}) {
  const [period, setPeriod] = useState("open");
  const [channel, setChannel] = useState("");
  const [owner, setOwner] = useState("");
  const [project, setProject] = useState("");
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Row>();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const { result, error } = useList(
    "work/tasks",
    {
      ...Object.fromEntries(dayRange(now)),
      q,
      project: project || null,
      owner: owner || null,
      period,
      channel,
      offset: index,
    },
    revision + Math.floor(+now / 60000),
  );
  useEffect(() => {
    if (index && result && result.total <= index)
      setIndex(Math.max(0, index - 10));
  }, [index, result]);
  return (
    <>
      <h1>Follow-ups</h1>
      <p className="hint">
        Manage manual calls, site visits, reminders, and scheduled WhatsApp
        messages.
      </p>
      <section className="panel taskList">
        <div className="tools">
          {["open", "today", "overdue", "upcoming", "history"].map((v) => (
            <button
              className={period === v ? "" : "quiet"}
              aria-pressed={period === v}
              key={v}
              onClick={() => {
                setPeriod(v);
                setIndex(0);
              }}
            >
              {pretty(v)}
            </button>
          ))}
          <button
            className="quiet ml-auto refresh"
            aria-label="Refresh"
            onClick={refresh}
          >
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
        <div className="tools pt-0">
          <input
            type="search"
            aria-label="Search tasks"
            placeholder="Search tasks or leads"
            maxLength={100}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIndex(0);
            }}
          />
          <Select
            label="All activities"
            options={["reminder", "call", "visit", "whatsapp"]}
            value={channel}
            change={(s) => {
              setChannel(s);
              setIndex(0);
            }}
          />
          <Select
            label="All projects"
            options={data.projects}
            value={project}
            change={(s) => {
              setProject(s);
              setIndex(0);
            }}
          />
          {!!data.owners.length && (
            <Select
              label="All salespeople"
              options={data.owners}
              value={owner}
              change={(s) => {
                setOwner(s);
                setIndex(0);
              }}
            />
          )}
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : !result ? (
          <p className="p-6" role="status">
            Loading tasks…
          </p>
        ) : (
          <>
            {!result.total && (
              <p className="p-8 text-center">No matching tasks</p>
            )}
            {result.items.map((t) => (
              <div className="taskrow" key={t.id}>
                <div>
                  <span className="badge">
                    {t.channel === "visit"
                      ? "Site visit"
                      : t.channel === "call"
                        ? "Manual call required"
                        : t.channel === "whatsapp"
                          ? "Automated message"
                          : pretty(t.channel)}
                  </span>{" "}
                  {period === "history" ? date(t.due) : <When value={t.due} />}
                  <p className="hint">
                    {t.project ?? "No project"} · {t.username}
                  </p>
                </div>
                <div>
                  <button
                    className="quiet"
                    onClick={() => activity({ id: t.lead_id, name: t.name })}
                  >
                    <Avatar name={t.name} />
                    {t.name}
                  </button>
                  <p>{t.body}</p>
                  {t.resolution && <p>{t.resolution}</p>}
                </div>
                {period === "history" ? (
                  <b>{pretty(t.status)}</b>
                ) : t.channel === "whatsapp" ? (
                  <span>Simulator</span>
                ) : (
                  <button onClick={() => setSelected(t)}>Manage</button>
                )}
              </div>
            ))}
            <Pager index={index} setIndex={setIndex} total={result.total} />
          </>
        )}
      </section>
      {selected && (
        <Manage
          task={selected}
          close={() => setSelected(undefined)}
          saved={() => {
            setSelected(undefined);
            refresh();
          }}
        />
      )}
    </>
  );
}

function Manage({
  task,
  close,
  saved,
}: {
  task: Row;
  close: () => void;
  saved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [action, setAction] = useState("complete");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <dialog ref={ref} onCancel={close} aria-label="Manage task">
      <h2>
        {pretty(task.channel)} · {task.name}
      </h2>
      <p>{task.body}</p>
      <p>{date(task.due)}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          setBusy(true);
          try {
            await api("work/" + task.lead_id + "/tasks/" + task.id, {
              action,
              expected: task.due,
              outcome: form.get("outcome") || null,
              notes: form.get("notes"),
              due:
                action === "reschedule"
                  ? new Date(String(form.get("due"))).toISOString()
                  : null,
            });
            saved();
          } catch (err) {
            setError((err as Error).message);
            setBusy(false);
          }
        }}
      >
        <label>
          Action
          <select value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="complete">Complete</option>
            {task.channel === "visit" && (
              <option value="no_show">No show</option>
            )}
            {!task.sequence_id && (
              <>
                <option value="reschedule">Reschedule</option>
                <option value="cancel">Cancel task</option>
              </>
            )}
          </select>
        </label>
        {action === "reschedule" && (
          <label>
            New time
            <input type="datetime-local" name="due" required />
          </label>
        )}
        {action === "complete" && task.channel === "call" && (
          <label>
            Call outcome
            <select className="w-full" name="outcome" required>
              <option value="">Choose outcome</option>
              {outcomes.map((o) => (
                <option key={o} value={o}>
                  {pretty(o)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Outcome or notes
          <textarea name="notes" maxLength={500} />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>Save activity</button>
        <button type="button" className="quiet" onClick={close}>
          Close
        </button>
      </form>
    </dialog>
  );
}

export function Activity({
  lead,
  projects,
  close,
  refresh,
}: {
  lead: Row;
  projects: Row[];
  close: () => void;
  refresh: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [channel, setChannel] = useState("visit");
  const [events, setEvents] = useState<Row[]>([]);
  const [index, setIndex] = useState(0);
  const [rev, setRev] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const path = "work/" + lead.id + "/";
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    let stale = false;
    api<Row[]>(path + "timeline?offset=" + index)
      .then((r) => {
        if (!stale) setEvents(r);
      })
      .catch((e) => {
        if (!stale) setError(e.message);
      });
    return () => {
      stale = true;
    };
  }, [path, index, rev]);
  return (
    <dialog
      className="activity"
      ref={ref}
      onCancel={close}
      aria-label="Lead activity"
    >
      <div className="flex justify-between items-center">
        <h2>{lead.name}</h2>
        <button className="quiet" onClick={close}>
          Close
        </button>
      </div>
      <details>
        <summary>
          <CalendarPlus size={16} className="inline" /> Schedule call or site
          visit
        </summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const fields = new FormData(form);
            setBusy(true);
            setError("");
            try {
              await api(path + "schedule", {
                channel,
                body: fields.get("body"),
                due: new Date(String(fields.get("due"))).toISOString(),
                project_id: fields.get("project"),
              });
              form.reset();
              setChannel("visit");
              setIndex(0);
              setRev((v) => v + 1);
              refresh();
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Activity type
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
            >
              <option value="visit">Site visit</option>
              <option value="call">Call</option>
            </select>
          </label>
          {channel === "visit" && (
            <label>
              Visit project
              <select
                name="project"
                required
                defaultValue={lead.project_id ?? ""}
              >
                <option value="">Choose project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Scheduled time
            <input name="due" type="datetime-local" required />
          </label>
          <label>
            Activity details
            <input
              name="body"
              required
              maxLength={500}
              placeholder="Meeting point or call topic"
            />
          </label>
          <button disabled={busy}>Schedule activity</button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {rev > 0 && (
        <p role="status">Scheduled. Manage this activity in Tasks.</p>
      )}
      <h3>
        <History className="inline" size={17} /> Activity timeline
      </h3>
      <ol className="timeline">
        {events.map((item) => (
          <li key={item.id}>
            <small>{date(item.at)}</small>
            <p>
              <b>{pretty(item.title)}</b>
            </p>
            <p>{item.detail}</p>
            {item.due && <p>Scheduled for {date(item.due)}</p>}
          </li>
        ))}
      </ol>
      <div className="flex justify-between">
        {index > 0 && (
          <button className="quiet" onClick={() => setIndex(index - 25)}>
            Newer
          </button>
        )}
        {events.length === 25 && (
          <button className="quiet" onClick={() => setIndex(index + 25)}>
            Older
          </button>
        )}
      </div>
    </dialog>
  );
}
