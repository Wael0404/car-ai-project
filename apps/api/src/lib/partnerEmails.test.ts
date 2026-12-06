import { describe, expect, it } from "vitest";
import { newPartnerEmail, partnerDecisionEmail } from "./partnerEmails.js";

const garage = { name: "Garage <El Amen>", city: "Tunis", address: "10 rue de Marseille", phone: "+21622123456", whatsapp: null, contactName: "Mohamed", offer: "-10 % sur la vidange", services: ["oil", "tyres"] };

describe("partner garage emails", () => {
  it("tells the admin, with a button to the admin website", () => {
    const m = newPartnerEmail(garage, "https://exemple.tn/admin/#/garages");
    expect(m.subject).toBe("Nouveau garage partenaire à valider : Garage <El Amen> (Tunis)");
    expect(m.html).toContain('href="https://exemple.tn/admin/#/garages"');
    expect(m.html).toContain("Garage &lt;El Amen&gt;"); // never raw HTML from the form
    expect(m.html).toContain("Vidange, Pneus");
    expect(m.text).toContain("Accepter ou refuser : https://exemple.tn/admin/#/garages");
  });

  it("works without a public address (no button)", () => {
    const m = newPartnerEmail(garage, null);
    expect(m.html).not.toContain("Accepter ou refuser</a>");
    expect(m.text).toContain("site admin");
  });

  it("tells the garage the answer, with the reason of a refusal", () => {
    expect(partnerDecisionEmail("Garage X", true, null).subject).toContain("partenaire RobiCar ✓");
    const no = partnerDecisionEmail("Garage X", false, "Adresse introuvable");
    expect(no.html).toContain("Adresse introuvable");
    expect(no.text).toContain("Raison : Adresse introuvable");
  });
});
