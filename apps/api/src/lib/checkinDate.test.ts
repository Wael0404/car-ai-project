import { describe, expect, it } from "vitest";
import { checkinDate } from "./checkinDate.js";

const now = new Date("2026-12-10T12:00:00.000Z");
const day = 86_400_000;

describe("checkinDate", () => {
  it("dates a check-in sent now, or without a typing date, now", () => {
    expect(checkinDate(undefined, null, now)).toEqual(now);
    expect(checkinDate(now.toISOString(), null, now)).toEqual(now);
  });

  it("keeps the typing date of a check-in sent a few days later", () => {
    const typed = new Date(now.getTime() - 3 * day);
    expect(checkinDate(typed.toISOString(), new Date(now.getTime() - 10 * day), now)).toEqual(typed);
  });

  it("refuses dates in the future, older than a month, or before the previous check-in", () => {
    expect(checkinDate(new Date(now.getTime() + day).toISOString(), null, now)).toEqual(now);
    expect(checkinDate(new Date(now.getTime() - 40 * day).toISOString(), null, now)).toEqual(now);
    expect(checkinDate(new Date(now.getTime() - 5 * day).toISOString(), new Date(now.getTime() - 2 * day), now)).toEqual(now);
    expect(checkinDate("not a date", null, now)).toEqual(now);
  });

  it("brings a phone clock a little ahead back to now", () => {
    expect(checkinDate(new Date(now.getTime() + 60_000).toISOString(), null, now)).toEqual(now);
  });
});
