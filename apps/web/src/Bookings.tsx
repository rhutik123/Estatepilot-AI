import { Clock, FileCheck2, Landmark, Plus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { api, money, pretty, type Row } from "./api";

type Tab = "bookings" | "holds" | "customers" | "loans";

export default function Bookings({
  projects,
  admin,
  revision,
}: {
  projects: Row[];
  admin: boolean;
  revision: number;
}) {
  const [tab, setTab] = useState<Tab>("bookings");
  const [customers, setCustomers] = useState<Row[]>([]);
  const [holds, setHolds] = useState<Row[]>([]);
  const [bookings, setBookings] = useState<Row[]>([]);
  const [loans, setLoans] = useState<Row[]>([]);
  const [units, setUnits] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [localRev, setLocalRev] = useState(0);

  // Forms
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custProject, setCustProject] = useState("");
  const [custEmail, setCustEmail] = useState("");

  const [holdUnit, setHoldUnit] = useState("");
  const [holdCustomer, setHoldCustomer] = useState("");
  const [holdHours, setHoldHours] = useState("48");

  const [bookUnit, setBookUnit] = useState("");
  const [bookCustomer, setBookCustomer] = useState("");
  const [bookPrice, setBookPrice] = useState("");
  const [bookToken, setBookToken] = useState("100000");
  const [bookMode, setBookMode] = useState("bank_transfer");

  const [loanBooking, setLoanBooking] = useState("");
  const [loanBank, setLoanBank] = useState("");
  const [loanAmount, setLoanAmount] = useState("");
  const [loanRef, setLoanRef] = useState("");

  const reload = () => setLocalRev((v) => v + 1);

  useEffect(() => {
    let stale = false;
    setError("");
    Promise.all([
      api<{ items: Row[] }>("bookings/customers"),
      api<{ items: Row[] }>("bookings/holds"),
      api<{ items: Row[] }>("bookings"),
      api<{ items: Row[] }>("bookings/loans"),
      api<{ items: Row[] }>("work/browse/units", { offset: 0, limit: 200 }),
    ])
      .then(([c, h, b, l, u]) => {
        if (stale) return;
        setCustomers(c.items ?? []);
        setHolds(h.items ?? []);
        setBookings(b.items ?? []);
        setLoans(l.items ?? []);
        setUnits(u.items ?? []);
      })
      .catch((err: Error) => {
        if (!stale) setError(err.message);
      });
    return () => {
      stale = true;
    };
  }, [revision, localRev]);

  async function runAction(fn: () => Promise<unknown>, successText: string) {
    setError("");
    setMsg("");
    try {
      await fn();
      setMsg(successText);
      reload();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="ep-page-head">
        <div>
          <h1>Bookings</h1>
          <p>
            Manage buyers, temporary flat holds, booking approvals, and home
            loans.
          </p>
        </div>
        {tab === "holds" && admin && (
          <button
            className="ep-btn-secondary"
            onClick={() =>
              void runAction(
                () => api("bookings/holds/expire-overdue", {}),
                "Expired overdue holds.",
              )
            }
          >
            Expire overdue holds
          </button>
        )}
      </div>

      <div className="ep-tabs" role="tablist" aria-label="Booking sections">
        <button
          role="tab"
          aria-selected={tab === "bookings"}
          onClick={() => setTab("bookings")}
        >
          <FileCheck2 size={15} /> Bookings ({bookings.length})
        </button>
        <button
          role="tab"
          aria-selected={tab === "holds"}
          onClick={() => setTab("holds")}
        >
          <Clock size={15} /> Flat holds ({holds.filter((h) => h.status === "active").length})
        </button>
        <button
          role="tab"
          aria-selected={tab === "customers"}
          onClick={() => setTab("customers")}
        >
          <Users size={15} /> Customers ({customers.length})
        </button>
        <button
          role="tab"
          aria-selected={tab === "loans"}
          onClick={() => setTab("loans")}
        >
          <Landmark size={15} /> Loans ({loans.length})
        </button>
      </div>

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

      {tab === "bookings" && (
        <div className="flex flex-col gap-4">
          <form
            className="ep-card ep-card-pad grid grid-cols-1 md:grid-cols-6 gap-2 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await api("bookings", {
                  unit_id: bookUnit,
                  customer_id: bookCustomer,
                  agreed_price_inr: Number(bookPrice),
                  token_amount_inr: Number(bookToken || 0),
                  payment_mode: bookMode,
                });
                setBookPrice("");
              }, "Booking submitted for approval.");
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Unit
              <select
                value={bookUnit}
                onChange={(e) => {
                  const uid = e.target.value;
                  setBookUnit(uid);
                  const found = units.find((u) => u.id === uid);
                  if (found && !bookPrice) setBookPrice(String(found.price_inr));
                }}
                required
              >
                <option value="">Select unit</option>
                {units
                  .filter((u) => u.status === "available" || u.status === "on_hold")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.building}-{u.number} ({pretty(u.status)})
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Customer
              <select
                value={bookCustomer}
                onChange={(e) => setBookCustomer(e.target.value)}
                required
              >
                <option value="">Select customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Agreed price (INR)
              <input
                type="number"
                min={1}
                value={bookPrice}
                onChange={(e) => setBookPrice(e.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Token (INR)
              <input
                type="number"
                min={0}
                value={bookToken}
                onChange={(e) => setBookToken(e.target.value)}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Payment mode
              <select value={bookMode} onChange={(e) => setBookMode(e.target.value)}>
                <option value="bank_transfer">Bank transfer</option>
                <option value="cheque">Cheque</option>
                <option value="upi">UPI</option>
                <option value="home_loan">Home loan</option>
                <option value="cash_recorded">Cash (recorded)</option>
              </select>
            </label>
            <button type="submit">
              <Plus size={15} /> Create booking
            </button>
          </form>

          <section className="ep-card">
            {bookings.length === 0 ? (
              <div className="ep-empty">
                <h3>No bookings yet</h3>
                <p>Add a customer and submit a booking request above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Bookings">
                  <thead>
                    <tr>
                      <th>Unit</th>
                      <th>Customer</th>
                      <th>Agreed price</th>
                      <th>Token</th>
                      <th>Status</th>
                      {admin && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td><strong>{b.unit_label || "—"}</strong></td>
                        <td>{b.customer_name}</td>
                        <td>{money(String(b.agreed_price_inr))}</td>
                        <td>{money(String(b.token_amount_inr))}</td>
                        <td><span className={"badge " + b.status}>{pretty(b.status)}</span></td>
                        {admin && (
                          <td>
                            <div className="flex items-center gap-2">
                              {b.status === "pending_approval" && (
                                <>
                                  <button
                                    className="ux-link-btn"
                                    onClick={() =>
                                      void runAction(
                                        () => api(`bookings/${b.id}/approve`, { reason: "Approved" }),
                                        "Booking approved.",
                                      )
                                    }
                                  >
                                    Approve
                                  </button>
                                  <button
                                    className="ux-link-btn subtle"
                                    onClick={() => {
                                      const reason = window.prompt("Reason for rejecting this booking:");
                                      if (reason && reason.trim().length >= 3) {
                                        void runAction(
                                          () => api(`bookings/${b.id}/reject`, { reason }),
                                          "Booking rejected.",
                                        );
                                      }
                                    }}
                                  >
                                    Reject
                                  </button>
                                </>
                              )}
                              {(b.status === "pending_approval" || b.status === "approved") && (
                                <button
                                  className="ux-link-btn subtle"
                                  onClick={() => {
                                    const reason = window.prompt("Reason for cancelling this booking:");
                                    if (reason && reason.trim().length >= 3) {
                                      void runAction(
                                        () => api(`bookings/${b.id}/cancel`, { reason }),
                                        "Booking cancelled.",
                                      );
                                    }
                                  }}
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "holds" && (
        <div className="flex flex-col gap-4">
          <form
            className="ep-card ep-card-pad grid grid-cols-1 md:grid-cols-4 gap-2 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await api("bookings/holds", {
                  unit_id: holdUnit,
                  customer_id: holdCustomer,
                  hold_hours: Number(holdHours || 48),
                });
              }, "Unit placed on hold.");
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Available unit
              <select value={holdUnit} onChange={(e) => setHoldUnit(e.target.value)} required>
                <option value="">Select unit</option>
                {units
                  .filter((u) => u.status === "available")
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.building}-{u.number} ({u.configuration})
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Customer
              <select value={holdCustomer} onChange={(e) => setHoldCustomer(e.target.value)} required>
                <option value="">Select customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Hold duration (hours)
              <input
                type="number"
                min={1}
                max={336}
                value={holdHours}
                onChange={(e) => setHoldHours(e.target.value)}
                required
              />
            </label>
            <button type="submit">Place hold</button>
          </form>

          <section className="ep-card">
            {holds.length === 0 ? (
              <div className="ep-empty">
                <h3>No flat holds</h3>
                <p>Temporarily reserve an available unit for a buyer above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Flat holds">
                  <thead>
                    <tr>
                      <th>Unit</th>
                      <th>Customer</th>
                      <th>Status</th>
                      <th>Expires</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {holds.map((h) => (
                      <tr key={h.id}>
                        <td><strong>{h.unit_label}</strong></td>
                        <td>{h.customer_name}</td>
                        <td><span className={"badge " + h.status}>{pretty(h.status)}</span></td>
                        <td>{new Date(h.expires_at).toLocaleString()}</td>
                        <td>
                          {h.status === "active" && (
                            <button
                              className="ux-link-btn subtle"
                              onClick={() => {
                                const reason = window.prompt("Reason for releasing hold:");
                                if (reason && reason.trim().length >= 3) {
                                  void runAction(
                                    () => api(`bookings/holds/${h.id}/release`, { reason }),
                                    "Hold released.",
                                  );
                                }
                              }}
                            >
                              Release
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "customers" && (
        <div className="flex flex-col gap-4">
          <form
            className="ep-card ep-card-pad grid grid-cols-1 md:grid-cols-5 gap-2 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await api("bookings/customers", {
                  full_name: custName,
                  phone: custPhone,
                  email: custEmail,
                  project_id: custProject || null,
                });
                setCustName("");
                setCustPhone("");
                setCustEmail("");
              }, "Customer added.");
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Full name
              <input value={custName} onChange={(e) => setCustName(e.target.value)} required />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Phone
              <input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Email
              <input type="email" value={custEmail} onChange={(e) => setCustEmail(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Project
              <select value={custProject} onChange={(e) => setCustProject(e.target.value)}>
                <option value="">Any / unassigned</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
            <button type="submit">
              <Plus size={15} /> Add customer
            </button>
          </form>

          <section className="ep-card">
            {customers.length === 0 ? (
              <div className="ep-empty">
                <h3>No customers yet</h3>
                <p>Add a buyer to place holds or create bookings.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Customers">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Email</th>
                      <th>Project</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td><strong>{c.full_name}</strong></td>
                        <td>{c.phone || "—"}</td>
                        <td>{c.email || "—"}</td>
                        <td>{projects.find((p) => p.id === c.project_id)?.name ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "loans" && (
        <div className="flex flex-col gap-4">
          <form
            className="ep-card ep-card-pad grid grid-cols-1 md:grid-cols-5 gap-2 items-end"
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await api("bookings/loans", {
                  booking_id: loanBooking,
                  bank_name: loanBank,
                  loan_amount_inr: Number(loanAmount),
                  application_ref: loanRef,
                });
                setLoanBank("");
                setLoanAmount("");
                setLoanRef("");
              }, "Loan record added.");
            }}
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Booking
              <select value={loanBooking} onChange={(e) => setLoanBooking(e.target.value)} required>
                <option value="">Select booking</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.unit_label} — {b.customer_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Bank name
              <input value={loanBank} onChange={(e) => setLoanBank(e.target.value)} required />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Loan amount (INR)
              <input
                type="number"
                min={1}
                value={loanAmount}
                onChange={(e) => setLoanAmount(e.target.value)}
                required
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
              Reference #
              <input value={loanRef} onChange={(e) => setLoanRef(e.target.value)} />
            </label>
            <button type="submit">
              <Plus size={15} /> Add loan
            </button>
          </form>

          <section className="ep-card">
            {loans.length === 0 ? (
              <div className="ep-empty">
                <h3>No loans tracked</h3>
                <p>Link a home loan application to an existing booking above.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table aria-label="Loans">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th>Bank</th>
                      <th>Amount</th>
                      <th>Reference</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loans.map((ln) => (
                      <tr key={ln.id}>
                        <td><strong>{ln.customer_name}</strong></td>
                        <td>{ln.bank_name}</td>
                        <td>{money(String(ln.loan_amount_inr))}</td>
                        <td>{ln.application_ref || "—"}</td>
                        <td>
                          <select
                            aria-label={"Loan status for " + ln.customer_name}
                            value={ln.status}
                            onChange={(e) =>
                              void runAction(
                                () =>
                                  api(`bookings/loans/${ln.id}`, {
                                    status: e.target.value,
                                  }, "PATCH"),
                                "Loan status updated.",
                              )
                            }
                          >
                            {["applied", "in_review", "sanctioned", "disbursed", "rejected"].map((s) => (
                              <option key={s} value={s}>{pretty(s)}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
