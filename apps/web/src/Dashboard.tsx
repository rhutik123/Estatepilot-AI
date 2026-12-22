import { ArrowRight, CalendarCheck, Plus, UserPlus } from "lucide-react";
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
      api<{ items: Row[] }>("work/browse/leads", {
        state: "new",
        limit: 6,
        offset: 0,
      }),
    ])
      .then(([ov, od, td, nl]) => {
        if (stale) return;
        setOverview(ov);
        setOverdue(od.items ?? []);
        setDueToday(td.items ?? []);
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
  const attention = [
    ...overdue.map((task) => ({ task, isOverdue: true })),
    ...dueToday
      .filter((t) => !overdue.some((o) => o.id === t.id))
      .map((task) => ({ task, isOverdue: false })),
  ].slice(0, 8);

  return (
    <div className="flex flex-col gap-6">
      <div className="ep-page-head">
        <div>
          <h1>{username ? `Welcome, ${username}` : "Today’s work"}</h1>
          <p>
            Focus on customers waiting for a reply, overdue follow-ups, and new
            inquiries.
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

      {/* Compact status strip (not giant decorative cards) */}
      {overview && (
        <div className="ux-summary-strip" aria-label="Workspace summary">
          <span>
            <strong>{totals.Overdue ?? 0}</strong> overdue
          </span>
          <span>
            <strong>{totals["Due today"] ?? 0}</strong> due today
          </span>
          <span>
            <strong>{totals.New ?? 0}</strong> new inquiries
          </span>
          <span>
            <strong>{totals.Active ?? 0}</strong> active leads
          </span>
          <span>
            <strong>{todayStats["Calls logged"] ?? 0}</strong> calls logged
            today
          </span>
          <span>
            <strong>{totals.Won ?? 0}</strong> converted
          </span>
        </div>
      )}

      {/* Primary actionable lists */}
      <div className="ep-grid-2">
        <section className="ep-card">
          <div className="ep-card-head px-5 pt-4 pb-3 border-b border-slate-100 mb-0">
            <h2 className="flex items-center gap-2">
              <CalendarCheck size={16} className="text-teal-700" />
              Needs your attention today
            </h2>
            <button
              className="ux-link-btn"
              onClick={() => onNavigate("followups")}
            >
              All follow-ups <ArrowRight size={13} />
            </button>
          </div>

          {loading ? (
            <p role="status" className="p-5 text-sm text-slate-500 m-0">
              Loading follow-ups…
            </p>
          ) : attention.length === 0 ? (
            <div className="ep-empty">
              <h3>You’re all caught up</h3>
              <p>No overdue or scheduled follow-ups are waiting right now.</p>
            </div>
          ) : (
            <div>
              {attention.map(({ task: t, isOverdue }) => (
                <div key={t.id} className="ux-row">
                  <div className="ux-row-main">
                    <span className="ux-row-title flex items-center gap-2">
                      {t.name}
                      {isOverdue && (
                        <span className="badge high">Overdue</span>
                      )}
                    </span>
                    <span className="ux-row-sub">
                      {t.channel === "visit"
                        ? "Site visit"
                        : t.channel === "call"
                          ? "Call customer"
                          : t.channel === "whatsapp"
                            ? "WhatsApp message"
                            : "Reminder"}{" "}
                      · {date(t.due)}
                      {t.project ? ` · ${t.project}` : ""}
                    </span>
                  </div>
                  <div className="ux-row-actions">
                    <button
                      className="ux-link-btn"
                      onClick={() =>
                        onOpenLead({ id: t.lead_id, name: t.name })
                      }
                    >
                      Open lead
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="ep-card">
          <div className="ep-card-head px-5 pt-4 pb-3 border-b border-slate-100 mb-0">
            <h2 className="flex items-center gap-2">
              <UserPlus size={16} className="text-teal-700" />
              New inquiries
            </h2>
            <button
              className="ux-link-btn"
              onClick={() => onNavigate("leads")}
            >
              Manage leads <ArrowRight size={13} />
            </button>
          </div>

          {loading ? (
            <p role="status" className="p-5 text-sm text-slate-500 m-0">
              Loading new inquiries…
            </p>
          ) : newLeads.length === 0 ? (
            <div className="ep-empty">
              <h3>No new inquiries waiting</h3>
              <p>Add a customer inquiry when a new call or message arrives.</p>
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
                            data.projects.find((p) => p.id === lead.project_id)
                              ?.name ?? ""
                          }`
                        : ""}
                    </span>
                  </div>
                  <div className="ux-row-actions">
                    <button
                      className="ux-link-btn"
                      onClick={() => onOpenLead(lead)}
                    >
                      Open lead
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Admin-only team snapshot */}
      {admin && overview && data.owners.length > 0 && (
        <section className="ep-card ep-card-pad">
          <div className="ep-card-head">
            <h2>Team overview</h2>
            <button
              className="ux-link-btn"
              onClick={() => onNavigate("reports")}
            >
              Full reports <ArrowRight size={13} />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table aria-label="Team overview">
              <thead>
                <tr>
                  <th>Salesperson</th>
                  <th>Total leads</th>
                  <th>Converted</th>
                  <th>Conversion</th>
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
  );
}
