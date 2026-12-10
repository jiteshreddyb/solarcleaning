// Reproduce the economic comparison using the same hourly engine as the site.
import { readFileSync } from "node:fs";
import { defaults, replay } from "../public/model.mjs";

const data = JSON.parse(readFileSync(new URL("../public/assets/dubai-2025.json", import.meta.url)));
function totals(settings, source) {
  const days = replay(data, settings, source).records.filter(day => day.actualKwh !== null);
  return days.reduce((sum, day) => ({
    energy: sum.energy + day.actualKwh,
    washes: sum.washes + day.washCount,
    spend: sum.spend + day.washSpend,
  }), { energy: 0, washes: 0, spend: 0 });
}

if (data.rows.some(row => row[4] !== 0)) throw new Error("Rain-only control requires an unwashed reference history.");
const control = totals(defaults, "farm");
const cases = [
  ["Rain only", control],
  ["HSU", totals(defaults, "reference")],
  ...[75, 80, 85].map(threshold => [
    "DC-HSU RH " + threshold + "%",
    totals({ ...defaults, dewCementation: true, dewRhThreshold: threshold }, "reference"),
  ]),
];
console.log("policy,washes,annual_ac_kwh,wash_spend_aed,net_vs_rain_only_aed");
for (const [name, result] of cases) {
  const net = (result.energy - control.energy) * defaults.tariff - result.spend;
  console.log([name, result.washes, result.energy.toFixed(2), result.spend.toFixed(2), net.toFixed(2)].join(","));
}

// Score both fixed calendars under identical physical assumptions in each column.
console.log("\ncalendar,scoring_model,net_vs_rain_only_aed");
for (const policyDew of [false, true]) {
  const policy = { ...defaults, dewCementation: policyDew };
  const schedule = replay(data, policy).records;
  const rows = data.rows.map((row, hour) => {
    const copy = [...row];
    copy[4] = Number(hour % 24 === 0 && schedule[Math.floor(hour / 24)].washed);
    return copy;
  });
  for (const scoringDew of [false, true]) {
    const settings = { ...defaults, dewCementation: scoringDew };
    const days = replay({ ...data, rows }, settings, "farm").records;
    const net = days.reduce((value, day) =>
      value + (day.actualKwh ?? 0) * settings.tariff - day.washSpend, 0) - control.energy * settings.tariff;
    console.log([policyDew ? "DC-HSU" : "HSU", scoringDew ? "DC-HSU" : "HSU", net.toFixed(2)].join(","));
  }
}
