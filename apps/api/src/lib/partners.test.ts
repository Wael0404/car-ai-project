import { describe, expect, it } from "vitest";
import { byDistance, couponCode, normalizeCoupon, tunisDay } from "./partners.js";

describe("partner garages", () => {
  it("gives each owner a stable coupon per garage", () => {
    const a = couponCode("u1", "g1");
    expect(a).toMatch(/^ROBI-[A-HJ-NP-Z2-9]{6}$/);
    expect(couponCode("u1", "g1")).toBe(a);
    expect(couponCode("u2", "g1")).not.toBe(a);
    expect(couponCode("u1", "g2")).not.toBe(a);
  });

  it("reads a coupon however the garage typed it", () => {
    expect(normalizeCoupon("robi 7k3q9p")).toBe("ROBI-7K3Q9P");
    expect(normalizeCoupon("ROBI-7K3Q9P")).toBe("ROBI-7K3Q9P");
    expect(normalizeCoupon("7k3q9p")).toBe("ROBI-7K3Q9P");
  });

  it("puts the nearest first, the garages without a position last", () => {
    const list = byDistance(
      [
        { name: "B sans position", lat: null, lon: null },
        { name: "Loin", lat: 36.9, lon: 10.2 },
        { name: "Près", lat: 36.81, lon: 10.18 },
        { name: "A sans position", lat: null, lon: null },
      ],
      36.8,
      10.18,
    );
    expect(list.map((g) => g.name)).toEqual(["Près", "Loin", "A sans position", "B sans position"]);
    expect(list[0]!.distanceKm).toBeCloseTo(1.1, 0);
  });

  it("dates leads in Tunis time", () => {
    expect(tunisDay(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-06");
  });
});
