import Automation from "./Automation";
import Agent from "./Agent";
import Qualification from "./Qualification";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { api, date, pretty, type Row } from "./api";

export const stages = [
  "new",
  "contacted",
  "qualified",
  "site_visit_scheduled",
  "negotiation",
  "won",
  "lost",
  "nurture",
];
export const statuses = ["available", "on_hold", "booked", "sold", "unlisted"];
export const outcomes = [
  "connected",
  "no_answer",
  "call_back_requested",
  "interested",
  "not_interested",
  "wrong_number",
  "site_visit_requested",
  "other",
];
type Options = string[] | Record<string, string>;
export default function Editor({
  page,
  row,
  projects,
  owners,
  close,
  saved,
}: {
  page: string;
  row: Row;
  projects: Row[];
  owners: Row[];
  close: () => void;
  saved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Row[]>();
  const call = page === "calls";
  const path = call
    ? "leads/" + row.id + "/calls"
    : page + (row.id ? "/" + row.id : "");
  useEffect(() => {
    ref.current?.showModal();
    if (call)
      api<Row[]>(path)
        .then(setHistory)
        .catch((e) => setError(e.message));
  }, [path, call]);
  function field(
    name: string,
    label = pretty(name),
    options?: Options,
    required = true,
  ) {
    const time = name === "next_followup";
    const numeric = [
      "min_budget_inr",
      "budget_inr",
      "area_sqft",
      "price_inr",
    ].includes(name);
    let value = row[name] ?? "";
    if (time && value) {
      const d = new Date(value);
      value = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
    }
    return (
      <label>
        {label}
        {options ? (
          <select name={name} required={required} defaultValue={value}>
            {!required && <option value="">Unspecified</option>}
            {(Array.isArray(options)
              ? options.map((x) => [x, pretty(x)])
              : Object.entries(options)
            ).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        ) : (
          <input
            name={name}
            type={time ? "datetime-local" : numeric ? "number" : "text"}
            min={numeric ? 1 : undefined}
            required={required}
            defaultValue={value}
          />
        )}
      </label>
    );
  }
  const project = field(
    "project_id",
    "Project",
    Object.fromEntries(projects.map((p) => [p.id, p.name])),
    page === "units",
  );
  const next = field(
    "next_followup",
    "Manual reminder (local time)",
    undefined,
    false,
  );
  return (
    <dialog
      className="editor"
      ref={ref}
      onCancel={close}
      aria-label={pretty(page)}
    >
      <div className="flex justify-between items-center">
        <h2>
          {call
            ? "Log call · " + row.name
            : row.id
              ? "Edit " + (row.name || row.number)
              : "Add " + page.slice(0, -1)}
        </h2>
        <button className="quiet" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {page === "leads" && (
        <>
          <Qualification
            id={row.id}
            admin={owners.length > 0}
            refresh={saved}
          />
          {row.id && <Automation id={row.id} admin={owners.length > 0} />}
          {row.id && <Agent id={row.id} refresh={saved} />}
        </>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          const body = Object.fromEntries(
            Object.entries(data).map(([k, v]) => [
              k,
              v === "" &&
              [
                "project_id",
                "next_followup",
                "min_budget_inr",
                "budget_inr",
              ].includes(k)
                ? null
                : k === "next_followup"
                  ? new Date(String(v)).toISOString()
                  : v,
            ]),
          );
          setBusy(true);
          try {
            if (page === "leads" && row.version) body.version = row.version;
            const reminder =
              e.currentTarget.elements.namedItem("next_followup");
            if (
              reminder instanceof HTMLInputElement &&
              reminder.value === reminder.defaultValue &&
              row.next_followup
            ) {
              body.next_followup = row.next_followup;
            }
            await api(path, body, row.id && !call ? "PUT" : "POST");
            saved();
          } catch (err) {
            setError((err as Error).message);
            setBusy(false);
          }
        }}
      >
        {call ? (
          <>
            {field("outcome", "Outcome", outcomes)}
            {field("notes", "Call notes", undefined, false)}
            {next}
          </>
        ) : page === "leads" ? (
          <>
            {field("name")}
            {field("source")}
            {field("priority", "Priority", ["normal", "medium", "high"])}
            <details>
              <summary>Demo contact and preferences</summary>
              {field("phone", "Synthetic phone only", undefined, false)}
              {field("email", "Synthetic email only", undefined, false)}
              {field("preferred_channel", "Preferred channel", [
                "call",
                "email",
                "whatsapp",
              ])}
              {field("preferred_location", "Location", undefined, false)}
              {field(
                "property_type",
                "Property type",
                ["residential", "commercial"],
                false,
              )}
              {field("configuration", "Configuration", undefined, false)}
              {field("purpose", "Purpose", undefined, false)}
              {field("timeline", "Timeline", undefined, false)}
              {field("notes", "Notes", undefined, false)}
            </details>
            {field("stage", "Stage", stages)}
            {owners.length > 0 &&
              field(
                "owner_id",
                "Assigned to",
                Object.fromEntries(owners.map((u) => [u.id, u.username])),
              )}
            {project}
            {field("min_budget_inr", "Minimum budget (INR)", undefined, false)}
            {field("budget_inr", "Maximum budget (INR)", undefined, false)}
            {field("requirements", "Requirements", undefined, false)}
            {next}
          </>
        ) : page === "projects" ? (
          <>
            {field("name")}
            {field("location")}
            {field("amenities", "Amenities", undefined, false)}
            {field("description", "Description", undefined, false)}
          </>
        ) : (
          <>
            {project}
            {field("building")}
            {field("floor", "Floor", undefined, false)}
            {field("facing", "Facing", undefined, false)}
            {field("features", "Features", undefined, false)}
            {field("number", "Unit number")}
            {field("configuration")}
            {field("kind", "Type", ["residential", "commercial"])}
            {field("area_sqft", "Area (sq ft)")}
            {field("price_inr", "Price (INR)")}
            {field("status", "Availability", statuses)}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>
          {busy ? "Saving…" : "Save " + page.slice(0, -1)}
        </button>
      </form>
      {call && (
        <section>
          <h3>Call history</h3>
          {history?.length
            ? history.map((h) => (
                <p key={h.id}>
                  {date(h.created_at)} · {pretty(h.outcome)}
                  <br />
                  {h.notes}
                </p>
              ))
            : history
              ? "No calls yet"
              : "Loading…"}
        </section>
      )}
    </dialog>
  );
}
