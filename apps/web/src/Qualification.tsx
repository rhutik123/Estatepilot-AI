import { useState } from "react";
import { api, pretty, type Row } from "./api";
type Result = { facts: Row; priority: string; reasons: string[] };
export default function Qualification() {
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <details className="my-4 p-3 rounded-lg bg-slate-50">
      <summary className="cursor-pointer text-teal-800 font-semibold">
        Review inquiry with local AI
      </summary>
      <label>
        Demo inquiry only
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
            setResult(await api<Result>("qualify", { message }));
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
          {Object.entries(result.facts).map(([k, v]) => (
            <p key={k}>
              {pretty(k)} · {v || "Unknown"}
            </p>
          ))}
        </div>
      )}
    </details>
  );
}
