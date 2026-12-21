import { useState, useEffect } from "react";
import { api, type Row } from "./api";
type Answer = {
  answer: string;
  sources: { filename: string; page: number; version: number }[];
};
export default function Knowledge({
  project,
  admin,
}: {
  project: Row;
  admin: boolean;
}) {
  const base = "knowledge/" + project.id;
  const [docs, setDocs] = useState<Row[]>();
  const [answer, setAnswer] = useState<Answer>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setAnswer(undefined);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function list() {
    setDocs(await api<Row[]>(base + "/documents"));
  }
  useEffect(() => {
    void run(list);
  }, [base]);
  useEffect(() => {
    if (!docs?.some((d) => ["queued", "processing"].includes(d.status))) return;
    const timer = setTimeout(
      () => void list().catch((e) => setError(e.message)),
      3000,
    );
    return () => clearTimeout(timer);
  }, [docs, base]);
  return (
    <section className="p-5 border-t border-slate-200">
      <h2>{project.name} brochures</h2>
      {admin && (
        <label>
          Upload PDF
          <input
            className="block my-3 w-full"
            type="file"
            accept=".pdf"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = "";
              void run(async () => {
                const body = new FormData();
                body.append("file", file);
                const response = await fetch("/api/v1/" + base + "/documents", {
                  method: "POST",
                  headers: { "X-EstatePilot": "1" },
                  body,
                });
                if (!response.ok) throw Error((await response.json()).detail);
                await list();
              });
            }}
          />
        </label>
      )}
      {docs?.length === 0 && <p>No indexed brochures yet.</p>}
      {docs?.map((d) => (
        <p key={d.id}>
          {d.filename} · v{d.version} · {d.status} {d.error}{" "}
          {admin && (
            <button
              className="quiet"
              disabled={busy || ["queued", "processing"].includes(d.status)}
              onClick={() =>
                run(async () => {
                  await api("knowledge/reindex/" + d.id, {});
                  await list();
                })
              }
            >
              Re-index
            </button>
          )}
        </p>
      ))}
      {busy && <p role="status">Working locally…</p>}
      {error && <p role="alert">{error}</p>}
      {!!docs?.length && (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () =>
              setAnswer(await api<Answer>(base + "/ask", { question })),
            );
          }}
        >
          <label>
            Question about this project
            <input
              minLength={3}
              maxLength={400}
              required
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                setAnswer(undefined);
              }}
              disabled={busy}
            />
          </label>
          <button disabled={busy}>Find passage</button>
        </form>
      )}
      {answer && (
        <blockquote className="bg-slate-50 p-4 my-4">
          {answer.answer}
          {answer.sources.map((s) => (
            <footer key={s.filename}>
              {s.filename} · v{s.version} · page {s.page}
            </footer>
          ))}
        </blockquote>
      )}
    </section>
  );
}
