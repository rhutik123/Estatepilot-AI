import { FileText, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { api, date, money, pretty, type Row } from "./api";

export default function Bills({ projects }: { projects: Row[] }) {
  const [items, setItems] = useState<Row[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [rev, setRev] = useState(0);
  const [ocrModal, setOcrModal] = useState<Row | null>(null);

  // Upload form
  const [vendor, setVendor] = useState("");
  const [category, setCategory] = useState("material");
  const [amount, setAmount] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [projectId, setProjectId] = useState("");
  const [billDate, setBillDate] = useState("");
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    let stale = false;
    const qs = categoryFilter ? `?category=${encodeURIComponent(categoryFilter)}` : "";
    api<{ items: Row[] }>(`bills${qs}`)
      .then((res) => {
        if (!stale) setItems(res.items ?? []);
      })
      .catch((err: Error) => {
        if (!stale) setError(err.message);
      });
    return () => {
      stale = true;
    };
  }, [rev, categoryFilter]);

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Select a PDF or image file.");
      return;
    }
    setError("");
    setMsg("");
    const form = new FormData();
    form.append("file", file);
    form.append("vendor_name", vendor.trim());
    form.append("category", category);
    form.append("amount_inr", String(Number(amount || 0)));
    form.append("invoice_number", invoiceNo.trim());
    form.append("project_id", projectId);
    form.append("bill_date", billDate);
    try {
      const res = await fetch("/api/v1/bills", {
        method: "POST",
        headers: { "X-EstatePilot": "1" },
        body: form,
      });
      if (!res.ok) {
        const detail = (await res.json().catch(() => ({}))).detail;
        throw new Error(typeof detail === "string" ? detail : "Upload failed");
      }
      setVendor("");
      setAmount("");
      setInvoiceNo("");
      setBillDate("");
      setFile(null);
      setMsg("Bill uploaded.");
      setRev((v) => v + 1);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function updateStatus(id: string, status: "recorded" | "verified" | "archived") {
    setError("");
    setMsg("");
    try {
      await api(`bills/${id}`, { status }, "PATCH");
      setMsg(`Bill marked ${status}.`);
      setRev((v) => v + 1);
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
          <h2>Upload vendor bill</h2>
        </div>
        <form onSubmit={(e) => void upload(e)} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Vendor name
            <input value={vendor} onChange={(e) => setVendor(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Category
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {["material", "labour", "utility", "marketing", "legal", "other"].map((c) => (
                <option key={c} value={c}>{pretty(c)}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Amount (INR)
            <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Invoice number
            <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Project (optional)
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">General / overhead</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700">
            Bill date
            <input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-stone-700 md:col-span-2">
            PDF or image (max 5 MB)
            <input
              type="file"
              accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              required
            />
          </label>
          <div className="flex items-end">
            <button type="submit" className="w-full">
              <Upload size={15} /> Upload bill
            </button>
          </div>
        </form>
      </section>

      <section className="ep-card">
        <div className="ep-card-head px-5 pt-4 pb-3 border-b border-stone-200/80 mb-0 flex items-center justify-between">
          <h2>Bill repository ({items.length})</h2>
          <select
            aria-label="Filter category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All categories</option>
            {["material", "labour", "utility", "marketing", "legal", "other"].map((c) => (
              <option key={c} value={c}>{pretty(c)}</option>
            ))}
          </select>
        </div>

        {items.length === 0 ? (
          <div className="ep-empty">
            <h3>No bills uploaded</h3>
            <p>Upload vendor invoices and receipts above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table aria-label="Bills">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Category</th>
                  <th>Invoice</th>
                  <th>Amount</th>
                  <th>OCR</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.vendor_name}</strong>
                      <div className="text-xs text-stone-500">
                        {b.project_name || "General"} · {b.bill_date ? date(b.bill_date) : date(b.created_at)}
                      </div>
                    </td>
                    <td>{pretty(b.category)}</td>
                    <td>{b.invoice_number || "—"}</td>
                    <td>{money(String(b.amount_inr))}</td>
                    <td>
                      {b.ocr_text ? (
                        <button className="ux-link-btn" onClick={() => setOcrModal(b)}>
                          <FileText size={13} className="inline mr-1" /> Text
                        </button>
                      ) : (
                        <span className="text-xs text-stone-500">{pretty(b.ocr_status)}</span>
                      )}
                    </td>
                    <td><span className={"badge " + b.status}>{pretty(b.status)}</span></td>
                    <td>
                      <div className="flex items-center gap-2">
                        <a
                          className="ux-link-btn"
                          href={`/api/v1/bills/${b.id}/file`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          File
                        </a>
                        {b.status === "recorded" && (
                          <button className="ux-link-btn subtle" onClick={() => void updateStatus(b.id, "verified")}>
                            Verify
                          </button>
                        )}
                        {b.status !== "archived" && (
                          <button className="ux-link-btn subtle" onClick={() => void updateStatus(b.id, "archived")}>
                            Archive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {ocrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setOcrModal(null)}
        >
          <div className="ep-card ep-card-pad max-w-lg w-full" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold m-0 mb-2">
              Extracted text — {ocrModal.vendor_name}
            </h3>
            <pre className="text-xs bg-stone-50 border border-stone-200 rounded-lg p-3 max-h-80 overflow-auto whitespace-pre-wrap">
              {ocrModal.ocr_text}
            </pre>
            <button className="ep-btn-secondary w-full mt-3" onClick={() => setOcrModal(null)}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
