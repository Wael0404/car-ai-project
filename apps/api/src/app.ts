import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { ZodError } from "zod";
import { config, isProd } from "./config.js";
import { prisma } from "./lib/db.js";
import { MODELS_DIR, SERVE_MODELS_LOCALLY } from "./lib/model3d.js";
import { redis } from "./lib/redis.js";
import { usageOwner } from "./lib/usage.js";
import { authRoutes } from "./routes/auth.js";
import { catalogRoutes } from "./routes/catalog.js";
import { creditRoutes } from "./routes/credits.js";
import { garageRoutes } from "./routes/garages.js";
import { listingRoutes } from "./routes/listings.js";
import { fuelRoutes } from "./routes/fuel.js";
import { partnerRoutes } from "./routes/partners.js";
import { adminRoutes } from "./routes/admin.js";
import { adminDataRoutes } from "./routes/adminData.js";
import { vehicleRoutes } from "./routes/vehicles.js";

/** The admin website's files (apps/api/admin-web), next to src/ and dist/. */
const ADMIN_WEB_DIR = fileURLToPath(new URL("../admin-web/", import.meta.url));
const ADMIN_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string };
    user: { sub: string };
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

/** pino-pretty is a dev dependency: the Docker image has no copy, even in development mode. */
const prettyLogs = (() => {
  if (isProd) return false;
  try {
    createRequire(import.meta.url).resolve("pino-pretty");
    return true;
  } catch {
    return false;
  }
})();

export async function buildApp() {
  const app = Fastify({
    logger: {
      level: isProd ? "info" : "debug",
      redact: ["req.headers.authorization", "body.refreshToken", "body.code"],
      ...(prettyLogs ? { transport: { target: "pino-pretty" } } : {}),
    },
    // The client's address as the last trusted proxy saw it (never one the client wrote).
    trustProxy: (_addr: string, hop: number) => hop < config.TRUST_PROXY_HOPS,
    bodyLimit: 16 * 1024,
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: config.CORS_ORIGINS ? config.CORS_ORIGINS.split(",").map((o) => o.trim()) : false,
  });
  // Shared counters in Redis, so limits hold across all API instances.
  // Counted per signed-in account (many phones share one address behind a
  // mobile operator), per address otherwise.
  await app.register(rateLimit, {
    global: true,
    max: 120,
    timeWindow: "1 minute",
    redis,
    keyGenerator: (req) => {
      const auth = req.headers.authorization;
      if (auth?.startsWith("Bearer ")) {
        try {
          const { sub } = app.jwt.verify<{ sub: string }>(auth.slice(7));
          if (sub) return `user:${sub}`;
        } catch {
          // Not a valid session: counted by address.
        }
      }
      return `ip:${req.ip}`;
    },
  });
  await app.register(jwt, { secret: config.JWT_SECRET });

  // Each request gets its own "whose work is this" slot, filled once the
  // session is checked: Claude costs during the request (and the jobs it
  // queues) go on that owner's account (lib/usage.ts).
  app.addHook("onRequest", (_req, _reply, done) => usageOwner.run({ userId: null }, done));

  app.decorate("authenticate", async (req: FastifyRequest, reply: FastifyReply) => {
    try {
      await req.jwtVerify();
      const slot = usageOwner.getStore();
      if (slot) slot.userId = req.user.sub;
    } catch {
      await reply.code(401).send({ error: "Non authentifié." });
    }
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: "Requête invalide.", details: err.issues });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) req.log.error(err);
    return reply.code(status).send({ error: status >= 500 ? "Erreur interne." : (err as Error).message });
  });

  // Liveness/readiness for the load balancer.
  app.get("/health", { config: { rateLimit: false } }, async () => {
    await prisma.$queryRaw`SELECT 1`;
    await redis.ping();
    return { ok: true };
  });

  // Development only: serve 3D models from apps/api/models (production uses a CDN).
  if (SERVE_MODELS_LOCALLY) {
    await app.register(fastifyStatic, {
      root: MODELS_DIR,
      prefix: "/models/",
      maxAge: "7d",
      immutable: true,
    });
  }

  await app.register(authRoutes, { prefix: "/v1" });
  await app.register(vehicleRoutes, { prefix: "/v1" });
  await app.register(garageRoutes, { prefix: "/v1" });
  await app.register(catalogRoutes, { prefix: "/v1" });
  await app.register(creditRoutes, { prefix: "/v1" });
  await app.register(listingRoutes, { prefix: "/v1" });
  await app.register(fuelRoutes, { prefix: "/v1" });
  await app.register(partnerRoutes, { prefix: "/v1" });
  await app.register(adminRoutes, { prefix: "/v1" });
  await app.register(adminDataRoutes, { prefix: "/v1" });

  // The admin website (apps/api/admin-web): plain files, no outside scripts.
  // Its own strict CSP (no inline script) replaces helmet's, which would
  // upgrade the API calls to https on a local http server.
  await app.register(fastifyStatic, {
    root: ADMIN_WEB_DIR,
    prefix: "/admin/",
    decorateReply: false,
    setHeaders: (res) => {
      res.header("Content-Security-Policy", ADMIN_CSP);
      res.header("Cache-Control", "no-cache");
      res.header("Referrer-Policy", "no-referrer");
    },
  });
  app.get("/admin", async (_req, reply) => reply.redirect("/admin/"));
  // On its own address (admin.<domain>), the admin website opens at the root.
  app.get("/", async (req, reply) =>
    req.hostname.startsWith("admin.") ? reply.redirect("/admin/") : reply.code(404).send({ error: "Introuvable." }),
  );

  return app;
}
