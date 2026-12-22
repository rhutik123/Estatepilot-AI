import { useList } from "./useList";
import { Avatar, Due, Finder, StageShortcuts } from "./Sales";
import { Activity, Board, Tasks, Pager, Select, type Context } from "./Daily";
import Team from "./Team";
import Notifications from "./Notifications";
import Dashboard from "./Dashboard";
import { ChartColumn } from "lucide-react";
import Knowledge from "./Knowledge";
import Transfer from "./Transfer";
import { useState, useEffect, useRef } from "react";
import {
  Users,
  SlidersHorizontal,
  ArrowUpDown,
  ChevronRight,
  Database,
  Building2,
  Building,
  DoorOpen,
  LogOut,
  Plus,
  Phone,
  Pencil,
  Search,
  History,
  ListChecks,
  Columns3,
} from "lucide-react";
import { api, pretty, date, money, type Profile, type Row } from "./api";
import { Brand } from "./Identity";
import Editor, { stages, statuses } from "./Editor";

const pages = { leads: Users, projects: Building, units: DoorOpen };
const columns = {
  leads: ["name", "stage", "project", "budget", "next_followup"],
  projects: ["name", "location", "amenities", "description"],
  units: ["unit", "project", "configuration", "area", "price", "status"],
};
type Page = keyof typeof pages;
type Mode = "list" | "board" | "tasks" | "overview";

