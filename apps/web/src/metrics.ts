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
