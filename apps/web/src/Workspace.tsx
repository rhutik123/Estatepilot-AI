import {
  BarChart3,
  Building2,
  CalendarCheck,
  Camera,
  Columns3,
  Database,
  FileCheck2,
  Home,
  List,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Search,
  Settings as SettingsIcon,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, money, pretty, type Profile, type Row } from "./api";
import AccountsWorkspace from "./AccountsWorkspace";
import Attendance from "./Attendance";
import Bookings from "./Bookings";
import { Board, Pager, Select, Tasks, type Context } from "./Daily";
import Dashboard from "./Dashboard";
import Editor from "./Editor";
import { Brand } from "./Identity";
import LeadDetails from "./LeadDetails";
import Notifications from "./Notifications";
import Properties from "./Properties";
import ReportsBridge from "./ReportsBridge";
import "./reports.css";
import { Avatar, Due, Finder } from "./Sales";
import Settings from "./Settings";
import Transfer from "./Transfer";
import { useList } from "./useList";

type Route =
  | "home"
  | "leads"
  | "properties"
  | "bookings"
  | "followups"
  | "attendance"
  | "accounts"
  | "reports"
  | "settings";

function parseHash(): Route {
  const key = window.location.hash.replace(/^#\/?/, "").trim();
  if (key === "home" || key === "overview" || key === "dashboard") return "home";
  if (key === "tasks" || key === "followups") return "followups";
  if (key === "attendance") return "attendance";
  if (key === "accounts" || key === "bills") return "accounts";
  if (key === "bookings" || key === "holds" || key === "customers" || key === "loans")
    return "bookings";
  if (key === "properties" || key === "projects" || key === "units")
    return "properties";
  if (key === "reports") return "reports";
  if (key === "settings") return "settings";
  if (key === "leads" || key === "pipeline") return "leads";
  return "home";
}

function hashFor(route: Route) {
  return "#/" + route;
}

const routeTitles: Record<Route, string> = {
  home: "Home",
  leads: "Leads",
  properties: "Properties",
  bookings: "Bookings",
  followups: "Follow-ups",
  attendance: "Attendance",
  accounts: "Accounts",
  reports: "Reports",
  settings: "Settings",
};

const leadQueues: { id: string; label: string; stage: string }[] = [
  { id: "all", label: "All leads", stage: "" },
  { id: "new", label: "New inquiries", stage: "new" },
  { id: "interested", label: "Interested", stage: "qualified" },
  { id: "visits", label: "Site visits", stage: "site_visit_scheduled" },
  { id: "negotiation", label: "Negotiating", stage: "negotiation" },
  { id: "won", label: "Converted", stage: "won" },
];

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
    return initial === "settings" && !admin ? "home" : initial;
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
  const [index, setIndex] = useState(0);
  const [edit, setEdit] = useState<{ page: string; row: Row }>();
  const [mustChangePw, setMustChangePw] = useState(false);
  const [roles, setRoles] = useState<string[]>([]);
  const canAccounts = admin || roles.includes("accounts");
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const lastHash = useRef(hashFor(route));
  const invalidate = () => refresh((v) => v + 1);

  function navigate(next: Route, syncHash = true) {
    const safeNext = next === "settings" && !admin ? "home" : next;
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
    api<{ must_change_password?: boolean; roles?: string[] }>("rbac/me")
      .then((me) => {
        setMustChangePw(Boolean(me.must_change_password));
        if (Array.isArray(me.roles)) setRoles(me.roles);
      })
      .catch(() => {});
  }, []);

  async function submitPasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    if (pwNew.length < 14) {
      setPwError("New password must be at least 14 characters.");
      return;
    }
    if (pwNew !== pwConfirm) {
      setPwError("New password and confirmation do not match.");
      return;
    }
    setPwBusy(true);
    try {
      await api("rbac/change-password", {
        current_password: pwCurrent,
        new_password: pwNew,
      });
      setPwCurrent("");
      setPwNew("");
      setPwConfirm("");
      setMustChangePw(false);
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setPwBusy(false);
    }
  }

  const filters = {
    q,
    state: stageFilter,
    project: projectFilter || null,
    owner: ownerFilter || null,
  };
  const { result, error: listError } = useList(
    route === "leads" && leadView === "list" && !selectedLead
      ? "work/browse/leads"
      : "",
    { ...filters, offset: index, limit: 12 },
    revision,
  );
  const rows = result?.items ?? [];
  const hasFilters = Boolean(q || projectFilter || ownerFilter);

  const primaryNav: { id: Route; label: string; icon: typeof Users }[] = [
    { id: "home", label: "Home", icon: Home },
    { id: "leads", label: "Leads", icon: Users },
    { id: "properties", label: "Properties", icon: Building2 },
    { id: "bookings", label: "Bookings", icon: FileCheck2 },
    { id: "followups", label: "Follow-ups", icon: CalendarCheck },
    { id: "attendance", label: "Attendance", icon: Camera },
    ...(canAccounts ? [{ id: "accounts" as Route, label: "Accounts", icon: Receipt }] : []),
    { id: "reports", label: "Reports", icon: BarChart3 },
  ];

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
              <div className="ep-nav-label ep-hide-collapsed">Admin</div>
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

          {data && route === "home" && (
            <Dashboard
              data={data}
              admin={admin}
              username={user.username}
              workspaceRevision={revision}
              onNavigate={(target) => navigate(target)}
              onOpenLead={(lead) => {
                navigate("leads");
                setSelectedLead(lead);
              }}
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
            <div className="flex flex-col gap-4">
              <div className="ep-page-head">
                <div>
                  <h1>Leads</h1>
                  <p>
                    See who needs a call, understand what they want, and track
                    their progress.
                  </p>
                </div>
                <div className="ep-actions">
                  {admin && (
                    <details className="ux-menu">
                      <summary>
                        <MoreHorizontal size={15} /> More
                      </summary>
                      <div className="ux-menu-panel p-2">
                        <Transfer
                          page="leads"
                          filters={filters}
                          reload={reload}
                        />
                      </div>
                    </details>
                  )}
                  <button onClick={() => setEdit({ page: "leads", row: {} })}>
                    <Plus size={16} /> Add lead
                  </button>
                </div>
              </div>

              {/* Simple workflow views */}
              <div
                className="ux-tabs"
                role="tablist"
                aria-label="Lead views"
              >
                {leadQueues.map((tab) => (
                  <button
                    key={tab.id}
                    role="tab"
                    aria-selected={
                      leadView === "list" && stageFilter === tab.stage
                    }
                    onClick={() => {
                      setLeadView("list");
                      setStageFilter(tab.stage);
                      setIndex(0);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
                <button
                  role="tab"
                  className="ml-auto"
                  aria-selected={leadView === "board"}
                  onClick={() => setLeadView("board")}
                >
                  <Columns3 size={14} className="inline mr-1" /> Board
                </button>
                {leadView === "board" && (
                  <button
                    className="ux-link-btn subtle"
                    onClick={() => setLeadView("list")}
                  >
                    <List size={14} /> List
                  </button>
                )}
              </div>

              {/* Clean search & narrow filters */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 flex-1 min-w-[220px] max-w-[360px]">
                  <Search size={15} className="text-slate-400" />
                  <input
                    type="search"
                    maxLength={100}
                    aria-label="Search leads"
                    placeholder="Search customer name or phone"
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setIndex(0);
                    }}
                    className="ep-search-input"
                  />
                </label>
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
                {(hasFilters || stageFilter) && (
                  <button
                    className="ux-link-btn subtle"
                    onClick={() => {
                      setQ("");
                      setProjectFilter("");
                      setOwnerFilter("");
                      setStageFilter("");
                      setIndex(0);
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>

              <section className="ep-card">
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
                    <h3>No customers in this view</h3>
                    <p>
                      {hasFilters || stageFilter
                        ? "Try resetting your filters or check another tab."
                        : "Add your first customer inquiry to get started."}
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
                            <th>Customer</th>
                            <th>Interested property</th>
                            <th>Budget</th>
                            <th>Stage</th>
                            <th>Next follow-up</th>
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
                                {data.projects.find(
                                  (p) => p.id === row.project_id,
                                )?.name ?? "—"}
                              </td>
                              <td>{money(row.budget_inr)}</td>
                              <td>
                                <span className={"badge " + row.stage}>
                                  {pretty(row.stage)}
                                </span>
                              </td>
                              <td>
                                <Due value={row.next_due} />
                              </td>
                              <td>
                                <div className="flex items-center gap-1 whitespace-nowrap">
                                  <button
                                    className="ux-link-btn"
                                    aria-label={"Open " + row.name}
                                    onClick={() => setSelectedLead(row)}
                                  >
                                    View lead
                                  </button>
                                  <button
                                    className="ux-link-btn subtle"
                                    aria-label={"Call " + row.name}
                                    onClick={() =>
                                      setEdit({ page: "calls", row })
                                    }
                                  >
                                    Call
                                  </button>
                                  <button
                                    className="ux-link-btn subtle"
                                    aria-label={"Edit " + row.name}
                                    onClick={() =>
                                      setEdit({ page: "leads", row })
                                    }
                                  >
                                    Edit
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
                      size={12}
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

          {data && route === "bookings" && (
            <Bookings
              projects={data.projects}
              admin={admin}
              revision={revision}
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

          {data && route === "attendance" && (
            <Attendance
              projects={data.projects}
              admin={admin}
              revision={revision}
            />
          )}

          {data && route === "accounts" && canAccounts && (
            <AccountsWorkspace
              projects={data.projects}
              onOpenBookings={() => navigate("bookings")}
            />
          )}

          {data && route === "reports" && (
            <div className="flex flex-col gap-5">
              <div className="ep-page-head">
                <div>
                  <h1>Reports</h1>
                  <p>
                    Conversion trends, follow-up activity, and team performance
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

          {mustChangePw && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="pw-change-title"
            >
              <form
                onSubmit={(e) => void submitPasswordChange(e)}
                className="ep-card ep-card-pad w-full max-w-md flex flex-col gap-3 shadow-lg"
              >
                <h2 id="pw-change-title" className="text-lg font-semibold m-0">
                  Update your password
                </h2>
                <p className="text-sm text-stone-600 m-0">
                  Your account requires a new password before continuing. Use at
                  least 14 characters.
                </p>
                {pwError && (
                  <p role="alert" className="text-sm text-red-700 m-0">
                    {pwError}
                  </p>
                )}
                <label className="flex flex-col gap-1 text-sm">
                  Current password
                  <input
                    type="password"
                    required
                    value={pwCurrent}
                    onChange={(e) => setPwCurrent(e.target.value)}
                    autoComplete="current-password"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  New password
                  <input
                    type="password"
                    required
                    minLength={14}
                    value={pwNew}
                    onChange={(e) => setPwNew(e.target.value)}
                    autoComplete="new-password"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  Confirm new password
                  <input
                    type="password"
                    required
                    minLength={14}
                    value={pwConfirm}
                    onChange={(e) => setPwConfirm(e.target.value)}
                    autoComplete="new-password"
                  />
                </label>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    className="ep-btn-secondary"
                    onClick={async () => {
                      try {
                        await api("logout", {});
                      } finally {
                        exit();
                      }
                    }}
                  >
                    Sign out
                  </button>
                  <button type="submit" disabled={pwBusy}>
                    {pwBusy ? "Saving…" : "Update password"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
