import { useEffect, useState } from "react";
import {
  Download,
  Phone,
  Building2,
  MessagesSquare,
  ListChecks,
  Clock3,
} from "lucide-react";
import { api, pretty } from "./api";
import { localDate, reportRange } from "./metrics";

type Values = Record<string, number | null>;
type Point = {
  date?: string;
  month?: string;
  [key: string]: string | number | null | undefined;
};
type Segment = {
  label: string;
  leads: number;
  won: number;
  conversion: number | null;
};
type SalesReport = {
  daily: Point[];
  monthly: Point[];
  totals: Values;
  outcomes: Values;
  stages: Values;
  funnel: Values;
  sources: Segment[];
  projects: Segment[];
  owners: Segment[];
  inventory: { since: string; counts: Values | null };
  generated: string;
};
type Props = {
  owner: string;
  project: string;
  stage: string;
  admin: boolean;
  monthly: boolean;
  revision: number;
};
const percent = (v: number | null) => (v == null ? "—" : v.toFixed(1) + "%");
const number = (v: number | null) =>
  v == null ? "—" : v.toLocaleString("en-IN");
function label(value: string) {
  return new Date(
    value + (value.length === 7 ? "-01" : "") + "T12:00:00",
  ).toLocaleDateString(
    "en-GB",
    value.length === 7
      ? { month: "short", year: "numeric" }
      : { day: "numeric", month: "short", year: "numeric" },
  );
}
const series: Record<string, string> = {
  leads: "Leads added",
  calls: "Calls logged",
  visits: "Visits scheduled",
  attended: "Visits completed",
  followups: "Follow-ups due",
  completed: "Follow-ups completed",
  sent: "Simulator sent",
  received: "Simulator received",
  available: "Available units",
};

type TrendChoice = { metric: string; setMetric: (value: string) => void };
function Trend({
  rows,
  monthly,
  metric,
  setMetric,
}: { rows: Point[]; monthly: boolean } & TrendChoice) {
  const [hover, setHover] = useState<number>();
  const values = rows.map((r) => r[metric] as number | null);
  const at = Math.min(hover ?? rows.length - 1, rows.length - 1);
  const stamp = (i: number) => label(monthly ? rows[i].month! : rows[i].date!);
  const top = Math.max(1, ...values.map((v) => v ?? 0));
  const width = 600 / rows.length;
  return (
    <section className="panel reportBox">
      <div className="pageHead">
        <h2>{monthly ? "Monthly" : "Daily"} trend</h2>
        <select
          aria-label="Trend metric"
          value={metric}
          onChange={(e) => setMetric(e.target.value)}
        >
          {Object.entries(series).map(([k, title]) => (
            <option key={k} value={k}>
              {title}
            </option>
          ))}
        </select>
      </div>
      <p className="chartValue" aria-live="polite">
        {stamp(at)}{" "}
        <b>{values[at] == null ? "No history" : number(values[at])}</b>
      </p>
      <div className="chartPlot">
        <svg
          viewBox="0 0 600 145"
          preserveAspectRatio="none"
          aria-label={series[metric] + " by " + (monthly ? "month" : "day")}
          role="img"
        >
          {[4, 71, 138].map((y) => (
            <line
              key={y}
              x1={0}
              x2={600}
              y1={y}
              y2={y}
              stroke="#dbe5e8"
              strokeDasharray="4 3"
            />
          ))}
          {values.map((v, i) => {
            const h = (134 * (v ?? 0)) / top;
            return (
              <g key={i}>
                <rect
                  x={i * width}
                  width={width}
                  height={138}
                  fill={
                    v === null
                      ? "#edf1f4"
                      : i === at
                        ? "#dbf3ec"
                        : "transparent"
                  }
                />
                {v !== null && (
                  <rect
                    x={(i + 0.12) * width}
                    width={width * 0.76}
                    y={138 - Math.max(1, h)}
                    height={Math.max(1, h)}
                    rx={Math.min(4, width / 5)}
                    fill={i === at ? "#084f47" : "#199782"}
                  />
                )}
              </g>
            );
          })}
        </svg>
        <input
          type="range"
          min={0}
          max={Math.max(0, rows.length - 1)}
          value={at}
          aria-label="Inspect trend"
          aria-valuetext={stamp(at) + " " + number(values[at])}
          onChange={(e) => setHover(Number(e.target.value))}
          onPointerMove={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            setHover(
              Math.max(
                0,
                Math.min(
                  rows.length - 1,
                  Math.floor(
                    ((e.clientX - box.left) * rows.length) / box.width,
                  ),
                ),
              ),
            );
          }}
        />
      </div>
      <div className="axis">
        <span>{stamp(0)}</span>
        <span>
          Peak{" "}
          {values.every((v) => v === null)
            ? "—"
            : Math.max(...values.map((v) => v ?? 0))}
        </span>
        {rows.length > 1 && <span>{stamp(rows.length - 1)}</span>}
      </div>
    </section>
  );
}

