import { describe, expect, it } from "vitest";
import { LOGO_CID, loginEmail } from "./loginEmail.js";

describe("loginEmail", () => {
  it("puts the code in the subject, the text and the designed HTML", () => {
    const m = loginEmail("123456");
    expect(m.subject).toBe("Votre code de connexion : 123456");
    expect(m.text).toContain("123456");
    expect(m.text).toContain("10 minutes");
    expect(m.html).toContain(">123456</span>");
    expect(m.html).toContain(`cid:${LOGO_CID}`);
  });

  it("never lets the code inject HTML", () => {
    expect(loginEmail("<b>1</b>").html).toContain("&lt;b&gt;1&lt;/b&gt;");
  });
});
