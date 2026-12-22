import {
  ChartNoAxesCombined,
  FileSpreadsheet,
  Radio,
  RefreshCw,
} from "lucide-react";
import ReportsBridge from "./ReportsBridge";
import "./reports.css";
import { dayRange } from "./metrics";
import { useState, useEffect } from "react";
import { api } from "./api";
type Report = {
  today: Record<string, number>;
  totals: Record<string, string | number>;
  projects: Record<string, number>;
  stages: Record<string, number>;
  owners: Record<string, Record<string, string | number>>;
};
import { pretty, type Row } from "./api";
import { stages } from "./Editor";
export default function Dashboard({
  data,
  admin,
  workspaceRevision = 0,
}: {
  data: Record<string, Row[]>;
  admin: boolean;
  workspaceRevision?: number;
}) {
  const [tab, setTab] = useState("live");
  const [revision, refresh] = useState(0);
  const [owner, setOwner] = useState("");
  const [project, setProject] = useState("");
  const [from, setFrom] = useState("");
  const [stage, setStage] = useState("");
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState("");
  const effectiveRevision = revision + workspaceRevision;
  useEffect(() => {
    if (tab !== "live") return;
    let stale = false;
    const params = dayRange(new Date());
    if (owner) params.set("owner", owner);
    if (project) params.set("project", project);
    if (stage) params.set("stage", stage);
    if (from) params.set("since", new Date(from + "T00:00:00").toISOString());
    setReport(undefined);
    setError("");
    api<Report>("overview?" + params)
      .then((r) => {
        if (!stale) setReport(r);
      })
      .catch((e) => {
        if (!stale) setError(e.message);
      });
    return () => {
      stale = true;
    };
  }, [owner, project, stage, from, tab, effectiveRevision]);
  const totals = report?.totals ?? {};
  return (
    <>
      <div className="pageHead">
        <div>
          <h1>Overview</h1>
          <p className="hint">
            {admin ? "Team workspace" : "My assigned leads"} · Demo data only
          </p>
        </div>
        <button className="quiet" onClick={() => refresh((n) => n + 1)}>
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      <div className="reportTabs">
        {(
          [
            ["live", "Live overview", Radio],
            ["analysis", "Analytics", ChartNoAxesCombined],
            ["reports", "Reports", FileSpreadsheet],
          ] as const
        ).map(([key, title, Icon]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            <Icon size={16} />
            {title}
          </button>
        ))}
      </div>
      <div className="reportFilters">
        <select
          aria-label="Project"
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">All projects</option>
          {data.projects.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {!!data.owners.length && (
          <select
            aria-label="Salesperson"
            onChange={(e) => setOwner(e.target.value)}
          >
            <option value="">All salespeople</option>
            {data.owners.map((p) => (
              <option value={p.id} key={p.id}>
                {p.username}
              </option>
            ))}
          </select>
        )}
        <select aria-label="Stage" onChange={(e) => setStage(e.target.value)}>
          <option value="">All stages</option>
          {stages.map((s) => (
            <option value={s} key={s}>
              {pretty(s)}
            </option>
          ))}
        </select>
        {tab === "live" && (
          <label>
            Created since{" "}
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
        )}
      </div>
      {tab !== "live" ? (
        <ReportsBridge
          admin={admin}
          owner={owner}
          project={project}
          stage={stage}
          monthly={tab === "reports"}
          revision={effectiveRevision}
        />
      ) : !report ? (
        error ? (
          <p role="alert">{error}</p>
        ) : (
          <p role="status">Loading metrics…</p>
        )
      ) : (
        <>
          <section className="todayLine" aria-label="Today">
            <div>
              <b>Today</b>
              <small>
                {new Date().toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                })}
              </small>
            </div>
            {Object.entries(report.today).map(([title, value]) => (
              <div key={title}>
                <small>{title}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </section>
          <section className="reportMetrics">
            {Object.entries(totals).map(([k, v]) => (
              <div
                className="bg-white border border-slate-200 rounded-xl p-5"
                key={k}
              >
                <p className="text-sm text-slate-600">{k}</p>
                <strong
                  className={
                    "text-3xl " + (k === "Overdue" ? "text-amber-800" : "")
                  }
                >
                  {v}
                </strong>
              </div>
            ))}
          </section>
          <p className="text-xs mt-3 text-slate-600">
            Due today and Overdue count open tasks in local time, including site
            visits and simulator steps. Overdue includes earlier today.
            Conversion is won leads divided by total leads. Available units
            follow the project filter only.
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="panel p-5">
              <h2>Lead stages</h2>
              {stages.map((s) => {
                const count = report.stages[s] ?? 0;
                return (
                  <div key={s} className="mt-4 text-sm">
                    <div className="flex justify-between">
                      {pretty(s)}
                      <strong>{count}</strong>
                    </div>
                    <div className="bg-slate-100 rounded-full mt-1">
                      <div
                        className="h-2 rounded-full bg-teal-700"
                        style={{
                          width:
                            (100 * count) /
                              (Number(totals["Total leads"]) || 1) +
                            "%",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </section>
            <section className="panel p-5">
              <h2>Project inquiries</h2>
              {data.projects
                .filter((p) => !project || project === p.id)
                .map((p) => (
                  <p
                    className="flex justify-between py-3 border-b border-slate-100"
                    key={p.id}
                  >
                    {p.name}
                    <strong>{report.projects[p.id] ?? 0}</strong>
                  </p>
                ))}
              <p className="py-3">Unassigned · {report.projects[""] ?? 0}</p>
              {!!data.owners.length && (
                <>
                  <h2>Sales performance</h2>
                  {data.owners
                    .filter((p) => !owner || owner === p.id)
                    .map((p) => {
                      const stats = report.owners[p.id] ?? {
                        "Total leads": 0,
                        Won: 0,
                        Conversion: "—",
                      };
                      return (
                        <p className="py-3" key={p.id}>
                          {p.username} · {stats.Won} won of{" "}
                          {stats["Total leads"]} · {stats.Conversion}
                        </p>
                      );
                    })}
                </>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
}
