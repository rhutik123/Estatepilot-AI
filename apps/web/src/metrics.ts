export function dayRange(now: Date) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  return new URLSearchParams({
    start: start.toISOString(),
    end: end.toISOString(),
  });
}

export function localDate(value: Date) {
  const two = (n: number) => String(n).padStart(2, "0");
  return [
    value.getFullYear(),
    two(value.getMonth() + 1),
    two(value.getDate()),
  ].join("-");
}
export function reportRange(preset: string, now: Date) {
  const year = now.getFullYear(),
    month = now.getMonth();
  const start = new Date(year, month, now.getDate());
  let end = now;
  if (preset === "month") start.setDate(1);
  if (preset === "last") {
    start.setDate(1);
    start.setMonth(month - 1);
    end = new Date(year, month, 0);
  }
  if (preset === "week") start.setDate(start.getDate() - 6);
  if (preset === "30") start.setDate(start.getDate() - 29);
  if (preset === "year") {
    start.setDate(1);
    start.setMonth(month - 11);
  }
  return { start: localDate(start), through: localDate(end) };
}
