import {
  ArrowUpDown,
  BarChart3,
  Building2,
  CalendarCheck,
  Columns3,
  Database,
  History,
  LayoutDashboard,
  List,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Phone,
  Plus,
  Search,
  Settings as SettingsIcon,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, money, pretty, type Profile, type Row } from "./api";
import { Board, Pager, Select, Tasks, type Context } from "./Daily";
import Dashboard from "./Dashboard";
import Editor, { stages } from "./Editor";
import { Brand } from "./Identity";
import LeadDetails from "./LeadDetails";
import Notifications from "./Notifications";
import Properties from "./Properties";
import ReportsBridge from "./ReportsBridge";
import "./reports.css";
import { Avatar, Due, Finder, StageShortcuts } from "./Sales";
import Settings from "./Settings";
import Transfer from "./Transfer";
import { useList } from "./useList";

type Route =
  | "dashboard"
  | "leads"
  | "properties"
  | "followups"
  | "reports"
  | "settings";

function parseHash(): Route {
  const key = window.location.hash.replace(/^#\/?/, "").trim();
  if (key === "overview" || key === "dashboard") return "dashboard";
  if (key === "tasks" || key === "followups") return "followups";
  if (key === "properties" || key === "projects" || key === "units")
    return "properties";
  if (key === "reports") return "reports";
  if (key === "settings") return "settings";
  return "leads";
}

function hashFor(route: Route) {
  return "#/" + route;
}

const routeTitles: Record<Route, string> = {
  dashboard: "Dashboard",
  leads: "Leads",
  properties: "Properties",
  followups: "Follow-ups",
  reports: "Reports",
  settings: "Settings",
};

export default function Workspace({
  user,
  exit,
}: {
  user: Profile;
  exit: () => void;
}) {
  const admin = user.role === "admin";
  const [route, setRoute] = useState<Route>(() => {
    const initial = parseHash();
    return initial === "settings" && !admin ? "dashboard" : initial;
  });
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [leadView, setLeadView] = useState<"list" | "board">("list");
  const [selectedLead, setSelectedLead] = useState<Row>();
  const [data, setData] = useState<Context>();
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);

  // Leads filters
  const [q, setQ] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [sort, setSort] = useState("");
  const [index, setIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [edit, setEdit] = useState<{ page: string; row: Row }>();

  const lastHash = useRef(hashFor(route));
  const invalidate = () => refresh((v) => v + 1);

  function navigate(next: Route, syncHash = true) {
    const safeNext = next === "settings" && !admin ? "dashboard" : next;
    window.scrollTo(0, 0);
    setMobileOpen(false);
    setSelectedLead(undefined);
    setRoute(safeNext);
    const target = hashFor(safeNext);
    lastHash.current = target;
    if (syncHash && window.location.hash !== target) {
      window.location.hash = target;
    }
  }

  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === lastHash.current) return;
      navigate(parseHash(), false);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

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

  const filters = {
    q,
    sort,
    state: stageFilter,
    project: projectFilter || null,
    owner: ownerFilter || null,
    priority: priorityFilter || null,
  };
  const { result, error: listError } = useList(
    route === "leads" && leadView === "list" && !selectedLead
      ? "work/browse/leads"
      : "",
    { ...filters, offset: index },
    revision,
  );
  const rows = result?.items ?? [];
  const narrowed = Boolean(q || projectFilter || ownerFilter || priorityFilter);

  function clearFilters(stage = "") {
    setStageFilter(stage);
    setProjectFilter("");
    setOwnerFilter("");
    setPriorityFilter("");
    setQ("");
    setIndex(0);
  }

  const primaryNav: { id: Route; label: string; icon: typeof Users }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "leads", label: "Leads", icon: Users },
    { id: "properties", label: "Properties", icon: Building2 },
    { id: "followups", label: "Follow-ups", icon: CalendarCheck },
    { id: "reports", label: "Reports", icon: BarChart3 },
  ];

  const leadColumns = ["name", "stage", "project", "budget", "next_followup"];

  return (
    <div
      className="ep-shell"
      data-collapsed={collapsed}
      data-mobile-open={mobileOpen}
    >
      <div className="ep-backdrop" onClick={() => setMobileOpen(false)} />

      <aside className="ep-sidebar" aria-label="Primary navigation">
        <div className="ep-sidebar-top">
          <span className="ep-hide-collapsed">
            <Brand />
          </span>
          <button
            className="quiet ep-desktop-collapse"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} />
            ) : (
              <PanelLeftClose size={18} />
            )}
          </button>
          <button
            className="quiet ep-mobile-menu"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={18} />
          </button>
        </div>

        <nav className="ep-nav-group" aria-label="Workspace">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className="ep-nav-item"
                title={item.label}
                aria-current={route === item.id ? "page" : undefined}
                onClick={() => navigate(item.id)}
              >
                <Icon size={18} />
                <span className="ep-hide-collapsed">{item.label}</span>
              </button>
            );
          })}

          {admin && (
            <>
              <div className="ep-nav-label ep-hide-collapsed">
                Administration
              </div>
              <button
                className="ep-nav-item"
                title="Settings"
                aria-current={route === "settings" ? "page" : undefined}
                onClick={() => navigate("settings")}
              >
                <SettingsIcon size={18} />
                <span className="ep-hide-collapsed">Settings</span>
              </button>
            </>
          )}
        </nav>

        <div className="ep-sidebar-footer">
          <div className="ep-user-row">
            <Avatar name={user.username} />
            <div className="ep-user-meta ep-hide-collapsed">
              <b>{user.username}</b>
              <small>{pretty(user.role)}</small>
            </div>
          </div>
          <button
            className="ep-nav-item"
            title="Sign out"
            onClick={async () => {
              try {
                await api("logout", {});
                exit();
              } catch {
                setError("Sign out failed. Retry.");
              }
            }}
          >
            <LogOut size={17} />
            <span className="ep-hide-collapsed">Sign out</span>
          </button>
        </div>
      </aside>

      <div className="ep-main">
        <header className="ep-topbar">
          <div className="ep-topbar-left">
            <button
              className="quiet ep-mobile-menu"
              aria-label="Open menu"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={20} />
            </button>
            <strong className="text-sm font-semibold text-slate-800">
              {selectedLead ? selectedLead.name : routeTitles[route]}
            </strong>
          </div>

          <div className="ep-topbar-right">
            <Finder
              projects={data?.projects ?? []}
              open={(kind, row) => {
                if (kind === "leads") {
                  navigate("leads");
                  setSelectedLead(row);
                } else {
                  navigate("properties");
                }
              }}
            />
            <Notifications
              openTarget={(kind) =>
                navigate(kind === "tasks" ? "followups" : "leads")
              }
            />
            <span className="ep-chip demo hidden sm:inline-flex">
              <Database size={12} /> Demo data
            </span>
          </div>
        </header>

        <main className="ep-content">
          {error && (
            <p role="alert">
              {error} <button onClick={() => void reload()}>Retry</button>
            </p>
          )}
          {!data && !error && <p role="status">Loading workspace…</p>}

          {data && route === "dashboard" && (
            <Dashboard
              data={data}
              admin={admin}
              workspaceRevision={revision}
              onNavigate={(target) =>
                navigate(target === "tasks" ? "followups" : target)
              }
              onAddLead={() => setEdit({ page: "leads", row: {} })}
            />
          )}

          {data && route === "leads" && selectedLead && (
            <LeadDetails
              lead={selectedLead}
              projects={data.projects}
              owners={data.owners}
              admin={admin}
              onBack={() => {
                setSelectedLead(undefined);
                invalidate();
              }}
              onEdit={(row) => setEdit({ page: "leads", row })}
              onLogCall={(row) => setEdit({ page: "calls", row })}
              refresh={invalidate}
            />
          )}

          {data && route === "leads" && !selectedLead && (
            <div className="flex flex-col gap-5">
              <div className="ep-page-head">
                <div>
                  <h1>Leads</h1>
                  <p>
                    Manage customer inquiries, track progress, and schedule
                    follow-ups.
                  </p>
                </div>
                <div className="ep-actions">
                  <div className="ep-tabs" role="tablist" aria-label="View mode">
                    <button
                      role="tab"
                      aria-selected={leadView === "list"}
                      onClick={() => setLeadView("list")}
                    >
                      <List size={15} /> List
                    </button>
                    <button
                      role="tab"
                      aria-selected={leadView === "board"}
                      onClick={() => setLeadView("board")}
                    >
                      <Columns3 size={15} /> Board
                    </button>
                  </div>
                  {admin && leadView === "list" && (
                    <Transfer page="leads" filters={filters} reload={reload} />
                  )}
                  <button onClick={() => setEdit({ page: "leads", row: {} })}>
                    <Plus size={16} /> Add lead
                  </button>
                </div>
              </div>

              {leadView === "list" && (
                <StageShortcuts
                  revision={revision}
                  active={narrowed ? "filtered" : stageFilter}
                  select={clearFilters}
                />
              )}

              <section className="ep-card">
                <div className="tools" data-expanded={expanded}>
                  <label>
                    <Search size={16} />
                    <input
                      type="search"
                      maxLength={100}
                      aria-label="Search leads"
                      placeholder="Search name, phone or project"
                      value={q}
                      onChange={(e) => {
                        setQ(e.target.value);
                        setIndex(0);
                      }}
                    />
                  </label>
                  <button
                    className="quiet moreFilters"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                  >
                    <SlidersHorizontal size={16} />
                    Filters
                    {projectFilter || ownerFilter || priorityFilter ? " •" : ""}
                  </button>
                  <div className="extraFilters">
                    <Select
                      label="All projects"
                      options={data.projects}
                      value={projectFilter}
                      change={(v) => {
                        setProjectFilter(v);
                        setIndex(0);
                      }}
                    />
                    {admin && (
                      <Select
                        label="All salespeople"
                        options={data.owners}
                        value={ownerFilter}
                        change={(v) => {
                          setOwnerFilter(v);
                          setIndex(0);
                        }}
                      />
                    )}
                    <Select
                      label="All priorities"
                      options={["high", "medium", "normal"]}
                      value={priorityFilter}
                      change={(v) => {
                        setPriorityFilter(v);
                        setIndex(0);
                      }}
                    />
                  </div>
                  <select
                    aria-label="Filter stage"
                    value={stageFilter}
                    onChange={(e) => {
                      setStageFilter(e.target.value);
                      setIndex(0);
                    }}
                  >
                    <option value="">All statuses</option>
                    {stages.map((s) => (
                      <option key={s} value={s}>
                        {pretty(s)}
                      </option>
                    ))}
                  </select>
                  {(narrowed || stageFilter) && (
                    <button
                      className="quiet reset"
                      onClick={() => clearFilters()}
                    >
                      Clear filters
                    </button>
                  )}
                </div>

                {leadView === "board" ? (
                  <Board
                    data={data}
                    filters={filters}
                    revision={revision}
                    edit={(row) => setEdit({ page: "leads", row })}
                    activity={(row) => setSelectedLead(row)}
                  />
                ) : listError ? (
                  <p role="alert" className="p-6">
                    {listError} <button onClick={invalidate}>Retry</button>
                  </p>
                ) : !result ? (
                  <p role="status" className="p-6">
                    Loading leads…
                  </p>
                ) : rows.length === 0 ? (
                  <div className="ep-empty">
                    <h3>No leads found</h3>
                    <p>
                      {narrowed || stageFilter
                        ? "Try clearing your search or filters to see more leads."
                        : "Add your first customer inquiry to start managing your sales pipeline."}
                    </p>
                    <button onClick={() => setEdit({ page: "leads", row: {} })}>
                      <Plus size={15} /> Add lead
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table aria-label="Leads">
                        <thead>
                          <tr>
                            {leadColumns.map((k) => (
                              <th key={k}>
                                <button
                                  className="quiet"
                                  onClick={() => {
                                    setSort(sort === k ? "-" + k : k);
                                    setIndex(0);
                                  }}
                                >
                                  {k === "stage"
                                    ? "Status"
                                    : k === "next_followup"
                                      ? "Next follow-up"
                                      : k === "project"
                                        ? "Interested property"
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
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr key={row.id}>
                              <td>
                                <button
                                  className="quiet person"
                                  onClick={() => setSelectedLead(row)}
                                >
                                  <Avatar name={row.name} />
                                  <span>
                                    {row.name}
                                    <small>{row.phone || row.source}</small>
                                  </span>
                                </button>
                              </td>
                              <td>
                                <span className={"badge " + row.stage}>
                                  {pretty(row.stage)}
                                </span>
                              </td>
                              <td>
                                {data.projects.find(
                                  (p) => p.id === row.project_id,
                                )?.name ?? "—"}
                              </td>
                              <td>{money(row.budget_inr)}</td>
                              <td>
                                <Due value={row.next_due} />
                              </td>
                              <td>
                                <div className="flex items-center gap-1">
                                  <button
                                    className="quiet"
                                    aria-label={"Open " + row.name}
                                    title="Open lead details"
                                    onClick={() => setSelectedLead(row)}
                                  >
                                    <History size={15} />
                                  </button>
                                  <button
                                    className="quiet"
                                    aria-label={"Log call " + row.name}
                                    title="Add call note"
                                    onClick={() =>
                                      setEdit({ page: "calls", row })
                                    }
                                  >
                                    <Phone size={15} />
                                  </button>
                                  <button
                                    className="quiet"
                                    aria-label={"Edit " + row.name}
                                    title="Edit lead"
                                    onClick={() =>
                                      setEdit({ page: "leads", row })
                                    }
                                  >
                                    <Pencil size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <Pager
                      total={result.total}
                      index={index}
                      setIndex={setIndex}
                    />
                  </>
                )}
              </section>
            </div>
          )}

          {data && route === "properties" && (
            <Properties
              projects={data.projects}
              admin={admin}
              revision={revision}
              reload={reload}
              onAddProject={() => setEdit({ page: "projects", row: {} })}
              onEditProject={(row) => setEdit({ page: "projects", row })}
              onAddUnit={() => setEdit({ page: "units", row: {} })}
              onEditUnit={(row) => setEdit({ page: "units", row })}
            />
          )}

          {data && route === "followups" && (
            <Tasks
              data={data}
              revision={revision}
              refresh={invalidate}
              activity={(lead) => {
                navigate("leads");
                setSelectedLead(lead);
              }}
            />
          )}

          {data && route === "reports" && (
            <div className="flex flex-col gap-5">
              <div className="ep-page-head">
                <div>
                  <h1>Reports</h1>
                  <p>
                    Track lead conversion, follow-up activity, and sales trends
                    (demo data).
                  </p>
                </div>
              </div>
              <ReportsBridge
                admin={admin}
                owner=""
                project=""
                stage=""
                monthly
                revision={revision}
              />
            </div>
          )}

          {data && route === "settings" && admin && (
            <Settings projects={data.projects} reload={reload} />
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
        </main>
      </div>
    </div>
  );
}
