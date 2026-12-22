import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  History,
  MessageSquare,
  Pencil,
  Phone,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, date, money, pretty, type Row } from "./api";
import Automation from "./Automation";
import Qualification from "./Qualification";
import { Avatar } from "./Sales";

type Match = {
  name: string;
  building: string;
  number: string;
  configuration: string;
  price_inr: number;
  status: string;
};

export default function LeadDetails({
  lead,
  projects,
  owners,
  admin,
  onBack,
  onEdit,
  onLogCall,
  refresh,
}: {
  lead: Row;
  projects: Row[];
  owners: Row[];
  admin: boolean;
  onBack: () => void;
  onEdit: (row: Row) => void;
  onLogCall: (row: Row) => void;
  refresh: () => void;
}) {
  const [timeline, setTimeline] = useState<Row[]>([]);
  const [calls, setCalls] = useState<Row[]>([]);
  const [matches, setMatches] = useState<Match[]>();
  const [matchError, setMatchError] = useState("");
  const [matchBusy, setMatchBusy] = useState(false);
  const [channel, setChannel] = useState("visit");
  const [schedBusy, setSchedBusy] = useState(false);
  const [schedMsg, setSchedMsg] = useState("");
  const [schedErr, setSchedErr] = useState("");
  const [rev, setRev] = useState(0);
  const [draftMsg, setDraftMsg] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);

  const projectName =
    projects.find((p) => p.id === lead.project_id)?.name ?? "Not selected";
  const ownerName =
    owners.find((o) => o.id === lead.owner_id)?.username ?? "Assigned to me";

  useEffect(() => {
    let stale = false;
    api<Row[]>("work/" + lead.id + "/timeline?offset=0")
      .then((r) => {
        if (!stale) setTimeline(r);
      })
      .catch(() => {});
    api<Row[]>("leads/" + lead.id + "/calls")
      .then((r) => {
        if (!stale) setCalls(r);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [lead.id, rev]);

  async function findMatches() {
    setMatchBusy(true);
    setMatchError("");
    try {
      const res = await api<{ output: { demo_matches: Match[] } }>(
        "agent/" + lead.id,
        { tool: "search_properties", text: lead.configuration || "" },
      );
      setMatches(res.output.demo_matches ?? []);
    } catch (e) {
      setMatchError((e as Error).message);
    } finally {
      setMatchBusy(false);
    }
  }

  async function draftReply() {
    setDraftBusy(true);
    setDraftMsg("");
    try {
      const res = await api<{ output: { draft: string } }>(
        "agent/" + lead.id,
        { tool: "generate_message" },
      );
      setDraftMsg(res.output.draft);
    } catch (e) {
      setDraftMsg((e as Error).message);
    } finally {
      setDraftBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="ep-card ep-card-pad">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              className="ep-btn-secondary"
              aria-label="Back to leads"
              onClick={onBack}
            >
              <ArrowLeft size={16} />
              Back
            </button>
            <Avatar name={lead.name} />
            <div>
              <h1 className="text-xl font-semibold m-0">{lead.name}</h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <span className={"badge " + lead.stage}>
                  {pretty(lead.stage)}
                </span>
                <span className="ep-chip">{pretty(lead.priority || "normal")} priority</span>
                <span className="text-xs text-slate-500">
                  Source: {lead.source || "—"} · Owner: {ownerName}
                </span>
              </div>
            </div>
          </div>

          <div className="ep-actions">
            <button className="ep-btn-secondary" onClick={() => onLogCall(lead)}>
              <Phone size={15} />
              Add call note
            </button>
            <button
              className="ep-btn-secondary"
              onClick={() => void draftReply()}
              disabled={draftBusy}
            >
              <MessageSquare size={15} />
              {draftBusy ? "Drafting…" : "Draft WhatsApp reply"}
            </button>
            <button onClick={() => onEdit(lead)}>
              <Pencil size={15} />
              Edit lead
            </button>
          </div>
        </div>

        {draftMsg && (
          <div className="mt-4 p-3 rounded-lg bg-teal-50 border border-teal-200 text-sm">
            <div className="flex items-center gap-2 font-medium text-teal-900 mb-1">
              <Sparkles size={14} /> AI-generated draft (review before sending — never sent automatically)
            </div>
            <p className="m-0 text-slate-800">{draftMsg}</p>
          </div>
        )}
      </div>

      {/* Main 2-column content */}
      <div className="ep-grid-detail">
        <div className="flex flex-col gap-4">
          {/* Customer Info & Requirements */}
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>Customer & property requirements</h2>
            </div>
            <dl className="ep-dl">
              <div>
                <dt>Phone</dt>
                <dd>{lead.phone || "—"}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{lead.email || "—"}</dd>
              </div>
              <div>
                <dt>Interested project</dt>
                <dd>{projectName}</dd>
              </div>
              <div>
                <dt>Budget range</dt>
                <dd>
                  {lead.min_budget_inr || lead.budget_inr
                    ? `${money(lead.min_budget_inr)} – ${money(lead.budget_inr)}`
                    : "Not specified"}
                </dd>
              </div>
              <div>
                <dt>Property type</dt>
                <dd>{lead.property_type ? pretty(lead.property_type) : "—"}</dd>
              </div>
              <div>
                <dt>Configuration</dt>
                <dd>{lead.configuration || "—"}</dd>
              </div>
              <div>
                <dt>Preferred location</dt>
                <dd>{lead.preferred_location || "—"}</dd>
              </div>
              <div>
                <dt>Timeline</dt>
                <dd>{lead.timeline || "—"}</dd>
              </div>
              <div className="col-span-full">
                <dt>Requirements</dt>
                <dd>{lead.requirements || "No requirements recorded yet."}</dd>
              </div>
              {lead.notes && (
                <div className="col-span-full">
                  <dt>Notes</dt>
                  <dd>{lead.notes}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* Suggested matching properties */}
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>
                <Building2 size={16} className="inline mr-1" />
                Suggested matching properties
              </h2>
              <button
                className="ep-btn-secondary"
                disabled={matchBusy}
                onClick={() => void findMatches()}
              >
                {matchBusy ? "Searching…" : "Find matching properties"}
              </button>
            </div>
            {matchError && <p role="alert">{matchError}</p>}
            {!matches && !matchError && (
              <p className="text-sm text-slate-500 m-0">
                Click “Find matching properties” to check available demo units
                that match this customer’s budget and preferences.
              </p>
            )}
            {matches?.length === 0 && (
              <p className="text-sm text-slate-500 m-0">
                No matching available units found. Try widening the budget or
                configuration.
              </p>
            )}
            {matches && matches.length > 0 && (
              <div className="flex flex-col gap-2">
                {matches.map((m, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50 text-sm"
                  >
                    <div>
                      <strong>
                        {m.name} · {m.building}-{m.number}
                      </strong>
                      <div className="text-slate-600">
                        {m.configuration} · {pretty(m.status)}
                      </div>
                    </div>
                    <strong>{money(String(m.price_inr))}</strong>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI Lead Summary */}
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>
                AI lead summary{" "}
                <span className="ep-chip ai ml-1">AI-assisted</span>
              </h2>
            </div>
            <Qualification id={lead.id} admin={admin} refresh={refresh} />
          </section>

          {/* WhatsApp conversation & follow-up automation */}
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>WhatsApp & follow-up automation</h2>
              <span className="ep-chip demo">Simulator mode</span>
            </div>
            <Automation id={lead.id} admin={admin} />
          </section>
        </div>

        {/* Right column: Schedule, Calls, Activity */}
        <div className="flex flex-col gap-4">
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>
                <CalendarPlus size={16} className="inline mr-1" />
                Schedule follow-up
              </h2>
            </div>
            <form
              className="flex flex-col gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const fields = new FormData(form);
                setSchedBusy(true);
                setSchedErr("");
                setSchedMsg("");
                try {
                  await api("work/" + lead.id + "/schedule", {
                    channel,
                    body: fields.get("body"),
                    due: new Date(String(fields.get("due"))).toISOString(),
                    project_id: fields.get("project") || null,
                  });
                  form.reset();
                  setSchedMsg("Scheduled. You can manage this in Follow-ups.");
                  setRev((v) => v + 1);
                  refresh();
                } catch (err) {
                  setSchedErr((err as Error).message);
                } finally {
                  setSchedBusy(false);
                }
              }}
            >
              <label>
                Activity type
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                >
                  <option value="visit">Site visit</option>
                  <option value="call">Phone call</option>
                </select>
              </label>
              {channel === "visit" && (
                <label>
                  Project
                  <select
                    name="project"
                    required
                    defaultValue={lead.project_id ?? ""}
                  >
                    <option value="">Choose project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Date and time
                <input name="due" type="datetime-local" required />
              </label>
              <label>
                Note
                <input
                  name="body"
                  required
                  maxLength={500}
                  placeholder="Call topic or meeting point"
                />
              </label>
              {schedErr && <p role="alert">{schedErr}</p>}
              {schedMsg && <p role="status">{schedMsg}</p>}
              <button disabled={schedBusy}>
                {schedBusy ? "Scheduling…" : "Schedule follow-up"}
              </button>
            </form>
          </section>

          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>Phone call notes</h2>
              <button
                className="quiet text-sm"
                onClick={() => onLogCall(lead)}
              >
                + Add note
              </button>
            </div>
            {calls.length === 0 ? (
              <p className="text-sm text-slate-500 m-0">
                No calls logged yet.
              </p>
            ) : (
              <div className="flex flex-col gap-2 text-sm">
                {calls.slice(0, 5).map((c) => (
                  <div
                    key={c.id}
                    className="pb-2 border-b border-slate-100 last:border-0"
                  >
                    <div className="flex justify-between gap-2">
                      <strong>{pretty(c.outcome)}</strong>
                      <small className="text-slate-500">
                        {date(c.created_at)}
                      </small>
                    </div>
                    {c.notes && <p className="text-slate-600 m-0">{c.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>
                <History size={16} className="inline mr-1" />
                Activity timeline
              </h2>
            </div>
            {timeline.length === 0 ? (
              <p className="text-sm text-slate-500 m-0">No activity yet.</p>
            ) : (
              <ol className="timeline">
                {timeline.slice(0, 12).map((item) => (
                  <li key={item.id}>
                    <small>{date(item.at)}</small>
                    <p>
                      <b>{pretty(item.title)}</b>
                    </p>
                    {item.detail && <p>{item.detail}</p>}
                    {item.due && <p>Scheduled for {date(item.due)}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
