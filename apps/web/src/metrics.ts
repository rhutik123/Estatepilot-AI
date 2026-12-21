export function metrics(rows: Record<string, string>[], now = new Date()) {
  const active = rows.filter((r) => !["won", "lost"].includes(r.stage));
  const due = active
    .filter((r) => r.next_followup)
    .map((r) => new Date(r.next_followup));
  const stage = (s: string) => rows.filter((r) => r.stage === s).length;
  return {
    "Total leads": rows.length,
    New: stage("new"),
    Qualified: stage("qualified"),
    Active: active.length,
    "Due today": due.filter((d) => d.toDateString() === now.toDateString())
      .length,
    Overdue: due.filter((d) => d < now).length,
    Won: stage("won"),
    Conversion: rows.length
      ? ((100 * stage("won")) / rows.length).toFixed(1) + "%"
      : "—",
  };
}
