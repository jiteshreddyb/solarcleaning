import test from "node:test";
import assert from "node:assert/strict";
import { defaults, replay } from "../public/model.mjs";

const settings = { ...defaults, initialMass: 1, dewCementation: true };
function recordAtIssue(rh, finalHour = {}) {
  const rows = Array.from({ length: 168 }, () => [100, 0, 0, 0, 0, 0]);
  rows[167] = [100, 0, 0, finalHour.rain ?? 0, 0, rh];
  return replay({ start: "2025-01-01T00:00:00Z", rows }, settings, "farm").records.at(-1);
}

test("humidity threshold is inclusive, ramps with excess humidity, and effective rain resets both states", () => {
  assert.equal(recordAtIssue(79.9).cementation, 0);
  const atThreshold = recordAtIssue(80);
  assert.equal(atThreshold.cementation, 0.003);
  assert.equal(atThreshold.dewHours7d, 1);
  const saturated = recordAtIssue(100);
  assert.equal(saturated.cementation, 0.012);
  assert.equal(saturated.effectiveWashCost, settings.washCost * (1 + 0.25 * 0.012));
  assert.equal(saturated.effectiveWashRemoval, 100 * (1 - 0.15 * 0.012));
  const rain = recordAtIssue(100, { rain: 3 });
  assert.equal(rain.mass, 0);
  assert.equal(rain.cementation, 0);
});
