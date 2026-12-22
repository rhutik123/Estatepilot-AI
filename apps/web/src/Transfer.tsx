import { Upload, Download } from "lucide-react";
import { useState, useRef } from "react";
import { api, pretty, type Row } from "./api";
type Preview = {
  accepted: number;
  fields: string[];
  headers: string[];
  errors: { row: number; reason: string }[];
  saved: boolean;
};
export default function Transfer({
  page,
  filters,
  reload,
}: {
  page: string;
  filters: object;
  reload: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState<File>();
  const [mapping, setMapping] = useState<Row>({});
  const [preview, setPreview] = useState<Preview>();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = "/api/v1/sheets/" + page + "/";
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function upload(confirm: boolean) {
    if (!file) return;
    const data = new FormData();
    data.append("file", file);
    data.append("mapping", JSON.stringify(mapping));
    data.append("confirm", String(confirm));
    void run(async () => {
      const res = await fetch(base + "import", {
        method: "POST",
        headers: { "X-EstatePilot": "1" },
        body: data,
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.detail);
      setPreview(result);
      setDirty(false);
      if (result.saved) {
        dialog.current?.close();
        reload();
      }
    });
  }
  function download(format: string) {
    void run(async () => {
      const rows: Row[] = [];
      for (let offset = 0; ; offset += 100) {
        const batch = await api<{ total: number; items: Row[] }>(
          "work/browse/" + page,
          { ...filters, offset, limit: 100 },
        );
        if (batch.total > 10000)
          throw Error("Narrow the export to 10,000 records.");
        rows.push(...batch.items);
        if (rows.length >= batch.total || !batch.items.length) break;
      }
      const res = await fetch(base + "export?format=" + format, {
        method: "POST",
        headers: { "X-EstatePilot": "1", "Content-Type": "application/json" },
        body: JSON.stringify(rows.map((r) => r.id)),
      });
      if (!res.ok) throw Error("Export failed");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob());
      a.download = "demo-" + page + "." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
  }
  return (
    <div className="transfer">
      <button
        className="quiet"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        <Upload size={15} />
        Import
      </button>
      {["xlsx", "csv"].map((f) => (
        <button
          key={f}
          disabled={busy}
          className="quiet"
          onClick={() => download(f)}
        >
          <Download size={15} />
          Export {f.toUpperCase()}
        </button>
      ))}
      {error && !dialog.current?.open && <p role="alert">{error}</p>}
      <dialog ref={dialog} aria-label="Spreadsheet import">
        <h2>Import demo {page}</h2>
        <p>
          One sheet, up to 1,000 rows. Use project names and salesperson
          usernames. Unmapped columns are ignored.
        </p>
        <label className="block my-4">
          Spreadsheet
          <input
            className="w-full"
            type="file"
            accept=".xlsx,.csv"
            disabled={busy}
            onChange={(e) => {
              setFile(e.target.files?.[0]);
              setPreview(undefined);
              setMapping({});
              setError("");
            }}
          />
        </label>
        {preview && (
          <>
            {preview.fields.map((k) => (
              <label className="flex items-center justify-between my-2" key={k}>
                {pretty(k)}
                <select
                  disabled={busy}
                  value={mapping[k] ?? (preview.headers.includes(k) ? k : "")}
                  onChange={(e) => {
                    setMapping({ ...mapping, [k]: e.target.value });
                    setDirty(true);
                  }}
                >
                  <option value="">Ignore</option>
                  {preview.headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
            {!dirty && (
              <div role="status" className="max-h-40 overflow-auto">
                <strong>
                  {preview.accepted} valid · {preview.errors.length} rejected
                </strong>
                {preview.errors.map((e) => (
                  <p key={e.row}>
                    Row {e.row} · {e.reason}
                  </p>
                ))}
              </div>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex gap-2 mt-4">
          <button disabled={!file || busy} onClick={() => upload(false)}>
            Preview
          </button>
          {preview &&
            !dirty &&
            !preview.errors.length &&
            preview.accepted > 0 && (
              <button disabled={busy} onClick={() => upload(true)}>
                Confirm import
              </button>
            )}
          <button
            className="quiet"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
        </div>
      </dialog>
    </div>
  );
}
