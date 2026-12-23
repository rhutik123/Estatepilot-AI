import { ArrowRight, Receipt, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { api, money, pretty, type Row } from "./api";
import Bills from "./Bills";

type OpsSummary = {
  units_by_status: Record<string, number>;
  bookings: {
    pending_approval: number;
    approved: number;
    approved_value_inr: number;
    approved_token_inr: number;
  };
  active_holds: number;
  loans_by_status: Record<string, number>;
  bills: {
    by_status: Record<string, { count: number; amount_inr: number }>;
    active_total_inr: number;
  };
  admin_only: {
    attendance_pending: number;
    payroll_draft_runs: number;
    payroll_finalized_runs: number;
    payroll_finalized_net_inr: number;
    active_users: number;
  } | null;
};

export default function AccountsWorkspace({
  projects,
  onOpenBookings,
}: {
  projects: Row[];
  onOpenBookings: () => void;
}) {
  const [tab, setTab] = useState<"overview" | "bills">("overview");
  const [summary, setSummary] = useState<OpsSummary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    api<OpsSummary>("ops/summary")
      .then((res) => {
        if (!stale) setSummary(res);
      })
      .catch((err: Error) => {
        if (!stale) setError(err.message);
      });
    return () => {
      stale = true;
    };
  }, [tab]);

  return (
    <div className="flex flex-col gap-5">
      <div className="ep-page-head">
        <div>
          <h1>Accounts & operations</h1>
          <p>
            Financial overview of bookings, flat holds, loans, and vendor bills.
          </p>
        </div>
        <button className="ep-btn-secondary" onClick={onOpenBookings}>
          Open bookings <ArrowRight size={14} />
        </button>
      </div>

      <div className="ep-tabs" role="tablist" aria-label="Accounts sections">
        <button
          role="tab"
          aria-selected={tab === "overview"}
          onClick={() => setTab("overview")}
        >
          <TrendingUp size={15} /> Summary
        </button>
        <button
          role="tab"
          aria-selected={tab === "bills"}
          onClick={() => setTab("bills")}
        >
          <Receipt size={15} /> Bills & invoices
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700 m-0">
          {error}
        </p>
      )}

      {tab === "bills" ? (
        <Bills projects={projects} />
      ) : !summary ? (
        <p role="status" className="text-sm text-stone-500">
          Loading operations summary…
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="ep-card ep-card-pad flex flex-col gap-1">
              <span className="text-xs text-stone-500">Pending approvals</span>
              <strong className="text-2xl font-semibold text-stone-900">
                {summary.bookings.pending_approval}
              </strong>
            </div>
            <div className="ep-card ep-card-pad flex flex-col gap-1">
              <span className="text-xs text-stone-500">Approved booking value</span>
              <strong className="text-2xl font-semibold text-stone-900">
                {money(String(summary.bookings.approved_value_inr))}
              </strong>
            </div>
            <div className="ep-card ep-card-pad flex flex-col gap-1">
              <span className="text-xs text-stone-500">Active flat holds</span>
              <strong className="text-2xl font-semibold text-stone-900">
                {summary.active_holds}
              </strong>
            </div>
            <div className="ep-card ep-card-pad flex flex-col gap-1">
              <span className="text-xs text-stone-500">Active vendor bills</span>
              <strong className="text-2xl font-semibold text-stone-900">
                {money(String(summary.bills.active_total_inr))}
              </strong>
            </div>
          </div>

          <div className="ep-grid-2">
            <section className="ep-card ep-card-pad">
              <div className="ep-card-head">
                <h2>Bookings & loans</h2>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm m-0">
                <div>
                  <dt className="text-stone-500">Approved bookings</dt>
                  <dd className="font-semibold text-stone-900 m-0">
                    {summary.bookings.approved}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Tokens collected</dt>
                  <dd className="font-semibold text-stone-900 m-0">
                    {money(String(summary.bookings.approved_token_inr))}
                  </dd>
                </div>
                {Object.entries(summary.loans_by_status).map(([st, cnt]) => (
                  <div key={st}>
                    <dt className="text-stone-500">Loans · {pretty(st)}</dt>
                    <dd className="font-semibold text-stone-900 m-0">{cnt}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="ep-card ep-card-pad">
              <div className="ep-card-head">
                <h2>Bills by status</h2>
              </div>
              {Object.keys(summary.bills.by_status).length === 0 ? (
                <p className="text-sm text-stone-500 m-0">No bills recorded yet.</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 text-sm m-0">
                  {Object.entries(summary.bills.by_status).map(([st, info]) => (
                    <div key={st}>
                      <dt className="text-stone-500">
                        {pretty(st)} ({info.count})
                      </dt>
                      <dd className="font-semibold text-stone-900 m-0">
                        {money(String(info.amount_inr))}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </div>

          {summary.admin_only && (
            <section className="ep-card ep-card-pad">
              <div className="ep-card-head">
                <h2>Admin operations (private)</h2>
              </div>
              <dl className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm m-0">
                <div>
                  <dt className="text-stone-500">Active employees</dt>
                  <dd className="text-lg font-semibold text-stone-900 m-0">
                    {summary.admin_only.active_users}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Attendance pending</dt>
                  <dd className="text-lg font-semibold text-stone-900 m-0">
                    {summary.admin_only.attendance_pending}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Payroll runs (draft / final)</dt>
                  <dd className="text-lg font-semibold text-stone-900 m-0">
                    {summary.admin_only.payroll_draft_runs} /{" "}
                    {summary.admin_only.payroll_finalized_runs}
                  </dd>
                </div>
                <div>
                  <dt className="text-stone-500">Finalized payroll total</dt>
                  <dd className="text-lg font-semibold text-stone-900 m-0">
                    {money(String(summary.admin_only.payroll_finalized_net_inr))}
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
