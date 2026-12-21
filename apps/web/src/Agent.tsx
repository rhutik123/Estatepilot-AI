import { useState } from "react";
import { api, pretty } from "./api";
type Run = {
  id: string;
  tool: string;
  status: string;
  arguments: Record<string, string>;
};
const tools = [
  "get_lead_details",
  "search_properties",
  "get_project_details",
  "qualify_lead",
  "search_knowledge_base",
  "generate_message",
  "update_lead",
  "create_followup",
];
function Result({ value }: { value: unknown }) {
  if (value == null) return <>—</>;
  if (Array.isArray(value))
    return (
      <>
        {value.length
          ? value.map((v, i) => (
              <div key={i} className="my-2 border-b border-slate-200">
                <Result value={v} />
              </div>
            ))
          : "None"}
      </>
    );
  if (typeof value === "object")
    return (
      <>
        {Object.entries(value).map(([k, v]) => (
          <div key={k}>
            <strong>{pretty(k)}</strong> · <Result value={v} />
          </div>
        ))}
      </>
    );
  return <>{String(value)}</>;
}
export default function Agent({
  id,
  refresh,
}: {
  id: string;
  refresh: () => void;
}) {
  const base = "agent/" + id;
  const [history, setHistory] = useState<Run[]>([]);
  const [tool, setTool] = useState(tools[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [output, setOutput] = useState<unknown>();
  async function load(action?: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action?.();
      setHistory(await api<Run[]>(base));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="my-3 p-3 bg-slate-50 rounded-md text-sm"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary className="text-teal-800 cursor-pointer font-semibold">
        Sales assistant & approvals
      </summary>
      <form
        className="mt-3"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          if (data.due) data.due = new Date(String(data.due)).toISOString();
          void load(async () => {
            const result = await api<{ output: unknown }>(base, {
              tool,
              ...data,
            });
            setOutput(result.output);
          });
        }}
      >
        <label>
          Tool
          <select
            value={tool}
            onChange={(e) => {
              setTool(e.target.value);
              setOutput(undefined);
            }}
          >
            {tools.map((t) => (
              <option key={t} value={t}>
                {pretty(t)}
              </option>
            ))}
          </select>
        </label>
        {tool === "create_followup" ? (
          <label>
            Call time
            <input name="due" type="datetime-local" required />
          </label>
        ) : tool === "update_lead" ? (
          <label>
            Proposed stage
            <select name="stage">
              {[
                "new",
                "contacted",
                "qualified",
                "site_visit_scheduled",
                "negotiation",
                "nurture",
              ].map((s) => (
                <option key={s} value={s}>
                  {pretty(s)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          [
            "search_properties",
            "qualify_lead",
            "search_knowledge_base",
          ].includes(tool) && (
            <label>
              {tool === "search_properties"
                ? "Configuration"
                : "Inquiry or question"}
              <input name="text" maxLength={400} />
            </label>
          )
        )}
        <button disabled={busy}>
          {busy
            ? "Working…"
            : tool === "create_followup" || tool === "update_lead"
              ? "Review proposal"
              : "Run tool"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {output != null && (
        <div role="status" className="my-3 wrap-anywhere">
          <Result value={output} />
        </div>
      )}
      <h3>Recent activity</h3>
      {history.slice(0, 10).map((r) => (
        <div className="py-2" key={r.id}>
          {pretty(r.tool)} · {r.status}
          {r.status === "pending" && (
            <>
              <Result value={r.arguments} />
              {["approve", "reject"].map((d) => (
                <button
                  type="button"
                  key={d}
                  disabled={busy}
                  onClick={() =>
                    load(async () => {
                      await api("agent/" + r.id + "/" + d, {});
                      if (d === "approve") refresh();
                    })
                  }
                >
                  {pretty(d)}
                </button>
              ))}
            </>
          )}
        </div>
      ))}
    </details>
  );
}
