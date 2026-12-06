import { describe, expect, it } from "vitest";
import { extractOffers, offersText, parseTnd } from "./shopSearch.js";

describe("shop search", () => {
  it("reads Tunisian prices (millimes after the comma)", () => {
    expect(parseTnd("12,500")).toBe(12.5);
    expect(parseTnd("35,000")).toBe(35);
    expect(parseTnd("12,00")).toBe(12);
    expect(parseTnd("1.250,000")).toBe(1250);
    expect(parseTnd("1 250,000")).toBe(1250);
    expect(parseTnd("85")).toBe(85);
    expect(parseTnd("abc")).toBeNull();
  });

  it("takes title, price and link from a PrestaShop search page", () => {
    const html = `<div><article class="product-miniature js-product-miniature" data-id-product="1">
      <h3 class="h3 product-title"><a href="https://www.karhabtk.tn/x/928-filtre.html" title="FILTRE A HUILE CLIO SYMBOL EXPRESS">FILTRE A HUILE CLIO...</a></h3>
      <span class="price" aria-label="Prix">12,00&nbsp;TND</span></article>
      <article class="product-miniature js-product-miniature"><h3 class="h3 product-title"><a href="https://www.karhabtk.tn/y/2.html">Huile 5W30 5L</a></h3><span class="price">95,500 TND</span></article></div>`;
    const offers = extractOffers(html, "karhabtk.tn");
    expect(offers).toEqual([
      { shop: "karhabtk.tn", title: "FILTRE A HUILE CLIO SYMBOL EXPRESS", priceTnd: 12, url: "https://www.karhabtk.tn/x/928-filtre.html" },
      { shop: "karhabtk.tn", title: "Huile 5W30 5L", priceTnd: 95.5, url: "https://www.karhabtk.tn/y/2.html" },
    ]);
    expect(offersText(offers)).toContain("12 DT — https://www.karhabtk.tn/x/928-filtre.html");
  });

  it("says so when nothing was found", () => {
    expect(offersText([])).toMatch(/Aucun produit/);
  });
});
