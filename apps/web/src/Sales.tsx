import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  DoorOpen,
  Search,
  Users,
  X,
  UserPlus,
  Trophy,
  BadgeCheck,
  CalendarDays,
} from "lucide-react";
import { api, pretty, type Row } from "./api";
import { dayRange } from "./metrics";
import { useList } from "./useList";

export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const letters = /^\d+$/.test(words.at(-1)!)
    ? words.at(-1)!.slice(-2)
    : words.length > 1
      ? words[0][0] + words.at(-1)![0]
      : name.slice(0, 2);
  const color =
    Array.from(name).reduce((sum, c) => sum + c.charCodeAt(0), 0) % 6;
  return (
    <span aria-hidden className={"avatar tone" + color}>
      {letters.toUpperCase()}
    </span>
  );
}

export function Due({ value }: { value: string }) {
  if (!value) return <span className="muted">Unscheduled</span>;
  const at = new Date(value);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const label =
    at >= today && at < tomorrow
      ? "Today"
      : at.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          ...(at.getFullYear() !== today.getFullYear()
            ? { year: "numeric" }
            : {}),
        });
  const past = at.getTime() < Date.now();
  return (
    <time
      dateTime={value}
      className={past ? "due past" : "due"}
      title={at.toLocaleString()}
    >
      <CalendarDays size={14} />
      {past && <span className="sr-only">Overdue </span>}
      {label}
      <span>
        {at.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
      </span>
    </time>
  );
}

const shortcuts = [
  ["", "All leads", "Total leads", Users],
  ["new", "New", "New", UserPlus],
  ["qualified", "Qualified", "Qualified", BadgeCheck],
  ["won", "Won", "Won", Trophy],
] as const;

export function StageShortcuts({
  revision,
  active,
  select,
}: {
  revision: number;
  active: string;
  select: (stage: string) => void;
}) {
  const [stats, setStats] = useState<Record<string, number>>();
  useEffect(() => {
    let stale = false;
    api<{ totals: Record<string, number> }>("overview?" + dayRange(new Date()))
      .then((r) => {
        if (!stale) setStats(r.totals);
      })
      .catch(() => {
        if (!stale) setStats(undefined);
      });
    return () => {
      stale = true;
    };
  }, [revision]);
  return (
    <section className="shortcuts" aria-label="Lead shortcuts">
      {shortcuts.map(([stage, label, key, Icon]) => (
        <button
          key={key}
          className={"shortcut " + (stage || "all")}
          aria-pressed={active === stage}
          title={"Show " + label.toLowerCase() + " and clear other filters"}
          onClick={() => select(stage)}
        >
          <span className="glyph">
            <Icon size={20} />
          </span>
          <span>
            {label}
            <strong>{stats?.[key] ?? "—"}</strong>
          </span>
        </button>
      ))}
    </section>
  );
}

const kinds = { leads: Users, projects: Building2, units: DoorOpen };
type Kind = keyof typeof kinds;
export function Finder({
  open,
  projects,
}: {
  open: (kind: Kind, row: Row) => void;
  projects: Row[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<Kind>("leads");
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  const { result, error } = useList(
    visible ? "work/browse/" + kind : "",
    { q: query, limit: 6 },
    0,
  );
  useEffect(() => {
    ref.current
      ?.querySelector(".hit[data-selected=true]")
      ?.scrollIntoView({ block: "nearest" });
  }, [index, result]);
  function show() {
    setQuery("");
    setKind("leads");
    setIndex(0);
    setVisible(true);
    ref.current?.showModal();
    input.current?.focus();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        show();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function pick(r: Row) {
    ref.current?.close();
    open(kind, r);
  }
  const items = result?.items ?? [];
  return (
    <>
      <button
        className="finderButton"
        aria-label="Find in workspace"
        onClick={show}
      >
        <Search size={17} />
        <span>Find in workspace</span>
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        className="finder"
        ref={ref}
        aria-label="Find in workspace"
        onClose={() => setVisible(false)}
      >
        <div className="findInput">
          <Search size={18} />
          <input
            ref={input}
            type="search"
            maxLength={100}
            value={query}
            placeholder={"Find " + kind}
            aria-label="Find a record"
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (!items.length) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setIndex(
                  (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) %
                    items.length,
                );
              }
              if (
                e.key === "Enter" &&
                items[index] &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                pick(items[index]);
              }
            }}
          />
          <button
            className="quiet"
            aria-label="Dismiss"
            onClick={() => ref.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="findKinds">
          {(Object.keys(kinds) as Kind[]).map((k) => {
            const Icon = kinds[k];
            return (
              <button
                key={k}
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k);
                  setIndex(0);
                  input.current?.focus();
                }}
              >
                <Icon size={15} />
                {pretty(k)}
              </button>
            );
          })}
        </div>
        {error ? (
          <p role="alert">{error}</p>
        ) : !result ? (
          <p role="status">Looking up records…</p>
        ) : !items.length ? (
          <p>No matching {kind}</p>
        ) : (
          items.map((r, i) => (
            <button
              className="hit"
              key={r.id}
              data-selected={i === index}
              onClick={() => pick(r)}
            >
              <span>{r.name || r.building + "-" + r.number}</span>
              <small>
                {kind === "units" && (
                  <>
                    {
                      projects.find((project) => project.id === r.project_id)
                        ?.name
                    }{" "}
                    ·{" "}
                  </>
                )}
                {pretty(r.stage || r.location || r.configuration || kind)}
              </small>
              <ArrowRight size={16} />
            </button>
          ))
        )}
      </dialog>
    </>
  );
}
