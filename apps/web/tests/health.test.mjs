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

import { dayRange } from "../src/metrics.ts";
test("day bounds are local midnights across a year boundary", () => {
  const params = dayRange(new Date(2030, 11, 31, 18));
  assert.equal(params.get("start"), new Date(2030, 11, 31).toISOString());
  assert.equal(params.get("end"), new Date(2031, 0, 1).toISOString());
});

import { reportRange } from "../src/metrics.ts";
test("reports use inclusive calendar dates across leap years and month boundaries", () => {
  const now = new Date(2024, 2, 31, 23, 59);
  assert.deepEqual(reportRange("last", now), {
    start: "2024-02-01",
    through: "2024-02-29",
  });
  assert.deepEqual(reportRange("year", now), {
    start: "2023-04-01",
    through: "2024-03-31",
  });
  assert.deepEqual(reportRange("week", new Date(2025, 0, 2)), {
    start: "2024-12-27",
    through: "2025-01-02",
  });
  assert.deepEqual(reportRange("last", new Date(2025, 0, 31)), {
    start: "2024-12-01",
    through: "2024-12-31",
  });
});
