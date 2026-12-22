import { useState } from "react";
import { api, pretty, type Row } from "./api";
type Result = {
  draft?: string;
  intent_source: "model" | "rule" | "stop" | "decline";
  facts: Row;
  priority: string;
  reasons: string[];
};
export default function Qualification({
  id,
  admin,
  refresh,
}: {
  id?: string;
  admin: boolean;
  refresh: () => void;
}) {
  const [reviews, setReviews] = useState<
    { id: string; decision: string; created_at: string; snapshot: Result }[]
  >([]);
  const [owners, setOwners] = useState<Row[]>([]);
  async function load() {
    if (!id) return;
    try {
      setReviews(await api("reviews/" + id));
      setOwners(await api("leads/" + id + "/assignments"));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function decide(decision: string) {
    setBusy(true);
    try {
      await api("reviews/" + id + "/" + result?.draft + "/" + decision, {});
      setResult(undefined);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
      className="my-4 p-3 rounded-lg bg-slate-50"
    >
      <summary className="cursor-pointer text-teal-800 font-semibold">
        Review inquiry with local AI
      </summary>
      <label>
        Demo inquiry · English, हिंदी, मराठी or Hinglish
        <textarea
          className="border rounded-md p-2 w-full"
          maxLength={1200}
          value={message}
          disabled={busy}
          onChange={(e) => {
            setMessage(e.target.value);
            setResult(undefined);
          }}
        />
      </label>
      <button
        disabled={busy || message.trim().length < 3}
        onClick={async () => {
          setBusy(true);
          setError("");
          setResult(undefined);
          try {
            setResult(
              await api<Result>("qualify" + (id ? "?lead_id=" + id : ""), {
                message,
              }),
            );
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Analyzing…" : "Analyze inquiry"}
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status" className="my-3 text-sm">
          <strong>
            {pretty(result.priority)} priority · Review before use
          </strong>
          <p>{result.reasons.join(" · ")}</p>
          <p>
            Intent source ·{" "}
            {result.intent_source === "model"
              ? "Local model"
              : result.intent_source === "stop"
                ? "Contact refusal rule"
                : result.intent_source === "decline"
                  ? "Declined offer rule"
                  : "Language rules"}
          </p>
          {result.intent_source === "stop" && (
            <p role="alert">
              No consent setting was changed. Review this lead’s opt-out status.
            </p>
          )}
          {Object.entries(result.facts).map(([k, v]) => (
            <p key={k}>
              {pretty(k)} · {v || "Unknown"}
            </p>
          ))}
        </div>
      )}
      {result?.draft && (
        <>
          <p>
            Record a review within 10 minutes. This leaves the lead unchanged.
          </p>
          {["accepted", "rejected"].map((d) => (
            <button key={d} disabled={busy} onClick={() => decide(d)}>
              Mark {d}
            </button>
          ))}
        </>
      )}
      {reviews.map((r) => (
        <details key={r.id}>
          <summary>
            {new Date(r.created_at).toLocaleString()} · {r.decision} ·{" "}
            {r.snapshot.facts.intent}
          </summary>
          {Object.entries(r.snapshot.facts)
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <p key={k}>
                {pretty(k)} · {v}
              </p>
            ))}
        </details>
      ))}
      {id && (
        <>
          <h3>Assignment history</h3>
          {owners.map((o, i) => (
            <p key={i}>
              {new Date(o.created_at).toLocaleString()} · {o.username}
            </p>
          ))}
        </>
      )}
      {admin && id && (
        <button
          className="quiet"
          onClick={async () => {
            if (confirm("Archive this lead and cancel pending tasks?")) {
              try {
                await api("leads/" + id + "/archive/archive", {});
                refresh();
              } catch (e) {
                setError((e as Error).message);
              }
            }
          }}
        >
          Archive lead
        </button>
      )}
    </details>
  );
}
