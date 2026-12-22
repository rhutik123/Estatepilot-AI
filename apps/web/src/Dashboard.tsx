import { ArrowRight, CalendarCheck, Clock, Plus, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { api, date, money, type Row } from "./api";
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
  username,
  workspaceRevision = 0,
  onNavigate,
  onOpenLead,
  onAddLead,
}: {
  data: Record<string, Row[]>;
  admin: boolean;
  username?: string;
  workspaceRevision?: number;
  onNavigate: (target: "leads" | "followups" | "reports" | "properties") => void;
  onOpenLead: (lead: Row) => void;
  onAddLead: () => void;
}) {
  const [overview, setOverview] = useState<Overview>();
  const [overdue, setOverdue] = useState<Row[]>([]);
  const [dueToday, setDueToday] = useState<Row[]>([]);
  const [upcoming, setUpcoming] = useState<Row[]>([]);
  const [newLeads, setNewLeads] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stale = false;
    setLoading(true);
    setError("");
    const range = Object.fromEntries(dayRange(new Date()));
    Promise.all([
      api<Overview>("overview?" + dayRange(new Date())),
      api<{ items: Row[] }>("work/tasks", {
        ...range,
        period: "overdue",
        limit: 5,
        offset: 0,
      }),
      api<{ items: Row[] }>("work/tasks", {
        ...range,
        period: "today",
        limit: 5,
        offset: 0,
      }),
      api<{ items: Row[] }>("work/tasks", {
        ...range,
        period: "upcoming",
        limit: 4,
        offset: 0,
      }),
      api<{ items: Row[] }>("work/browse/leads", {
        state: "new",
        limit: 6,
        offset: 0,
      }),
    ])
      .then(([ov, od, td, up, nl]) => {
        if (stale) return;
        setOverview(ov);
        setOverdue(od.items ?? []);
        setDueToday(td.items ?? []);
        setUpcoming(up.items ?? []);
        setNewLeads(nl.items ?? []);
      })
      .catch((e) => {
        if (!stale) setError((e as Error).message);
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [workspaceRevision]);

  const totals = overview?.totals ?? {};
  const todayStats = overview?.today ?? {};
  const channelLabel = (c: string) =>
    c === "visit"
      ? "Site visit"
      : c === "call"
        ? "Call customer"
        : c === "whatsapp"
          ? "WhatsApp message"
          : "Reminder";

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="ep-page-head">
        <div>
          <h1>{username ? `Good day, ${username}` : "Home"}</h1>
          <p>
            {Number(totals.Overdue ?? 0) > 0
              ? `You have ${totals.Overdue} overdue follow-ups and ${totals.New ?? 0} new inquiries waiting.`
              : "Review today’s follow-ups and respond to new customer inquiries."}
          </p>
        </div>
        <div className="ep-actions">
          <button
            className="ep-btn-secondary"
            onClick={() => onNavigate("leads")}
          >
            View all leads
          </button>
          <button onClick={onAddLead}>
            <Plus size={16} /> Add lead
          </button>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}

      {/* Restrained 4-metric business bar */}
      {overview && (
        <section className="ep-kpi-grid" aria-label="Business overview">
          <div className={"ep-kpi " + (Number(totals.Overdue ?? 0) > 0 ? "warn" : "")}>
            <span className="ep-kpi-label">Overdue follow-ups</span>
            <span className="ep-kpi-value">{totals.Overdue ?? 0}</span>
            <span className="ep-kpi-sub">Needs action now</span>
          </div>
          <div className="ep-kpi">
            <span className="ep-kpi-label">Due today</span>
            <span className="ep-kpi-value">{totals["Due today"] ?? 0}</span>
            <span className="ep-kpi-sub">{todayStats["Calls logged"] ?? 0} calls logged today</span>
          </div>
          <div className="ep-kpi accent">
            <span className="ep-kpi-label">New inquiries</span>
            <span className="ep-kpi-value">{totals.New ?? 0}</span>
            <span className="ep-kpi-sub">{todayStats["Leads added"] ?? 0} added today</span>
          </div>
          <div className="ep-kpi">
            <span className="ep-kpi-label">Active leads</span>
            <span className="ep-kpi-value">{totals.Active ?? 0}</span>
            <span className="ep-kpi-sub">{totals.Won ?? 0} converted ({totals.Conversion ?? "—"})</span>
          </div>
        </section>
      )}

      {/* Deliberate natural-height two-column workspace */}
      <div className="ep-grid-2">
        {/* Left column: Follow-ups stack */}
        <div className="ep-col-stack">
          <section className="ep-card">
            <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0">
              <h2 className="flex items-center gap-2">
                <CalendarCheck size={16} className="text-emerald-800" />
                Today’s follow-ups & overdue
              </h2>
              <button
                className="ux-link-btn"
                onClick={() => onNavigate("followups")}
              >
                All follow-ups <ArrowRight size={13} />
              </button>
            </div>
            {loading ? (
              <p role="status" className="p-5 text-sm text-stone-500 m-0">
                Loading follow-ups…
              </p>
            ) : overdue.length === 0 && dueToday.length === 0 ? (
              <div className="ep-empty">
                <h3>Nothing overdue or due today</h3>
                <p>You’re caught up on customer follow-ups for today.</p>
              </div>
            ) : (
              <div>
                {[
                  ...overdue.map((task) => ({ task, isOverdue: true })),
                  ...dueToday
                    .filter((t) => !overdue.some((o) => o.id === t.id))
                    .map((task) => ({ task, isOverdue: false })),
                ].map(({ task: t, isOverdue }) => (
                  <div key={t.id} className="ux-row">
                    <div className="ux-row-main">
                      <span className="ux-row-title flex items-center gap-2">
                        {t.name}
                        {isOverdue && (
                          <span className="badge high">Overdue</span>
                        )}
                      </span>
                      <span className="ux-row-sub">
                        {channelLabel(t.channel)} · {date(t.due)}
                        {t.project ? ` · ${t.project}` : ""}
                      </span>
                    </div>
                    <button
                      className="ux-link-btn"
                      onClick={() =>
                        onOpenLead({ id: t.lead_id, name: t.name })
                      }
                    >
                      Open lead
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="ep-card">
            <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0">
              <h2 className="flex items-center gap-2">
                <Clock size={16} className="text-stone-600" />
                Upcoming tasks
              </h2>
            </div>
            {upcoming.length === 0 ? (
              <div className="ep-empty">
                <h3>No upcoming tasks scheduled</h3>
                <p>Schedule a call or site visit from any lead’s page.</p>
              </div>
            ) : (
              <div>
                {upcoming.map((t) => (
                  <div key={t.id} className="ux-row">
                    <div className="ux-row-main">
                      <span className="ux-row-title">{t.name}</span>
                      <span className="ux-row-sub">
                        {channelLabel(t.channel)} · {date(t.due)}
                        {t.project ? ` · ${t.project}` : ""}
                      </span>
                    </div>
                    <button
                      className="ux-link-btn subtle"
                      onClick={() =>
                        onOpenLead({ id: t.lead_id, name: t.name })
                      }
                    >
                      Open lead
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column: New inquiries + Admin team snapshot */}
        <div className="ep-col-stack">
          <section className="ep-card">
            <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0">
              <h2 className="flex items-center gap-2">
                <UserPlus size={16} className="text-emerald-800" />
                New inquiries
              </h2>
              <button
                className="ux-link-btn"
                onClick={() => onNavigate("leads")}
              >
                All leads <ArrowRight size={13} />
              </button>
            </div>
            {loading ? (
              <p role="status" className="p-5 text-sm text-stone-500 m-0">
                Loading inquiries…
              </p>
            ) : newLeads.length === 0 ? (
              <div className="ep-empty">
                <h3>No new inquiries waiting</h3>
                <p>Add a lead whenever a customer calls or messages.</p>
                <button onClick={onAddLead}>
                  <Plus size={15} /> Add lead
                </button>
              </div>
            ) : (
              <div>
                {newLeads.map((lead) => (
                  <div key={lead.id} className="ux-row">
                    <div className="ux-row-main">
                      <span className="ux-row-title">{lead.name}</span>
                      <span className="ux-row-sub">
                        {lead.phone || lead.source || "Direct inquiry"}
                        {lead.budget_inr ? ` · ${money(lead.budget_inr)}` : ""}
                        {lead.project_id
                          ? ` · ${
                              data.projects.find(
                                (p) => p.id === lead.project_id,
                              )?.name ?? ""
                            }`
                          : ""}
                      </span>
                    </div>
                    <button
                      className="ux-link-btn"
                      onClick={() => onOpenLead(lead)}
                    >
                      Open lead
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {admin && overview && data.owners.length > 0 && (
            <section className="ep-card">
              <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0">
                <h2>Team performance</h2>
                <button
                  className="ux-link-btn"
                  onClick={() => onNavigate("reports")}
                >
                  Reports <ArrowRight size={13} />
                </button>
              </div>
              <div className="overflow-x-auto">
                <table aria-label="Team performance">
                  <thead>
                    <tr>
                      <th>Salesperson</th>
                      <th>Leads</th>
                      <th>Won</th>
                      <th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.owners.map((p) => {
                      const s = overview.owners[p.id] ?? {
                        "Total leads": 0,
                        Won: 0,
                        Conversion: "—",
                      };
                      return (
                        <tr key={p.id}>
                          <td>
                            <strong>{p.username}</strong>
                          </td>
                          <td>{s["Total leads"]}</td>
                          <td>{s.Won}</td>
                          <td>{s.Conversion}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
