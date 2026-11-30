const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  selectRollingWindow,
  generateICalFile,
} = require("../src/reservations-to-ical");

const NOW = new Date("2027-01-02T12:00:00Z");

function reservation(id, arrival, departure, extra = {}) {
  return {
    id,
    arrivalTime: arrival,
    departureTime: departure,
    status: "Confirmed",
    contact: { name: `Guest ${id}` },
    ...extra,
  };
}

test("a stay present in two year files appears once", () => {
  const crossing = reservation(1, "2026-12-20T23:00:00Z", "2027-01-04T18:00:00Z");
  const byYear = { 2026: [crossing], 2027: [crossing] };

  const result = selectRollingWindow(byYear, NOW);

  assert.deepEqual(result.map((r) => r.id), [1]);
});

test("the newer year file wins when the same stay differs", () => {
  const frozen = reservation(1, "2026-12-20T23:00:00Z", "2027-01-04T18:00:00Z");
  const fresh = reservation(1, "2026-12-20T23:00:00Z", "2027-01-02T18:00:00Z");
  const byYear = { 2026: [frozen], 2027: [fresh] };

  const [result] = selectRollingWindow(byYear, NOW);

  assert.equal(result.departureTime, fresh.departureTime);
});

test("stays that ended before the lookback window are excluded", () => {
  const old = reservation(1, "2026-08-01T23:00:00Z", "2026-08-05T18:00:00Z");
  const recent = reservation(2, "2026-11-01T23:00:00Z", "2026-11-05T18:00:00Z");
  const future = reservation(3, "2027-05-27T22:00:00Z", "2027-05-31T17:00:00Z");
  const byYear = { 2026: [old, recent], 2027: [future] };

  const result = selectRollingWindow(byYear, NOW);

  assert.deepEqual(result.map((r) => r.id), [2, 3]);
});

test("results are ordered by arrival", () => {
  const later = reservation(1, "2027-05-27T22:00:00Z", "2027-05-31T17:00:00Z");
  const sooner = reservation(2, "2027-02-01T23:00:00Z", "2027-02-03T18:00:00Z");

  const result = selectRollingWindow({ 2027: [later, sooner] }, NOW);

  assert.deepEqual(result.map((r) => r.id), [2, 1]);
});

test("the calendar is named and has one event per reservation", async () => {
  const reservations = [
    reservation(1, "2027-02-01T23:00:00Z", "2027-02-03T18:00:00Z"),
    reservation(2, "2027-05-27T22:00:00Z", "2027-05-31T17:00:00Z"),
  ];

  const ics = await generateICalFile(reservations, "Reservations");

  assert.match(ics, /X-WR-CALNAME:Reservations\r?\n/);
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2);
});
