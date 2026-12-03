import { describe, expect, it } from "vitest";
import { computeConsumption, estimateNorm, judge, saneNorm, type FuelPoint } from "./consumption.js";

const p = (date: string, odometerKm: number, liters: number): FuelPoint => ({ date: new Date(date), odometerKm, liters });

describe("computeConsumption", () => {
  it("needs two check-ins and enough distance", () => {
    expect(computeConsumption([]).missing).toBe("no_entries");
    expect(computeConsumption([p("2026-11-01", 100000, 0)]).missing).toBe("need_second");
    expect(computeConsumption([p("2026-11-01", 100000, 0), p("2026-11-08", 100050, 10)]).missing).toBe("too_few_km");
    expect(computeConsumption([p("2026-11-01", 100000, 0), p("2026-11-08", 100400, 0)]).missing).toBe("no_fuel");
  });

  it("averages the fuel put in after the first check-in over the distance", () => {
    const c = computeConsumption([p("2026-11-01", 100000, 20), p("2026-11-08", 100300, 18), p("2026-11-15", 100600, 21)]);
    // 18 + 21 liters for 600 km (the first fill-up is before the window)
    expect(c.avgL100).toBe(6.5);
    expect(c.km).toBe(600);
    expect(c.liters).toBe(39);
    expect(c.days).toBe(14);
    expect(c.periods.map((x) => x.l100)).toEqual([6, 7]);
  });

  it("keeps only the last 8 intervals", () => {
    const pts = Array.from({ length: 12 }, (_, i) => p(`2026-0${1 + Math.floor(i / 4)}-${String(1 + (i % 4) * 7).padStart(2, "0")}`, 100000 + i * 200, i < 3 ? 40 : 12));
    const c = computeConsumption(pts);
    // the big early fill-ups are out of the window: 8 x 12 L over 1600 km
    expect(c.avgL100).toBe(6);
    expect(c.km).toBe(1600);
  });

  it("orders check-ins by mileage", () => {
    const c = computeConsumption([p("2026-11-15", 100600, 21), p("2026-11-01", 100000, 20), p("2026-11-08", 100300, 18)]);
    expect(c.avgL100).toBe(6.5);
  });
});

describe("estimateNorm", () => {
  it("gives a plausible range for small petrol and diesel cars", () => {
    const panda = estimateNorm({ displacementL: 1.2, powerHp: 69, bodyType: "hatchback", modelYear: 2012, transmission: "manual" }, "Essence")!;
    expect(panda.lowL100).toBeGreaterThan(4.5);
    expect(panda.highL100).toBeLessThan(8.5);
    const clio = estimateNorm({ displacementL: 1.5, powerHp: 90, bodyType: "hatchback", modelYear: 2016, transmission: "manual" }, "Diesel")!;
    expect(clio.highL100).toBeLessThan(panda.highL100);
    expect(clio.source).toBe("estimate");
  });

  it("is higher for big SUVs and nothing for electric cars", () => {
    const suv = estimateNorm({ displacementL: 2.5, powerHp: 180, bodyType: "suv", modelYear: 2019, transmission: "automatic" }, "Essence")!;
    expect(suv.lowL100).toBeGreaterThan(8);
    expect(estimateNorm({ displacementL: null, powerHp: null, bodyType: null, modelYear: null, transmission: null }, "Électrique")).toBeNull();
  });
});

describe("judge", () => {
  const norm = { lowL100: 5.5, highL100: 7, officialL100: 5.2, source: "ai" as const };
  it("places the measured value against the normal range", () => {
    expect(judge(6.2, norm)).toBe("normal");
    expect(judge(5, norm)).toBe("economical");
    expect(judge(7.8, norm)).toBe("slightly_high");
    expect(judge(9.5, norm)).toBe("high");
    expect(judge(2.5, norm)).toBe("check_entries");
    expect(judge(45, norm)).toBe("check_entries");
  });

  it("refuses absurd AI ranges", () => {
    expect(saneNorm({ lowL100: 5, highL100: 7, officialL100: 5.5 })).toBe(true);
    expect(saneNorm({ lowL100: 7, highL100: 5, officialL100: null })).toBe(false);
    expect(saneNorm({ lowL100: 1, highL100: 50, officialL100: null })).toBe(false);
  });
});
