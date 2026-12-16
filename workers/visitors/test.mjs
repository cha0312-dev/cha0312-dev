// Local checks for the visitors Worker (no Cloudflare account needed).
// Run: node workers/visitors/test.mjs
import assert from "node:assert/strict";
import worker, { addDays, computeStats, fmtWeek, mondayOf, renderCard } from "./src/index.js";

// ---------- date helpers ----------
assert.equal(mondayOf("2026-12-16"), "2026-12-14"); // Wednesday -> Monday
assert.equal(mondayOf("2026-12-14"), "2026-12-14"); // Monday -> itself
assert.equal(mondayOf("2026-12-20"), "2026-12-14"); // Sunday -> Monday of same week
assert.equal(addDays("2026-12-31", 1), "2027-01-01");
assert.equal(fmtWeek("2026-12-14"), "DEC 14 – 20");
assert.equal(fmtWeek("2026-11-30"), "NOV 30 – DEC 6");
assert.equal(fmtWeek("2026-12-28"), "DEC 28, 2026 – JAN 3, 2027");

// ---------- stats math ----------
const nowMs = Date.UTC(2026, 11, 16, 10, 0, 0); // 2026-12-16 18:00 at UTC+8
const rows = [
  { day: "2026-11-30", count: 7 },
  { day: "2026-12-10", count: 4 },
  { day: "2026-12-14", count: 2 },
  { day: "2026-12-15", count: 3 },
  { day: "2026-12-16", count: 5 },
];
const s = computeStats(rows, nowMs, 8);
assert.equal(s.today, "2026-12-16");
assert.equal(s.weekStart, "2026-12-14");
assert.equal(s.total, 21);
assert.equal(s.todayCount, 5);
assert.equal(s.weekCount, 10);
assert.equal(s.monthCount, 14);
assert.equal(s.since, "2026-11-30");
assert.deepEqual(s.bestDay, { day: "2026-11-30", count: 7 });
assert.deepEqual(s.bestWeek, { start: "2026-12-14", count: 10 });
assert.deepEqual(s.bestMonth, { month: "2026-12", count: 14 });
assert.equal(s.recent.length, 14);
assert.deepEqual(s.recent[12], { day: "2026-12-15", count: 3 });
assert.deepEqual(s.recent[13], { day: "2026-12-16", count: 5 });
assert.equal(s.recent[0].count, 0);
// Timezone edge: 2026-12-16 16:30 UTC is already 2026-12-17 00:30 at UTC+8.
assert.equal(computeStats([], Date.UTC(2026, 11, 16, 16, 30), 8).today, "2026-12-17");
assert.equal(computeStats([], Date.UTC(2026, 11, 16, 16, 30), 0).today, "2026-12-16");

// ---------- card SVG ----------
const svg = renderCard(s);
assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
assert.ok(svg.includes("VISITORS") && svg.includes("README VIEWS") && svg.includes(">21<"));
assert.ok(svg.includes("ALL TIME · SINCE NOV 30, 2026"));
assert.ok(svg.includes("BEST DAY") && svg.includes("NOV 30, 2026"));
assert.ok(svg.includes("DEC 14 – 20"));
assert.ok(svg.includes("LAST 14 DAYS") && svg.includes("PEAK 5") && svg.includes("sparkline") && svg.includes("LIVE"));
assert.ok(!svg.includes("NaN") && !svg.includes("undefined"));

// ---------- Worker routes with an in-memory D1 stand-in ----------
class FakeDB {
  constructor() { this.rows = new Map(); this.created = false; }
  prepare(sql) {
    const db = this;
    const stmt = {
      _day: null,
      bind(day) { this._day = day; return this; },
      async run() {
        if (sql.startsWith("CREATE TABLE")) { db.created = true; return { success: true }; }
        if (sql.startsWith("INSERT INTO visits")) {
          if (!db.created) throw new Error("D1_ERROR: no such table: visits");
          db.rows.set(this._day, (db.rows.get(this._day) || 0) + 1);
          return { success: true };
        }
        throw new Error("unexpected run: " + sql);
      },
      async all() {
        if (!db.created) throw new Error("D1_ERROR: no such table: visits");
        const results = [...db.rows.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, count]) => ({ day, count }));
        return { success: true, results };
      },
    };
    return stmt;
  }
}
const env = { DB: new FakeDB(), TZ_OFFSET_HOURS: "8" };
const call = async (path, method = "GET") => {
  const res = await worker.fetch(new Request("https://visitors.example" + path, { method }), env);
  return { res, body: await res.text() };
};

// fresh database: /stats and ?nohit=1 work before any hit (create the table, return zeros)
{
  const freshEnv = { DB: new FakeDB(), TZ_OFFSET_HOURS: "8" };
  const statsRes = await worker.fetch(new Request("https://visitors.example/stats"), freshEnv);
  assert.equal(statsRes.status, 200);
  assert.equal((await statsRes.json()).total, 0);
  const previewRes = await worker.fetch(new Request("https://visitors.example/views.svg?nohit=1"), freshEnv);
  assert.equal(previewRes.status, 200);
  assert.ok((await previewRes.text()).includes("VISITORS"));
  assert.equal(freshEnv.DB.rows.size, 0); // still no views recorded
}

// first GET creates the table automatically, counts 1, returns the SVG card with no-store headers
let r = await call("/views.svg");
assert.equal(r.res.status, 200);
assert.equal(r.res.headers.get("content-type"), "image/svg+xml; charset=utf-8");
assert.match(r.res.headers.get("cache-control"), /no-store/);
assert.ok(r.body.includes("VISITORS") && r.body.includes(">1<"));
assert.equal(env.DB.rows.size, 1);

// second GET increments to 2
r = await call("/views.svg");
assert.equal(r.res.status, 200);
assert.ok(r.body.includes(">2<"));

// nohit=1 renders without counting
r = await call("/views.svg?nohit=1");
assert.equal(r.res.status, 200);
const stats0 = JSON.parse((await call("/stats")).body);
assert.equal(stats0.total, 2);
assert.equal(stats0.today, 2);
assert.equal(stats0.thisWeek, 2);
assert.equal(stats0.thisMonth, 2);
assert.equal(stats0.bestDay.count, 2);

// HEAD does not count
r = await call("/views.svg", "HEAD");
assert.equal(r.res.status, 200);
assert.equal(r.body, "");
assert.equal(JSON.parse((await call("/stats")).body).total, 2);

// display card (/card.svg) never counts, even without ?nohit=1
r = await call("/card.svg");
assert.equal(r.res.status, 200);
assert.ok(r.body.includes("VISITORS"));
assert.equal(JSON.parse((await call("/stats")).body).total, 2);

// tracking pixel (/hit.gif) counts one view and returns a GIF
r = await call("/hit.gif");
assert.equal(r.res.status, 200);
assert.equal(r.res.headers.get("content-type"), "image/gif");
assert.match(r.res.headers.get("cache-control"), /no-store/);
assert.equal(JSON.parse((await call("/stats")).body).total, 3);
r = await call("/hit.gif", "HEAD");
assert.equal(r.res.status, 200);
assert.equal(JSON.parse((await call("/stats")).body).total, 3);

// unknown path -> 404, wrong method -> 405, missing binding -> 500
assert.equal((await call("/")).res.status, 404);
assert.equal((await call("/views.svg", "POST")).res.status, 405);
assert.equal((await worker.fetch(new Request("https://visitors.example/views.svg"), {})).status, 500);
assert.equal((await call("/views.svg", "OPTIONS")).res.status, 204);

console.log("visitors worker: all checks passed");
