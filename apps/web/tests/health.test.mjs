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
