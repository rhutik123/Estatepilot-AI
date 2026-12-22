import { useState } from "react";
import { api, date, pretty, type Row } from "./api";
type Step = { body: string; channel: string; delay_minutes: number };
type Plan = { id?: string; name: string; enabled: boolean; steps: Step[] };
type State = {
  consent: boolean;
  paused: boolean;
  opted_out: boolean;
  messages: Row[];
  tasks: Row[];
};
const initial = { body: "", channel: "whatsapp", delay_minutes: 0 };
const blank = { name: "", enabled: true, steps: [initial] };
export default function Automation({
  id,
  admin,
}: {
  id: string;
  admin: boolean;
}) {
  const [state, setState] = useState<State>();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [plan, setPlan] = useState<Plan>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const base = "automation/" + id + "/";
  async function load(action?: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action?.();
      setState(await api<State>(base + "state"));
      setPlans(await api<Plan[]>("automation/plans"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function change(action: string, reference?: string) {
    void load(async () => {
      await api(base + "action", { action, reference, text });
      setText("");
    });
  }
  function update(index: number, patch: Partial<Step>) {
    setPlan({
      ...plan,
      steps: plan.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    });
  }
  return (
    <details
      className="my-3 p-3 bg-slate-50 rounded-md text-sm"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary className="text-teal-800 cursor-pointer font-semibold">
        WhatsApp & follow-up automation (simulator)
      </summary>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Updating…</p>}
      {state && (
        <fieldset disabled={busy} className="grid gap-3 mt-3 min-w-0">
          <strong>
            {state.opted_out
              ? "Opted out"
              : state.paused
                ? "Paused"
                : state.consent
                  ? "Demo consent recorded"
                  : "No consent"}
          </strong>
          {!state.opted_out && (
            <div className="flex flex-wrap gap-2">
              {!state.consent && (
                <button onClick={() => change("consent")}>
                  Record demo consent
                </button>
              )}
              <button onClick={() => change(state.paused ? "resume" : "pause")}>
                {state.paused ? "Resume" : "Pause"}
              </button>
              <button
                className="quiet"
                onClick={() => {
                  if (confirm("Permanently opt this demo lead out?"))
                    change("opt_out");
                }}
              >
                Opt out
              </button>
            </div>
          )}
          <h3>Sequences</h3>
          {plans.length === 0 && <p>No sequences yet.</p>}
          {plans.map((p) => (
            <section
              key={p.id}
              className="bg-white rounded-md p-3 wrap-anywhere"
            >
              <strong>
                {p.name}
                {!p.enabled && " · Disabled"}
              </strong>
              {p.steps.map((s, i) => (
                <p key={i}>
                  +{s.delay_minutes} min · {s.channel} · {s.body}
                </p>
              ))}
              {admin && (
                <button className="quiet" onClick={() => setPlan(p)}>
                  Edit sequence
                </button>
              )}
              {p.enabled && (
                <button
                  disabled={!state.consent || state.paused}
                  onClick={() => change("approve", p.id)}
                >
                  Approve simulation
                </button>
              )}
            </section>
          ))}
          {admin && (
            <details open={!!plan.id || undefined}>
              <summary className="cursor-pointer">Sequence editor</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void load(async () => {
                    if (
                      plan.id &&
                      !confirm(
                        "Saving cancels pending steps of this sequence for all demo leads. Continue?",
                      )
                    )
                      return;
                    await api(
                      "automation/plans" + (plan.id ? "?key=" + plan.id : ""),
                      plan,
                    );
                    setPlan(blank);
                  });
                }}
              >
                <label>
                  Sequence name
                  <input
                    required
                    value={plan.name}
                    onChange={(e) => setPlan({ ...plan, name: e.target.value })}
                  />
                </label>
                <label>
                  Enabled
                  <input
                    type="checkbox"
                    checked={plan.enabled}
                    onChange={(e) =>
                      setPlan({ ...plan, enabled: e.target.checked })
                    }
                  />
                </label>
                {plan.steps.map((s, i) => (
                  <div key={i}>
                    <label>
                      Step {i + 1} · Delay in minutes
                      <input
                        type="number"
                        required
                        min={0}
                        max={43200}
                        value={s.delay_minutes}
                        onChange={(e) =>
                          update(i, { delay_minutes: Number(e.target.value) })
                        }
                      />
                    </label>
                    <label>
                      Channel
                      <select
                        value={s.channel}
                        onChange={(e) => update(i, { channel: e.target.value })}
                      >
                        <option value="whatsapp">WhatsApp simulation</option>
                        <option value="call">Call task</option>
                      </select>
                    </label>
                    <label>
                      Template
                      <input
                        required
                        placeholder="Hello {name}"
                        value={s.body}
                        onChange={(e) => update(i, { body: e.target.value })}
                      />
                    </label>
                    <button
                      className="quiet"
                      type="button"
                      disabled={plan.steps.length === 1}
                      onClick={() =>
                        setPlan({
                          ...plan,
                          steps: plan.steps.filter((_, n) => n !== i),
                        })
                      }
                    >
                      Remove step
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={plan.steps.length >= 12}
                  onClick={() =>
                    setPlan({ ...plan, steps: [...plan.steps, initial] })
                  }
                >
                  Add step
                </button>
                <button>Save sequence</button>
                <button
                  type="button"
                  className="quiet"
                  onClick={() => setPlan(blank)}
                >
                  Clear editor
                </button>
              </form>
            </details>
          )}
          <h3>Scheduled tasks</h3>
          {state.tasks.map((t) => (
            <p key={t.id}>
              {date(t.due)} · {t.channel} · {pretty(t.status)} · {t.body}
              {t.channel === "call" &&
                ["pending", "due"].includes(t.status) && (
                  <button
                    className="quiet"
                    onClick={() => change("complete", t.id)}
                  >
                    Complete
                  </button>
                )}
            </p>
          ))}
          <h3>Simulated messages</h3>
          {state.messages.map((m) => (
            <p key={m.id}>
              {date(m.created_at)} · {pretty(m.status)} · {m.body}
            </p>
          ))}
          <input
            aria-label="Simulated reply"
            placeholder="Demo reply"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button disabled={!text.trim()} onClick={() => change("reply")}>
            Simulate reply and pause
          </button>
        </fieldset>
      )}
    </details>
  );
}
