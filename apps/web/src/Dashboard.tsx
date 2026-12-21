import { useState } from "react";
import { metrics } from "./metrics";
import { pretty, type Row } from "./api";
import { stages } from "./Editor";
export default function Dashboard({ data }: { data: Record<string, Row[]> }) {
  const [owner, setOwner] = useState("");
  const [project, setProject] = useState("");
  const [from, setFrom] = useState("");
  const [stage, setStage] = useState("");
  const rows = data.leads.filter(
    (r) =>
      (!owner || r.owner_id === owner) &&
      (!project || r.project_id === project) &&
      (!from || new Date(r.created_at) >= new Date(from + "T00:00:00")) &&
      (!stage || r.stage === stage),
  );
  const totals = metrics(rows);
  return (
    <>
      <p className="eyebrow">SALES WORKSPACE</p>
      <h1>Overview</h1>
      <div className="flex flex-wrap gap-3 my-5">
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
        <label>
          Created since{" "}
          <input type="date" onChange={(e) => setFrom(e.target.value)} />
        </label>
      </div>
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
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
        Follow-ups use each active lead’s next date in local time. Overdue
        includes earlier today. Conversion is won leads divided by total leads.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-5">
          <h2>Lead stages</h2>
          {stages.map((s) => {
            const count = rows.filter((r) => r.stage === s).length;
            return (
              <div key={s} className="mt-4 text-sm">
                <div className="flex justify-between">
                  {pretty(s)}
                  <strong>{count}</strong>
                </div>
                <div className="bg-slate-100 rounded-full mt-1">
                  <div
                    className="h-2 rounded-full bg-teal-700"
                    style={{ width: (100 * count) / (rows.length || 1) + "%" }}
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
                <strong>
                  {rows.filter((r) => r.project_id === p.id).length}
                </strong>
              </p>
            ))}
          <p className="py-3">
            Unassigned · {rows.filter((r) => !r.project_id).length}
          </p>
          {!!data.owners.length && (
            <>
              <h2>Sales performance</h2>
              {data.owners
                .filter((p) => !owner || owner === p.id)
                .map((p) => {
                  const stats = metrics(
                    rows.filter((r) => r.owner_id === p.id),
                  );
                  return (
                    <p className="py-3" key={p.id}>
                      {p.username} · {stats.Won} won of {stats["Total leads"]} ·{" "}
                      {stats.Conversion}
                    </p>
                  );
                })}
            </>
          )}
        </section>
      </div>
    </>
  );
}
