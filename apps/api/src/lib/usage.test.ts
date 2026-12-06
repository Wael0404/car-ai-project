import { describe, expect, it } from "vitest";
import { asOwner, currentOwner, usageOwner } from "./usage.js";

describe("usage owner", () => {
  it("is known in every async step of a job, and nowhere else", async () => {
    expect(currentOwner()).toBeNull();
    const seen = await asOwner("u1", async () => {
      await new Promise((r) => setTimeout(r, 5));
      return Promise.all([Promise.resolve().then(() => currentOwner()), new Promise((r) => setImmediate(() => r(currentOwner())))]);
    });
    expect(seen).toEqual(["u1", "u1"]);
    expect(currentOwner()).toBeNull();
  });

  it("is filled in after the session is checked (a request's slot)", async () => {
    const slot = { userId: null as string | null };
    const later = await usageOwner.run(slot, async () => {
      const before = currentOwner();
      await Promise.resolve();
      slot.userId = "u2"; // what app.authenticate does
      await new Promise((r) => setTimeout(r, 1));
      return [before, currentOwner()];
    });
    expect(later).toEqual([null, "u2"]);
  });
});

describe("usage owner in a Fastify request", () => {
  it("reaches the route handler and what it awaits", async () => {
    const { default: Fastify } = await import("fastify");
    const app = Fastify();
    app.addHook("onRequest", (_req, _reply, done) => usageOwner.run({ userId: null }, done));
    const auth = async (req: { headers: Record<string, unknown> }) => {
      await new Promise((r) => setTimeout(r, 1)); // like jwtVerify
      const slot = usageOwner.getStore();
      if (slot) slot.userId = String(req.headers["x-user"]);
    };
    app.get("/who", { onRequest: auth }, async () => {
      await new Promise((r) => setTimeout(r, 1));
      return { owner: currentOwner() };
    });
    const a = await app.inject({ method: "GET", url: "/who", headers: { "x-user": "u3" } });
    const b = await app.inject({ method: "GET", url: "/who", headers: { "x-user": "u4" } });
    expect(a.json()).toEqual({ owner: "u3" });
    expect(b.json()).toEqual({ owner: "u4" });
    await app.close();
  });
});

describe("client address behind one proxy", () => {
  it("is the address the proxy saw, not one the client wrote", async () => {
    const { default: Fastify } = await import("fastify");
    const app = Fastify({ trustProxy: (_addr: string, hop: number) => hop < 1 });
    app.get("/ip", async (req) => ({ ip: req.ip }));
    // The client wrote 6.6.6.6; the proxy (ngrok) appended the real one.
    const r = await app.inject({ method: "GET", url: "/ip", headers: { "x-forwarded-for": "6.6.6.6, 197.7.84.104" } });
    expect(r.json()).toEqual({ ip: "197.7.84.104" });
    await app.close();
  });
});
