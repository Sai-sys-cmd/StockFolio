import test from "node:test";
import assert from "node:assert/strict";
import { getHolidays, getMarketStatus } from "./marketHours.js";

const at = (iso) => getMarketStatus(new Date(iso));

test("holidays match the official nyse calendar", () => {
  assert.deepEqual(getHolidays(2026), [
    "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25",
    "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  ]);
  assert.deepEqual(getHolidays(2027), [
    "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31",
    "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
  ]);
});

test("new years on a saturday is not observed", () => {
  assert.equal(getHolidays(2028).length, 9);
  assert.equal(at("2027-12-31T15:00:00Z").isOpen, true);
});

test("opens at 9:30 and closes at 4 eastern, winter and summer", () => {
  assert.equal(at("2026-01-06T14:29:00Z").isOpen, false);
  assert.equal(at("2026-01-06T14:30:00Z").isOpen, true);
  assert.equal(at("2026-01-06T20:59:00Z").isOpen, true);
  assert.equal(at("2026-01-06T21:00:00Z").isOpen, false);
  assert.equal(at("2026-07-07T13:30:00Z").isOpen, true);
  assert.equal(at("2026-07-07T20:00:00Z").isOpen, false);
});

test("closes at 1pm on short days", () => {
  assert.equal(at("2026-11-27T17:59:00Z").isOpen, true);
  assert.equal(at("2026-11-27T18:00:00Z").isOpen, false);
  assert.equal(at("2026-12-24T18:00:00Z").isOpen, false);
});

test("next open skips weekends and holidays", () => {
  assert.equal(at("2026-12-24T22:00:00Z").nextOpen, "Monday, December 28 at 9:30 AM ET");
  assert.equal(at("2026-12-31T22:00:00Z").nextOpen, "Monday, January 4 at 9:30 AM ET");
});

test("just after midnight still counts as today", () => {
  assert.equal(at("2026-01-06T05:10:00Z").nextOpen, "Tuesday, January 6 at 9:30 AM ET");
});