function Bars({
  title,
  data,
  caption,
}: {
  title: string;
  data: Values;
  caption?: string;
}) {
  const max = Math.max(1, ...Object.values(data).map((v) => v ?? 0));
  return (
    <section className="panel reportBox">
      <h2>{title}</h2>
      {caption && <p>{caption}</p>}
      {Object.entries(data).map(([key, n]) => (
        <div key={key} className="reportBar">
          <span>{pretty(key)}</span>
          <div>
            <i style={{ width: ((n ?? 0) * 100) / max + "%" }} />
          </div>
          <b>{number(n)}</b>
        </div>
      ))}
      {!Object.keys(data).length && <p>No records in this period.</p>}
    </section>
  );
}

function Breakdown({ rows, title }: { rows: Segment[]; title: string }) {
  return (
    <section className="panel reportBox">
      <h2>{title}</h2>
      {rows.length ? (
        <div className="reportScroll">
          <table aria-label={title}>
            <thead>
              <tr>
                <th>Group</th>
                <th>Leads</th>
                <th>Won</th>
                <th>Win rate</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.label}</td>
                  <td>{r.leads}</td>
                  <td>{r.won}</td>
                  <td>{percent(r.conversion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No leads created in this period.</p>
      )}
    </section>
  );
}

function Summary({ report }: { report: SalesReport }) {
  const t = report.totals;
  const cards = [
    ["Leads added", number(t.leads), number(t.won) + " now won", Building2],
    ["Lead conversion", percent(t.conversion), "Current won share", ListChecks],
    [
      "First outreach",
      t.response_minutes == null ? "—" : number(t.response_minutes) + " min",
      t.contacted
        ? "Mean for " + t.contacted + " leads"
        : "No outreach recorded",
      Clock3,
    ],
    ["Calls logged", number(t.calls), "All recorded outcomes", Phone],
    [
      "Visit conversion",
      percent(t.visit_conversion),
      t.visitors
        ? t.visit_wins + " of " + t.visitors + " visitors now won"
        : "No visits completed",
      Building2,
    ],
    [
      "Follow-ups",
      percent(t.completion),
      t.followups
        ? t.completed + " of " + t.followups + " due completed"
        : "No follow-ups due",
      ListChecks,
    ],
    [
      "Simulator replies",
      percent(t.reply_rate),
      t.recipients
        ? t.replies + " of " + t.recipients + " recipients replied"
        : "No simulated sends",
      MessagesSquare,
    ],
    [
      "Available units",
      number(report.inventory.counts?.available ?? null),
      "At period end • project only",
      Building2,
    ],
  ] as const;
  return (
    <section className="reportMetrics">
      {cards.map(([title, value, detail, Icon]) => (
        <div key={title} className="panel stat">
          <div>
            <Icon size={16} />
            {title}
          </div>
          <strong>{value}</strong>
          <small>{detail}</small>
        </div>
      ))}
    </section>
  );
}

function Ledger({
  report,
  grain,
  setGrain,
  ...trend
}: {
  report: SalesReport;
  grain: string;
  setGrain: (value: string) => void;
} & TrendChoice) {
  const monthly = grain === "monthly";
  const rows = monthly ? report.monthly : report.daily;
  const cols: Record<string, string> = {
    leads: "Leads",
    won: "Now won",
    ...(monthly ? { conversion: "Win rate" } : {}),
    calls: "Calls",
    visits: "Visits",
    attended: "Attended",
    missed: "No-shows",
    followups: "Due",
    completed: "Completed",
    ...(monthly ? { completion: "Completion" } : {}),
    failed: "Failed",
    cancelled: "Cancelled",
    sent: "Sim. sent",
    received: "Sim. received",
    available: "Available units",
  };
  return (
    <>
      <section className="panel reportBox">
        <div className="pageHead">
          <h2>Performance report</h2>
          <select
            aria-label="Group report by"
            value={grain}
            onChange={(e) => setGrain(e.target.value)}
          >
            <option value="monthly">Monthly</option>
            <option value="daily">Daily</option>
          </select>
        </div>
        <p>
          Each row covers the selected dates only. Scroll across for follow-ups,
          simulator activity and stock.
        </p>
        <div className="reportScroll ledger" tabIndex={0}>
          <table aria-label="Performance report">
            <thead>
              <tr>
                <th>{monthly ? "Month" : "Day"}</th>
                {Object.values(cols).map((name) => (
                  <th key={name}>{name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date || row.month}>
                  <td>{label(row.date || row.month!)}</td>
                  {Object.keys(cols).map((key) => (
                    <td key={key}>
                      {key === "conversion" || key === "completion"
                        ? percent(row[key] as number | null)
                        : number(row[key] as number | null)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <Trend {...trend} key={grain} rows={rows} monthly={monthly} />
    </>
  );
}

export default function Reports({
  owner,
  project,
  stage,
  admin,
  monthly,
  revision,
}: Props) {
  const [grain, setGrain] = useState("monthly");
  const [metric, setMetric] = useState("leads");
  const [preset, setPreset] = useState(monthly ? "year" : "30");
  const [range, setRange] = useState(() => reportRange(preset, new Date()));
  const [failure, setFailure] = useState("");
  const [fileError, setFileError] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [response, setResponse] = useState<{
    key: string;
    report: SalesReport;
  }>();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const request = JSON.stringify({
    ...range,
    zone,
    owner: owner || null,
    stage: stage || null,
    project: project || null,
  });
  const key = request + revision;
  const report = response?.key === key ? response.report : undefined;
  const today = localDate(new Date());
  useEffect(() => {
    let stale = false;
    setFailure("");
    setFileError("");
    setResponse(undefined);
    if (
      !range.start ||
      !range.through ||
      range.start > range.through ||
      range.through > today ||
      Date.parse(range.through) - Date.parse(range.start) > 365 * 86400000
    ) {
      setFailure(
        "Choose a valid range of up to 366 days ending no later than today.",
      );
      return;
    }
    const timer = setTimeout(
      () =>
        api<SalesReport>("reports/sales", JSON.parse(request))
          .then((report) => {
            if (!stale) setResponse({ key, report });
          })
          .catch((err) => {
            if (!stale) setFailure(err.message);
          }),
      150,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [request, key, today, range.start, range.through]);
  async function download(format: string) {
    setDownloading(true);
    setFileError("");
    try {
      const r = await fetch("/api/v1/reports/sales/export?format=" + format, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-EstatePilot": "1" },
        body: request,
      });
      if (!r.ok) {
        if (r.status === 401) window.dispatchEvent(new Event("expired"));
        throw Error("Unable to export report. Refresh and try again.");
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download =
        "estatepilot-demo-" + range.start + "-" + range.through + "." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      setFileError((e as Error).message);
    } finally {
      setDownloading(false);
    }
  }
  return (
    <div className="reports">
      <div className="range">
        <label>
          Period
          <select
            value={preset}
            onChange={(e) => {
              const p = e.target.value;
              setPreset(p);
              if (p !== "custom") setRange(reportRange(p, new Date()));
            }}
          >
            <option value="week">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="month">This month</option>
            <option value="last">Last month</option>
            <option value="year">Last 12 months</option>
            <option value="custom">Custom dates</option>
          </select>
        </label>
        {(["start", "through"] as const).map((field) => (
          <label key={field}>
            {field === "start" ? "From" : "Through"}
            <input
              type="date"
              value={range[field]}
              max={today}
              onChange={(e) => {
                setPreset("custom");
                setRange({ ...range, [field]: e.target.value });
              }}
            />
          </label>
        ))}
        {admin && (
          <div className="exports">
            {["csv", "xlsx"].map((f) => (
              <button
                key={f}
                disabled={!report || downloading}
                onClick={() => download(f)}
              >
                <Download size={15} />
                Export {f.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </div>
      {fileError && <p role="alert">{fileError}</p>}
      {failure ? (
        <p role="alert">{failure}</p>
      ) : !report ? (
        <p role="status">Preparing report…</p>
      ) : (
        <>
          <div className="scopeNote">
            <span>
              {label(range.start)} – {label(range.through)} · {zone}
            </span>
            <span>
              Updated {new Date(report.generated).toLocaleTimeString()}
            </span>
          </div>
          {monthly ? (
            <Ledger
              report={report}
              grain={grain}
              setGrain={setGrain}
              metric={metric}
              setMetric={setMetric}
            />
          ) : (
            <div className="chartPair">
              <Trend
                metric={metric}
                setMetric={setMetric}
                rows={report.daily}
                monthly={false}
              />
              <Bars
                title="Sales funnel"
                data={report.funnel}
                caption="Leads created in range. Each step requires the previous one."
              />
            </div>
          )}
          <Summary report={report} />
          <details className="definitions">
            <summary>How these numbers are calculated</summary>
            <p>
              Leads are grouped by creation date, current owner and current
              stage. Won counts use their current status. Archived leads are
              excluded. The funnel requires outreach, then a completed visit
              scheduled after that outreach, then current won status. A direct
              sale can count as won without passing every funnel step.
            </p>
            <p>
              First outreach measures time to the first logged call attempt or
              simulated send by period end. Activity includes older leads. Calls
              and messages use their log dates. Visits and follow-ups use
              scheduled dates and current outcomes. Visit conversion counts
              distinct visitors now won. Completion includes done and simulated
              steps, excluding cancelled tasks and visits.
            </p>
            <p>
              WhatsApp is simulated. Reply rate counts unique recipients who
              replied after a send in the same period. Inventory follows the
              project filter only. A dash indicates missing history or a rate
              with no eligible records.
            </p>
          </details>
          <div className="chartPair">
            <Breakdown title="Lead sources" rows={report.sources} />
            <Breakdown title="Project performance" rows={report.projects} />
            {admin && (
              <Breakdown title="Salesperson performance" rows={report.owners} />
            )}
            <Bars title="Current lead stages" data={report.stages} />
            <Bars title="Call outcomes" data={report.outcomes} />
            <Bars
              title="Site visits"
              data={{
                Scheduled: report.totals.visits,
                Completed: report.totals.attended,
                "No-shows": report.totals.missed,
              }}
              caption="Visits scheduled in range, excluding cancellations."
            />
            <Bars
              title="Follow-up activity"
              data={{
                Due: report.totals.followups,
                Completed: report.totals.completed,
                Failed: report.totals.failed,
              }}
            />
            <Bars
              title="WhatsApp simulator"
              data={{
                Sent: report.totals.sent,
                Received: report.totals.received,
                Recipients: report.totals.recipients,
                "Recipients who replied": report.totals.replies,
              }}
            />
            <Bars
              title="Inventory at period end"
              data={report.inventory.counts ?? {}}
              caption={
                "Tracking began " +
                label(report.inventory.since) +
                ". Earlier stock levels are unavailable."
              }
            />
          </div>
        </>
      )}
    </div>
  );
}
