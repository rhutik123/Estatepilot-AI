import test from "node:test";
import assert from "node:assert/strict";
import { checkHealth } from "../src/health.ts";

test("require a healthy EstatePilot response", async () => {
  const body = { status: "ok", service: "estatepilot-api" };
  assert.equal(await checkHealth(async () => Response.json(body)), true);
  for (const response of [
    Response.json(body, { status: 503 }),
    Response.json({ status: "ok" }),
    new Response("bad"),
  ]) {
    assert.equal(await checkHealth(async () => response), false);
  }
  assert.equal(
    await checkHealth(async () => {
      throw Error();
    }),
    false,
  );
});
import { metrics } from "../src/metrics.ts";
test("closed leads do not inflate overdue follow-ups", () => {
  const rows = ["won", "lost", "new", "qualified"].map((stage) => ({
    stage,
    next_followup: "2030-01-01T10:00:00",
  }));
  const result = metrics(rows, new Date("2030-01-01T11:00:00"));
  assert.equal(result.Overdue, 2);
  assert.equal(result.Conversion, "25.0%");
  assert.equal(metrics([]).Conversion, "—");
});
