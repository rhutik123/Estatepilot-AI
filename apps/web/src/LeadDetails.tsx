import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  MessageSquare,
  Pencil,
  Phone,
  Sparkles,
} from "lucide-react";
import { useEffect, useState } from "react";
import { api, date, money, pretty, type Row } from "./api";
import Automation from "./Automation";
import { stages } from "./Editor";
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
  const [current, setCurrent] = useState<Row>(lead);
  const [timeline, setTimeline] = useState<Row[]>([]);
  const [calls, setCalls] = useState<Row[]>([]);
  const [matches, setMatches] = useState<Match[]>();
  const [matchError, setMatchError] = useState("");
  const [matchBusy, setMatchBusy] = useState(false);
  const [channel, setChannel] = useState("call");
  const [schedBusy, setSchedBusy] = useState(false);
  const [schedMsg, setSchedMsg] = useState("");
  const [schedErr, setSchedErr] = useState("");
  const [stageMsg, setStageMsg] = useState("");
  const [stageErr, setStageErr] = useState("");
  const [stageBusy, setStageBusy] = useState(false);
  const [rev, setRev] = useState(0);
  const [draftMsg, setDraftMsg] = useState("");
  const [draftBusy, setDraftBusy] = useState(false);

  useEffect(() => {
    setCurrent(lead);
  }, [lead]);

  const projectName =
    projects.find((p) => p.id === current.project_id)?.name ?? "Not selected";
  const ownerName =
    owners.find((o) => o.id === current.owner_id)?.username ?? "Assigned to me";

  useEffect(() => {
    let stale = false;
    api<Row[]>("work/" + current.id + "/timeline?offset=0")
      .then((r) => {
        if (!stale) setTimeline(r);
      })
      .catch(() => {});
    api<Row[]>("leads/" + current.id + "/calls")
      .then((r) => {
        if (!stale) setCalls(r);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [current.id, rev]);

  async function findMatches() {
    setMatchBusy(true);
    setMatchError("");
    try {
      const res = await api<{ output: { demo_matches: Match[] } }>(
        "agent/" + current.id,
        { tool: "search_properties", text: current.configuration || "" },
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
        "agent/" + current.id,
        { tool: "generate_message" },
      );
      setDraftMsg(res.output.draft);
    } catch (e) {
      setDraftMsg((e as Error).message);
    } finally {
      setDraftBusy(false);
    }
  }

  async function updateStage(nextStage: string) {
    if (nextStage === current.stage) return;
    setStageBusy(true);
    setStageErr("");
    setStageMsg("");
    try {
      await api(
        "leads/" + current.id,
        {
          name: current.name,
          source: current.source || "Direct",
          stage: nextStage,
          priority: current.priority || "normal",
          owner_id: current.owner_id,
          project_id: current.project_id || null,
          budget_inr: current.budget_inr || null,
          min_budget_inr: current.min_budget_inr || null,
          requirements: current.requirements || "",
          phone: current.phone || "",
          email: current.email || "",
          preferred_channel: current.preferred_channel || "call",
          preferred_location: current.preferred_location || "",
          property_type: current.property_type || "",
          configuration: current.configuration || "",
          purpose: current.purpose || "",
          timeline: current.timeline || "",
          notes: current.notes || "",
          next_followup: current.next_followup || null,
          version: current.version,
        },
        "PUT",
      );
      setCurrent({ ...current, stage: nextStage });
      setStageMsg(`Stage updated to ${pretty(nextStage)}.`);
      setRev((v) => v + 1);
      refresh();
    } catch (err) {
      setStageErr((err as Error).message);
    } finally {
      setStageBusy(false);
    }
  }

  // Plain-language summary & next action sentence for the salesperson
  const wantParts = [
    current.configuration || "",
    current.property_type ? pretty(current.property_type).toLowerCase() : "",
  ].filter(Boolean);
  const nextSentence = [
    wantParts.length
      ? `Looking for ${wantParts.join(" ")}.`
      : current.requirements
        ? current.requirements.replace(/\.?$/, ".")
        : "No property preference recorded yet.",
    current.budget_inr ? `Budget up to ${money(current.budget_inr)}.` : "",
    current.next_due
      ? new Date(current.next_due).getTime() < Date.now()
        ? `Follow-up is overdue (${date(current.next_due)}).`
        : `Next follow-up scheduled for ${date(current.next_due)}.`
      : "No follow-up scheduled yet.",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-5">
      {/* Customer header */}
      <div className="ep-card ep-card-pad flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <button
              className="ep-btn-secondary"
              aria-label="Back to leads"
              onClick={onBack}
            >
              <ArrowLeft size={15} />
              Back to leads
            </button>
            <Avatar name={current.name} />
            <div>
              <h1 className="text-xl font-semibold m-0">{current.name}</h1>
              <p className="text-sm text-slate-600 m-0 mt-0.5">
                {current.phone || "No phone number"}
                {current.email ? ` · ${current.email}` : ""} · Owner:{" "}
                {ownerName}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              Stage
              <select
                aria-label="Lead stage"
                value={current.stage || "new"}
                disabled={stageBusy}
                onChange={(e) => void updateStage(e.target.value)}
              >
                {stages.map((s) => (
                  <option key={s} value={s}>
                    {pretty(s)}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="ep-btn-secondary"
              onClick={() => onEdit(current)}
            >
              <Pencil size={14} /> Edit details
            </button>
          </div>
        </div>

        {stageMsg && <p role="status" className="m-0 text-sm">{stageMsg}</p>}
        {stageErr && <p role="alert" className="m-0 text-sm">{stageErr}</p>}

        {/* Obvious next-step bar */}
        <div className="ux-next-step">
          <p>
            <strong>Next step:</strong> {nextSentence}
          </p>
          <div className="ep-actions">
            <button onClick={() => onLogCall(current)}>
              <Phone size={15} /> Call / add note
            </button>
            <button
              className="ep-btn-secondary"
              disabled={draftBusy}
              onClick={() => void draftReply()}
            >
              <MessageSquare size={15} />
              {draftBusy ? "Drafting…" : "Draft WhatsApp message"}
            </button>
          </div>
        </div>

        {draftMsg && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm">
            <div className="flex items-center gap-2 font-medium text-slate-800 mb-1">
              <Sparkles size={14} className="text-teal-700" />
              Suggested reply (review before sending — never sent automatically)
            </div>
            <p className="m-0 text-slate-700">{draftMsg}</p>
          </div>
        )}
      </div>

      {/* Customer workspace 2-column layout */}
      <div className="ep-grid-detail">
        <div className="flex flex-col gap-4">
          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>What the customer is looking for</h2>
            </div>
            <dl className="ep-dl">
              <div>
                <dt>Interested project</dt>
                <dd>{projectName}</dd>
              </div>
              <div>
                <dt>Budget</dt>
                <dd>
                  {current.min_budget_inr && current.budget_inr
                    ? `${money(current.min_budget_inr)} – ${money(current.budget_inr)}`
                    : current.budget_inr
                      ? `Up to ${money(current.budget_inr)}`
                      : current.min_budget_inr
                        ? `From ${money(current.min_budget_inr)}`
                        : "Not specified"}
                </dd>
              </div>
              <div>
                <dt>Property type</dt>
                <dd>
                  {current.property_type ? pretty(current.property_type) : "—"}
                </dd>
              </div>
              <div>
                <dt>Configuration</dt>
                <dd>{current.configuration || "—"}</dd>
              </div>
              <div>
                <dt>Preferred location</dt>
                <dd>{current.preferred_location || "—"}</dd>
              </div>
              <div>
                <dt>Timeline</dt>
                <dd>{current.timeline || "—"}</dd>
              </div>
              <div className="col-span-full">
                <dt>Requirements & notes</dt>
                <dd>
                  {[current.requirements, current.notes]
                    .filter(Boolean)
                    .join(" — ") || "No notes recorded yet."}
                </dd>
              </div>
            </dl>
          </section>

          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>
                <Building2 size={16} className="inline mr-1" />
                Matching properties
              </h2>
              <button
                className="ep-btn-secondary"
                disabled={matchBusy}
                onClick={() => void findMatches()}
              >
                {matchBusy ? "Checking…" : "Find matching properties"}
              </button>
            </div>
            {matchError && <p role="alert">{matchError}</p>}
            {!matches && !matchError && (
              <p className="text-sm text-slate-600 m-0">
                Check available demo units that match this customer’s budget and
                configuration.
              </p>
            )}
            {matches?.length === 0 && (
              <p className="text-sm text-slate-600 m-0">
                No available units match right now. Try adjusting the customer’s
                budget or configuration.
              </p>
            )}
            {matches && matches.length > 0 && (
              <div className="flex flex-col gap-2">
                {matches.map((m, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 text-sm"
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

          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>WhatsApp conversation & follow-up automation</h2>
              <span className="ep-chip demo">Simulator mode</span>
            </div>
            <Automation id={current.id} admin={admin} />
          </section>

          <section className="ep-card ep-card-pad">
            <div className="ep-card-head">
              <h2>AI lead summary</h2>
            </div>
            <Qualification id={current.id} admin={admin} refresh={refresh} />
          </section>
        </div>

        {/* Right column: Schedule, Calls, History */}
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
                  await api("work/" + current.id + "/schedule", {
                    channel,
                    body: fields.get("body"),
                    due: new Date(String(fields.get("due"))).toISOString(),
                    project_id: fields.get("project") || null,
                  });
                  form.reset();
                  setSchedMsg("Scheduled. Manage this in Follow-ups.");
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
                  <option value="call">Phone call</option>
                  <option value="visit">Site visit</option>
                </select>
              </label>
              {channel === "visit" && (
                <label>
                  Project
                  <select
                    name="project"
                    required
                    defaultValue={current.project_id ?? ""}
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
                className="ux-link-btn"
                onClick={() => onLogCall(current)}
              >
                + Log call
              </button>
            </div>
            {calls.length === 0 ? (
              <p className="text-sm text-slate-600 m-0">No calls logged yet.</p>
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
              <h2>Recent activity</h2>
            </div>
            {timeline.length === 0 ? (
              <p className="text-sm text-slate-600 m-0">No activity yet.</p>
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
