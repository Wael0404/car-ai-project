import { describe, expect, it } from "vitest";
import { gearboxKind, makeName, mergeFacets } from "./marketFilters.js";

describe("makeName", () => {
  it("turns upper-case makes into names", () => {
    expect(makeName("RENAULT")).toBe("Renault");
    expect(makeName("MERCEDES-BENZ")).toBe("Mercedes-Benz");
    expect(makeName("ALFA  ROMEO")).toBe("Alfa Romeo");
    expect(makeName("CITROËN")).toBe("Citroën");
  });
  it("keeps short acronyms and names already written well", () => {
    expect(makeName("BMW")).toBe("BMW");
    expect(makeName("KIA")).toBe("KIA");
    expect(makeName("Volkswagen")).toBe("Volkswagen");
  });
});

describe("gearboxKind", () => {
  it("trusts the owner first", () => {
    expect(gearboxKind("manual", "Boîte automatique 6 rapports")).toBe("manual");
    expect(gearboxKind("automatic", null)).toBe("automatic");
  });
  it("reads the research's text", () => {
    expect(gearboxKind(null, "Boîte automatique 6 rapports")).toBe("automatic");
    expect(gearboxKind(null, "CVT")).toBe("automatic");
    expect(gearboxKind(null, "EAT8")).toBe("automatic");
    expect(gearboxKind(null, "Manuelle 5 vitesses")).toBe("manual");
    expect(gearboxKind(null, "BVM5")).toBe("manual");
  });
  it("says nothing when it does not know", () => {
    expect(gearboxKind(null, null)).toBeNull();
    expect(gearboxKind("other", "6 rapports")).toBeNull();
  });
});

describe("mergeFacets", () => {
  it("merges spellings that differ by case, most frequent first", () => {
    expect(
      mergeFacets([
        { value: "Sousse", count: 3 },
        { value: "sousse", count: 1 },
        { value: "Tunis", count: 2 },
        { value: null, count: 5 },
        { value: " ", count: 1 },
      ]),
    ).toEqual([
      { value: "Sousse", count: 4 },
      { value: "Tunis", count: 2 },
    ]);
  });
});
