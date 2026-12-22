import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Plus,
  RefreshCw,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, pretty, type Row } from "./api";
import { stages } from "./Editor";
import { dayRange } from "./metrics";

type Overview = {
  today: Record<string, number>;
  totals: Record<string, string | number>;
  projects: Record<string, number>;
  stages: Record<string, number>;
  owners: Record<string, Record<string, string | number>>;
};

export default function Dashboard({
  data,
  admin,
  workspaceRevision = 0,
  onNavigate,
  onAddLead,
}: {
  data: Record<string, Row[]>;
  admin: boolean;
  workspaceRevision?: number;
  onNavigate?: (target: "leads" | "tasks" | "reports" | "properties") => void;
  onAddLead?: () => void;
}) {
  const [revision, refresh] = useState(0);
  const [owner, setOwner] = useState("");
  const [project, setProject] = useState("");
  const [report, setReport] = useState<Overview>();
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    const params = dayRange(new Date());
    if (owner) params.set("owner", owner);
    if (project) params.set("project", project);
    setError("");
    api<Overview>("overview?" + params)
      .then((r) => {
        if (!stale) setReport(r);
      })
      .catch((e) => {
        if (!stale) setError((e as Error).message);
      });
    return () => {
      stale = true;
    };
  }, [owner, project, revision, workspaceRevision]);

  const totals = report?.totals ?? {};
  const today = report?.today ?? {};
  const overdue = Number(totals.Overdue ?? 0);
  const dueToday = Number(totals["Due today"] ?? 0);
  const totalLeads = Number(totals["Total leads"] ?? 0);

  const cards = admin
    ? [
        {
          label: "Total leads",
          value: totals["Total leads"] ?? "—",
          sub: `${totals.Active ?? 0} active in pipeline`,
          icon: Users,
          tone: "",
        },
        {
          label: "Qualified leads",
          value: totals.Qualified ?? "—",
          sub: `${totals.New ?? 0} new inquiries`,
          icon: CheckCircle2,
          tone: "accent",
        },
        {
          label: "Won deals",
          value: totals.Won ?? "—",
          sub: `${totals.Conversion ?? "—"} conversion rate`,
          icon: BarChart3,
          tone: "accent",
        },
        {
          label: "Overdue follow-ups",
          value: totals.Overdue ?? "—",
          sub: `${totals["Due today"] ?? 0} due today`,
          icon: CalendarClock,
          tone: overdue > 0 ? "warn" : "",
        },
      ]
    : [
        {
          label: "My active leads",
          value: totals.Active ?? "—",
          sub: `${totals["Total leads"] ?? 0} total assigned`,
          icon: Users,
          tone: "",
        },
        {
          label: "New inquiries",
          value: totals.New ?? "—",
          sub: `${today["Leads added"] ?? 0} added today`,
          icon: CheckCircle2,
          tone: "accent",
        },
        {
          label: "Follow-ups due today",
          value: totals["Due today"] ?? "—",
          sub: `${today["Calls logged"] ?? 0} calls logged today`,
          icon: CalendarClock,
          tone: dueToday > 0 ? "accent" : "",
        },
        {
          label: "Overdue follow-ups",
          value: totals.Overdue ?? "—",
          sub: overdue > 0 ? "Needs your attention" : "All caught up",
          icon: AlertCircle,
          tone: overdue > 0 ? "warn" : "",
        },
      ];

  return (
    <div className="flex flex-col gap-5">
      <div className="ep-page-head">
        <div>
          <h1>{admin ? "Dashboard" : "My Dashboard"}</h1>
          <p>
            {admin
              ? "See team performance, pending follow-ups, and active inquiries."
              : "Focus on today’s follow-ups and your active customer inquiries."}
          </p>
        </div>
        <div className="ep-actions">
          <button
            className="ep-btn-secondary"
            onClick={() => refresh((n) => n + 1)}
          >
            <RefreshCw size={15} />
            Refresh
          </button>
          {onAddLead && (
            <button onClick={onAddLead}>
              <Plus size={16} />
              Add lead
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Filter by project"
          value={project}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">All projects</option>
          {data.projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {admin && data.owners.length > 0 && (
          <select
            aria-label="Filter by salesperson"
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
          >
            <option value="">All salespeople</option>
            {data.owners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.username}
              </option>
            ))}
          </select>
        )}
        <span className="ep-chip demo ml-auto">
          Available units: <strong>{today["Available units"] ?? "—"}</strong>
        </span>
      </div>

      {error && <p role="alert">{error}</p>}
      {!report && !error && <p role="status">Loading dashboard…</p>}

      {report && (
        <>
          {/* Priority 4-card KPI row */}
          <section className="ep-kpi-grid" aria-label="Key metrics">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <div key={c.label} className={"ep-kpi " + c.tone}>
                  <div className="ep-kpi-label">
                    <span>{c.label}</span>
                    <Icon size={16} />
                  </div>
                  <div className="ep-kpi-value">{c.value}</div>
                  <div className="ep-kpi-sub">{c.sub}</div>
                </div>
              );
            })}
          </section>

          {/* What needs attention next */}
          <section className={"ep-attention" + (overdue > 0 ? "" : " calm")}>
            <div>
              <strong>
                {overdue > 0
                  ? `${overdue} overdue follow-up${overdue === 1 ? "" : "s"} need attention`
                  : dueToday > 0
                    ? `${dueToday} follow-up${dueToday === 1 ? "" : "s"} scheduled for today`
                    : "You’re all caught up on follow-ups"}
              </strong>
              <span>
                {today["Site visits"] ?? 0} site visits today ·{" "}
                {today["Calls logged"] ?? 0} calls logged ·{" "}
                {today["Leads added"] ?? 0} new inquiries today
              </span>
            </div>
            <div className="ep-actions">
              {onNavigate && (
                <button
                  className="ep-btn-secondary"
                  onClick={() => onNavigate("tasks")}
                >
                  Open follow-ups
                  <ArrowRight size={15} />
                </button>
              )}
              {onNavigate && (
                <button
                  className="ep-btn-secondary"
                  onClick={() => onNavigate("reports")}
                >
                  View reports
                </button>
              )}
            </div>
          </section>

          {/* Main 2-column summary */}
          <div className="ep-grid-2">
            <section className="ep-card ep-card-pad">
              <div className="ep-card-head">
                <h2>Lead pipeline overview</h2>
                {onNavigate && (
                  <button
                    className="quiet text-sm"
                    onClick={() => onNavigate("leads")}
                  >
                    View leads <ArrowRight size={14} />
                  </button>
                )}
              </div>
              {totalLeads === 0 ? (
                <div className="ep-empty">
                  <h3>No leads yet</h3>
                  <p>
                    Add your first customer inquiry to start tracking your sales
                    pipeline.
                  </p>
                  {onAddLead && (
                    <button onClick={onAddLead}>
                      <Plus size={15} /> Add lead
                    </button>
                  )}
                </div>
              ) : (
                stages.map((s) => {
                  const count = report.stages[s] ?? 0;
                  const pct = totalLeads ? (100 * count) / totalLeads : 0;
                  return (
                    <div key={s} className="ep-bar-row">
                      <span>{pretty(s)}</span>
                      <div className="ep-bar-track">
                        <div
                          className="ep-bar-fill"
                          style={{ width: pct + "%" }}
                        />
                      </div>
                      <strong className="text-right">{count}</strong>
                    </div>
                  );
                })
              )}
            </section>

            <section className="ep-card ep-card-pad flex flex-col gap-5">
              <div>
                <div className="ep-card-head">
                  <h2>Leads by project</h2>
                  {onNavigate && (
                    <button
                      className="quiet text-sm"
                      onClick={() => onNavigate("properties")}
                    >
                      <Building2 size={14} /> Properties
                    </button>
                  )}
                </div>
                {data.projects
                  .filter((p) => !project || project === p.id)
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between py-2 border-b border-slate-100 text-sm"
                    >
                      <span>{p.name}</span>
                      <strong>{report.projects[p.id] ?? 0}</strong>
                    </div>
                  ))}
                <div className="flex items-center justify-between py-2 text-sm text-slate-500">
                  <span>Unassigned</span>
                  <strong>{report.projects[""] ?? 0}</strong>
                </div>
              </div>

              {admin && data.owners.length > 0 && (
                <div>
                  <div className="ep-card-head">
                    <h2>Team performance</h2>
                  </div>
                  {data.owners
                    .filter((p) => !owner || owner === p.id)
                    .map((p) => {
                      const stats = report.owners[p.id] ?? {
                        "Total leads": 0,
                        Won: 0,
                        Conversion: "—",
                      };
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between py-2 border-b border-slate-100 text-sm"
                        >
                          <span className="font-medium">{p.username}</span>
                          <span className="text-slate-600">
                            {stats.Won} won / {stats["Total leads"]} ·{" "}
                            <strong>{stats.Conversion}</strong>
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