function parseHash(): { page: Page; mode: Mode } {
  const key = window.location.hash.replace(/^#\/?/, "").trim();
  if (key === "overview") return { page: "leads", mode: "overview" };
  if (key === "tasks") return { page: "leads", mode: "tasks" };
  if (key === "pipeline") return { page: "leads", mode: "board" };
  if (key === "projects" || key === "units" || key === "leads") {
    return { page: key, mode: "list" };
  }
  return { page: "leads", mode: "list" };
}

function hashFor(page: Page, mode: Mode) {
  if (mode === "overview") return "#/overview";
  if (mode === "tasks") return "#/tasks";
  if (mode === "board") return "#/pipeline";
  return "#/" + page;
}

export default function Workspace({
  user,
  exit,
}: {
  user: Profile;
  exit: () => void;
}) {
  const initial = parseHash();
  const [page, setPage] = useState<Page>(initial.page);
  const [data, setData] = useState<Context>();
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [index, setIndex] = useState(0);
  const [sort, setSort] = useState("");
  const [edit, setEdit] = useState<{ page: string; row: Row }>();
  const [selected, setSelected] = useState("");
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [revision, refresh] = useState(0);
  const [project, setProject] = useState("");
  const [owner, setOwner] = useState("");
  const [priority, setPriority] = useState("");
  const [activity, setActivity] = useState<Row>();
  const filters = {
    q,
    sort,
    state: filter,
    project: project || null,
    owner: owner || null,
    priority: priority || null,
  };
  const { result, error: listError } = useList(
    mode === "list" ? "work/browse/" + page : "",
    { ...filters, offset: index },
    revision,
  );
  const rows = result?.items ?? [];
  const invalidate = () => refresh((v) => v + 1);
  const lastHash = useRef(hashFor(initial.page, initial.mode));
  function navigate(
    next: Page,
    view: Mode = "list",
    syncHash = true,
  ) {
    window.scrollTo(0, 0);
    setExpanded(false);
    setMode(view);
    setPage(next);
    setIndex(0);
    setFilter("");
    setQ("");
    setSort("");
    setOwner("");
    setPriority("");
    setProject("");
    const target = hashFor(next, view);
    lastHash.current = target;
    if (syncHash && window.location.hash !== target) {
      window.location.hash = target;
    }
  }
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === lastHash.current) return;
      const next = parseHash();
      navigate(next.page, next.mode, false);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const admin = user.role === "admin";
  async function reload() {
    setError("");
    invalidate();
    try {
      const [projects, owners] = await Promise.all([
        api<Row[]>("work/projects"),
        admin ? api<Row[]>("users") : [],
      ]);
      setData({ projects, owners });
    } catch (err) {
      setError((err as Error).message);
    }
  }
  useEffect(() => {
    void reload();
  }, []);
  function cell(row: Row, key: string) {
    switch (key) {
      case "unit":
        return row.building + "-" + row.number;
      case "project":
        return data?.projects.find((p) => p.id === row.project_id)?.name ?? "—";
      case "budget":
        return money(row.budget_inr);
      case "price":
        return money(row.price_inr);
      case "area":
        return row.area_sqft + " sq ft";
      case "next_followup":
        return date(row.next_due);
      case "status":
      case "stage":
        return pretty(row[key]);
      default:
        return row[key] || "—";
    }
  }
  const narrowed = Boolean(q || project || owner || priority);
  function clear(stage = "") {
    setFilter(stage);
    setIndex(0);
    setProject("");
    setOwner("");
    setPriority("");
    setQ("");
  }
  const title =
    mode === "board"
      ? "Pipeline"
      : mode === "list"
        ? pretty(page)
        : pretty(mode);
  const writable = admin || page === "leads";
  return (
    <div className="workspace">
      <nav aria-label="Workspace">
        <Brand />
        <small>Workspace</small>
        <div className="destinations">
          <button
            aria-current={mode === "overview" ? "page" : undefined}
            onClick={() => navigate("leads", "overview")}
          >
            <ChartColumn size={19} />
            Overview
          </button>
          <button
            aria-current={mode === "tasks" ? "page" : undefined}
            onClick={() => navigate("leads", "tasks")}
          >
            <ListChecks size={19} />
            Tasks
          </button>
          <button
            aria-current={mode === "board" ? "page" : undefined}
            onClick={() => navigate("leads", "board")}
          >
            <Columns3 size={19} />
            Pipeline
          </button>
          {Object.entries(pages).map(([name, Icon]) => (
            <button
              key={name}
              data-area={name}
              aria-current={
                mode === "list" && page === name ? "page" : undefined
              }
              onClick={() => {
                setSelected("");
                navigate(name as Page);
              }}
            >
              <Icon size={19} />
              {pretty(name)}
            </button>
          ))}
        </div>
        <div className="profile">
          <Avatar name={user.username} />
          <div>
            <b>{user.username}</b>
            <small>{pretty(user.role)}</small>
          </div>
        </div>
        <button
          className="logout"
          onClick={async () => {
            try {
              await api("logout", {});
              exit();
            } catch {
              setError("Sign out failed. Retry.");
            }
          }}
        >
          <LogOut size={18} />
          Sign out
        </button>
      </nav>
      <main>
        <header>
          <div className="crumb">
            Workspace <ChevronRight size={15} /> <b>{title}</b>
          </div>
          <Finder
            projects={data?.projects ?? []}
            open={(kind, row) => {
              navigate(kind);
              if (kind === "leads") setActivity(row);
              else if (kind === "projects") {
                setSelected(row.id);
                setProject(row.id);
              } else {
                setProject(row.project_id);
                setQ((row.building + "-" + row.number).slice(0, 100));
              }
            }}
          />
          <Notifications
            openTarget={(kind) =>
              kind === "tasks"
                ? navigate("leads", "tasks")
                : navigate("leads", "list")
            }
          />
          {admin && <Team refresh={reload} />}
          <span className="tag">
            <Database size={13} />
            Demo data
          </span>
          <span className="mobileUser" title={user.username}>
            <Avatar name={user.username} />
          </span>
        </header>
        <article>
          {activity && data && (
            <Activity
              lead={activity}
              projects={data.projects}
              close={() => setActivity(undefined)}
              refresh={invalidate}
            />
          )}
          {mode === "tasks" && data ? (
            <Tasks
              data={data}
              revision={revision}
              refresh={invalidate}
              activity={setActivity}
            />
          ) : mode === "overview" && data ? (
            <Dashboard
              data={data}
              admin={admin}
              workspaceRevision={revision}
            />
          ) : (
            <>
              <div className="pageHead">
                <div>
                  <h1>{mode === "board" ? "Sales pipeline" : pretty(page)}</h1>
                  <p className="hint">
                    {mode === "board"
                      ? "Select a lead to change stage or use the clock to schedule an activity."
                      : page === "leads"
                        ? "Track inquiries, manage follow-ups and schedule visits."
                        : page === "projects"
                          ? "Browse projects and search their brochures."
                          : "Check availability, prices and property details."}
                  </p>
                </div>
                <div className="pageActions">
                  {mode === "list" && admin && page !== "projects" && (
                    <Transfer
                      key={page}
                      page={page}
                      filters={filters}
                      reload={reload}
                    />
                  )}
                  {writable && data && (
                    <button onClick={() => setEdit({ page, row: {} })}>
                      <Plus size={17} />
                      Add {page.slice(0, -1)}
                    </button>
                  )}
                </div>
              </div>
              {page === "leads" && mode === "list" && (
                <StageShortcuts
                  revision={revision}
                  active={narrowed ? "filtered" : filter}
                  select={clear}
                />
              )}
              {error && (
                <p role="alert">
                  {error} <button onClick={reload}>Retry</button>
                </p>
              )}
              {!data && !error && <p role="status">Loading…</p>}
              {data && (
                <section className="panel records">
                  {page === "projects" && (
                    <>
                      <label id="brochurePicker" className="brochurePicker">
                        Brochures{" "}
                        <select
                          value={selected}
                          onChange={(e) => setSelected(e.target.value)}
                        >
                          <option value="">Select project</option>
                          {data.projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      {data.projects
                        .filter((p) => p.id === selected)
                        .map((p) => (
                          <Knowledge key={p.id} project={p} admin={admin} />
                        ))}
                    </>
                  )}
                  <div className="tools" data-expanded={expanded}>
                    <label>
                      <Search size={16} />
                      <input
                        type="search"
                        maxLength={100}
                        aria-label="Search"
                        placeholder={"Search " + page}
                        value={q}
                        onChange={(e) => {
                          setQ(e.target.value);
                          setIndex(0);
                        }}
                      />
                    </label>
                    {page !== "projects" && (
                      <button
                        className="quiet moreFilters"
                        aria-expanded={expanded}
                        onClick={() => setExpanded(!expanded)}
                      >
                        <SlidersHorizontal size={16} />
                        Filters{project || owner || priority ? " •" : ""}
                      </button>
                    )}
                    <div className="extraFilters">
                      {(page !== "projects" || project) && (
                        <Select
                          label="All projects"
                          options={data.projects}
                          value={project}
                          change={(v) => {
                            setProject(v);
                            setIndex(0);
                          }}
                        />
                      )}
                      {page === "leads" && admin && (
                        <Select
                          label="All salespeople"
                          options={data.owners}
                          value={owner}
                          change={(v) => {
                            setOwner(v);
                            setIndex(0);
                          }}
                        />
                      )}
                      {page === "leads" && (
                        <Select
                          label="All priorities"
                          options={["high", "medium", "normal"]}
                          value={priority}
                          change={(v) => {
                            setPriority(v);
                            setIndex(0);
                          }}
                        />
                      )}
                    </div>
                    {page !== "projects" && (
                      <select
                        aria-label="Filter"
                        value={filter}
                        onChange={(e) => {
                          setFilter(e.target.value);
                          setIndex(0);
                        }}
                      >
                        <option value="">
                          All {page === "leads" ? "stages" : "statuses"}
                        </option>
                        {(page === "leads" ? stages : statuses).map((v) => (
                          <option key={v} value={v}>
                            {pretty(v)}
                          </option>
                        ))}
                      </select>
                    )}
                    {(narrowed || filter) && (
                      <button className="quiet reset" onClick={() => clear()}>
                        Clear filters
                      </button>
                    )}
                    {mode === "list" && (
                      <select
                        className="mobileSort"
                        aria-label="Sort records"
                        value={sort}
                        onChange={(e) => {
                          setSort(e.target.value);
                          setIndex(0);
                        }}
                      >
                        <option value="">Sort by</option>
                        {columns[page].flatMap((k) =>
                          [k, "-" + k].map((key) => (
                            <option key={key} value={key}>
                              {pretty(k)}{" "}
                              {key.startsWith("-") ? "descending" : "ascending"}
                            </option>
                          )),
                        )}
                      </select>
                    )}
                  </div>
                  {mode === "board" ? (
                    <Board
                      data={data}
                      filters={filters}
                      revision={revision}
                      edit={(row) => setEdit({ page: "leads", row })}
                      activity={setActivity}
                    />
                  ) : listError ? (
                    <p role="alert">
                      {listError}
                      <button onClick={invalidate}>Retry</button>
                    </p>
                  ) : !result ? (
                    <p role="status" className="p-6">
                      Loading…
                    </p>
                  ) : (
                    <>
                      <div className="overflow-x-auto">
                        <table aria-label={pretty(page)}>
                          <thead>
                            <tr>
                              {columns[page].map((k) => (
                                <th
                                  key={k}
                                  aria-sort={
                                    sort === k
                                      ? "ascending"
                                      : sort === "-" + k
                                        ? "descending"
                                        : "none"
                                  }
                                >
                                  <button
                                    className="quiet"
                                    onClick={() => {
                                      setSort(sort === k ? "-" + k : k);
                                      setIndex(0);
                                    }}
                                  >
                                    {k === "next_followup"
                                      ? "Next follow-up"
                                      : pretty(k)}
                                    {sort === k ? (
                                      " ↑"
                                    ) : sort === "-" + k ? (
                                      " ↓"
                                    ) : (
                                      <ArrowUpDown size={12} />
                                    )}
                                  </button>
                                </th>
                              ))}
                              {writable && <th>Actions</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((row) => (
                              <tr key={row.id}>
                                {columns[page].map((k) => (
                                  <td
                                    key={k}
                                    className={"col-" + k}
                                    data-label={
                                      k === "next_followup"
                                        ? "Next follow-up"
                                        : pretty(k)
                                    }
                                  >
                                    {k === "name" && page === "leads" ? (
                                      <button
                                        className="quiet person"
                                        onClick={() => setActivity(row)}
                                      >
                                        <Avatar name={row.name} />
                                        <span>
                                          {row.name}
                                          <small>{row.source}</small>
                                        </span>
                                      </button>
                                    ) : k === "name" && page === "projects" ? (
                                      <button
                                        className="quiet propertyLink"
                                        aria-label={"Brochures for " + row.name}
                                        onClick={() => {
                                          setSelected(row.id);
                                          document
                                            .getElementById("brochurePicker")
                                            ?.scrollIntoView({
                                              block: "start",
                                            });
                                        }}
                                      >
                                        <Building2 size={17} />
                                        {row.name}
                                      </button>
                                    ) : k === "project" ? (
                                      <span className="projectName">
                                        <Building2 size={15} />
                                        {cell(row, k)}
                                      </span>
                                    ) : k === "next_followup" ? (
                                      <Due value={row.next_due} />
                                    ) : ["stage", "status"].includes(k) ? (
                                      <span className={"badge " + row[k]}>
                                        {cell(row, k)}
                                      </span>
                                    ) : (
                                      cell(row, k)
                                    )}
                                  </td>
                                ))}
                                {writable && (
                                  <td className="recordActions">
                                    <div className="flex">
                                      {page === "leads" && (
                                        <button
                                          className="quiet"
                                          title="Activity timeline and scheduling"
                                          aria-label={"Activity " + row.name}
                                          onClick={() => setActivity(row)}
                                        >
                                          <History size={16} />
                                          <span>Activity</span>
                                        </button>
                                      )}
                                      {page === "leads" && (
                                        <button
                                          className="quiet"
                                          title="Call history"
                                          aria-label={
                                            "Call history " + row.name
                                          }
                                          onClick={() =>
                                            setEdit({ page: "calls", row })
                                          }
                                        >
                                          <Phone size={16} />
                                        </button>
                                      )}
                                      <button
                                        className="quiet"
                                        title="Edit"
                                        aria-label={
                                          "Edit " + cell(row, columns[page][0])
                                        }
                                        onClick={() => setEdit({ page, row })}
                                      >
                                        <Pencil size={16} />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      {!rows.length && (
                        <p className="p-8 text-center">No matching {page}</p>
                      )}
                      <Pager
                        total={result.total}
                        index={index}
                        setIndex={setIndex}
                      />
                    </>
                  )}
                </section>
              )}
              {edit && data && (
                <Editor
                  {...edit}
                  owners={data.owners}
                  projects={data.projects}
                  close={() => {
                    setEdit(undefined);
                    invalidate();
                  }}
                  saved={() => {
                    setEdit(undefined);
                    setIndex(0);
                    void reload();
                  }}
                />
              )}
            </>
          )}
        </article>
      </main>
    </div>
  );
}
