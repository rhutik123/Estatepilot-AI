import { Lock, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { api, date, money, pretty, type Row } from "./api";

export default function Payroll({ accounts }: { accounts: (Row & { active: boolean })[] }) {
  const [structures, setStructures] = useState<Row[]>([]);
  const [runs, setRuns] = useState<Row[]>([]);
  const [selectedRun, setSelectedRun] = useState<{
    id: string;
    period_month: string;
    working_days: number;
    status: string;
    slips: Row[];
  } | null>(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [rev, setRev] = useState(0);

  // Structure form
  const [userId, setUserId] = useState(accounts[0]?.id ?? "");
  const [effDate, setEffDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [baseInr, setBaseInr] = useState("30000");
  const [allowInr, setAllowInr] = useState("0");
  const [deductInr, setDeductInr] = useState("0");
  const [notes, setNotes] = useState("");

  // Run form
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [workingDays, setWorkingDays] = useState("26");
  const [useFullMonth, setUseFullMonth] = useState(false);

  useEffect(() => {
    let stale = false;
    Promise.all([
      api<{ items: Row[] }>("payroll/structures"),
      api<{ items: Row[] }>("payroll/runs"),
    ])
      .then(([s, r]) => {
        if (stale) return;
        setStructures(s.items ?? []);
        setRuns(r.items ?? []);
      })
      .catch((err: Error) => {
        if (!stale) setError(err.message);
      });
    return () => {
      stale = true;
    };
  }, [rev]);

  async function saveStructure(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await api("payroll/structures", {
        user_id: userId,
        effective_from: `${effDate}T00:00:00Z`,
        monthly_base_inr: Number(baseInr),
        allowances_inr: Number(allowInr || 0),
        deductions_inr: Number(deductInr || 0),
        notes: notes.trim(),
      });
      setNotes("");
      setMsg("Salary structure added.");
      setRev((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function generateRun(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      const res = await api<{ id: string; slip_count: number }>("payroll/runs", {
        period_month: periodMonth,
        working_days: Number(workingDays || 26),
        use_full_month: useFullMonth,
      });
      setMsg(`Payroll run generated (${res.slip_count} slip(s)).`);
      setRev((v) => v + 1);
      const detail = await api<typeof selectedRun>(`payroll/runs/${res.id}`);
      setSelectedRun(detail);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function openRun(id: string) {
    setError("");
    try {
      setSelectedRun(await api(`payroll/runs/${id}`));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function finalize(id: string) {
    setError("");
    setMsg("");
    try {
      await api(`payroll/runs/${id}/finalize`, {});
      setMsg("Payroll run finalized.");
      setRev((v) => v + 1);
      setSelectedRun(await api(`payroll/runs/${id}`));
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {error && (
        <p role="alert" className="text-sm text-red-700 m-0">
          {error}
        </p>
      )}
      {msg && (
        <p role="status" className="text-sm text-emerald-700 m-0">
          {msg}
        </p>
      )}

      <section className="ep-card ep-card-pad">
        <div className="ep-card-head">
          <h2>Effective-dated salary structures</h2>
        </div>
        <form
          onSubmit={(e) => void saveStructure(e)}
          className="grid grid-cols-1 md:grid-cols-6 gap-2 items-end mb-4"
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Employee
            <select value={userId} onChange={(e) => setUserId(e.target.value)} required>
              <option value="">Select user</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.username}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Effective from
            <input type="date" value={effDate} onChange={(e) => setEffDate(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Monthly base
            <input type="number" min={1} value={baseInr} onChange={(e) => setBaseInr(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Allowances
            <input type="number" min={0} value={allowInr} onChange={(e) => setAllowInr(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Deductions
            <input type="number" min={0} value={deductInr} onChange={(e) => setDeductInr(e.target.value)} />
          </label>
          <button type="submit">
            <Plus size={14} /> Add revision
          </button>
        </form>

        {structures.length > 0 ? (
          <div className="overflow-x-auto">
            <table aria-label="Salary structures">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Effective from</th>
                  <th>Base</th>
                  <th>Allowances</th>
                  <th>Deductions</th>
                </tr>
              </thead>
              <tbody>
                {structures.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.username}</strong></td>
                    <td>{date(s.effective_from)}</td>
                    <td>{money(String(s.monthly_base_inr))}</td>
                    <td>{money(String(s.allowances_inr))}</td>
                    <td>{money(String(s.deductions_inr))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-stone-500 m-0">No salary structures added yet.</p>
        )}
      </section>

      <section className="ep-card ep-card-pad">
        <div className="ep-card-head">
          <h2>Monthly payroll runs</h2>
        </div>
        <form
          onSubmit={(e) => void generateRun(e)}
          className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end mb-4"
        >
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Month (YYYY-MM)
            <input
              type="text"
              pattern="\d{4}-\d{2}"
              value={periodMonth}
              onChange={(e) => setPeriodMonth(e.target.value)}
              required
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Working days
            <input
              type="number"
              min={1}
              max={31}
              value={workingDays}
              onChange={(e) => setWorkingDays(e.target.value)}
              required
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-stone-700 h-[38px]">
            <input
              type="checkbox"
              className="w-4 h-4 m-0"
              checked={useFullMonth}
              onChange={(e) => setUseFullMonth(e.target.checked)}
            />
            <span>Use full month</span>
          </label>
          <button type="submit">Generate draft run</button>
        </form>

        {runs.length > 0 ? (
          <div className="overflow-x-auto">
            <table aria-label="Payroll runs">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Working days</th>
                  <th>Slips</th>
                  <th>Total net</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.period_month}</strong></td>
                    <td>{r.working_days}</td>
                    <td>{r.slip_count}</td>
                    <td>{money(String(r.total_net_inr))}</td>
                    <td><span className={"badge " + r.status}>{pretty(r.status)}</span></td>
                    <td>
                      <div className="flex items-center gap-2">
                        <button className="ux-link-btn" onClick={() => void openRun(r.id)}>
                          View slips
                        </button>
                        {r.status === "draft" && (
                          <button className="ux-link-btn subtle" onClick={() => void finalize(r.id)}>
                            <Lock size={13} className="inline mr-1" /> Finalize
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-stone-500 m-0">No payroll runs generated yet.</p>
        )}
      </section>

      {selectedRun && (
        <section className="ep-card ep-card-pad">
          <div className="ep-card-head">
            <h2>Slips for {selectedRun.period_month}</h2>
            <span className={"badge " + selectedRun.status}>{pretty(selectedRun.status)}</span>
          </div>
          <div className="overflow-x-auto">
            <table aria-label="Payroll slips">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Present days</th>
                  <th>Base</th>
                  <th>Allowances</th>
                  <th>Deductions</th>
                  <th>Net pay</th>
                </tr>
              </thead>
              <tbody>
                {selectedRun.slips.map((sl) => (
                  <tr key={sl.id}>
                    <td><strong>{sl.username}</strong></td>
                    <td>{sl.present_days} / {selectedRun.working_days}</td>
                    <td>{money(String(sl.base_inr))}</td>
                    <td>{money(String(sl.allowances_inr))}</td>
                    <td>{money(String(sl.deductions_inr))}</td>
                    <td><strong>{money(String(sl.net_pay_inr))}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
