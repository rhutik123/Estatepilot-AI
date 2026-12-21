export async function api<T>(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const res = await fetch("/api/v1/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-EstatePilot": "1" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    if (res.status === 401 && path !== "login")
      window.dispatchEvent(new Event("expired"));
    const detail = (await res.json().catch(() => ({}))).detail;
    throw Error(
      typeof detail === "string"
        ? detail
        : (detail?.[0]?.msg ?? "Request failed. Check the API connection."),
    );
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
export type Profile = { id: string; username: string; role: string };
export type Row = Record<string, string>;
export const pretty = (s: string) =>
  s.replaceAll("_", " ").replace(/^./, (v) => v.toUpperCase());
export const money = (value: string) =>
  value
    ? new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(Number(value))
    : "—";
export const date = (s: string) =>
  s
    ? new Date(s).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "—";
export async function all(path: string) {
  const rows: Row[] = [];
  for (let offset = 0; ; offset += 100) {
    const batch = await api<Row[]>(path + "?limit=100&offset=" + offset);
    rows.push(...batch);
    if (batch.length < 100) return rows;
  }
}
