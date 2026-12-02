import { describe, expect, it } from "vitest";
import { normalizePhone } from "./phone.js";

describe("normalizePhone", () => {
  it("accepts the usual ways of writing a Tunisian number", () => {
    expect(normalizePhone("22 123 456")).toBe("+21622123456");
    expect(normalizePhone("+216 98.765.432")).toBe("+21698765432");
    expect(normalizePhone("0021655123456")).toBe("+21655123456");
    expect(normalizePhone("71-234-567")).toBe("+21671234567");
  });
  it("refuses numbers that cannot be Tunisian", () => {
    expect(normalizePhone("1234567")).toBeNull(); // 7 digits
    expect(normalizePhone("12345678")).toBeNull(); // starts with 1
    expect(normalizePhone("+33612345678")).toBeNull(); // French
    expect(normalizePhone("22 123 4567")).toBeNull(); // 9 digits
    expect(normalizePhone("appelez-moi")).toBeNull();
  });
});
