import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { byDistance, couponCode, LEAD_KINDS, PARTNER_SERVICES, tunisDay } from "../lib/partners.js";
import { notifyNewPartner } from "../lib/mailer.js";
import { normalizePhone } from "../lib/phone.js";

const Near = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
});
const Id = z.object({ id: z.uuid() });
const Lead = z.object({ kind: z.enum(LEAD_KINDS) });

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

const Application = z.object({
  name: text(2, 80),
  contactName: optionalText(80),
  phone: z.string().max(30),
  whatsapp: z.string().max(30).optional(),
  city: text(2, 60),
  address: text(3, 160),
  lat: z.number().min(30).max(38).optional(), // Tunisia
  lon: z.number().min(7).max(12).optional(),
  services: z.array(z.enum(PARTNER_SERVICES)).min(1).max(PARTNER_SERVICES.length),
  offer: text(3, 120),
  hours: optionalText(120),
  description: optionalText(500),
});

/** What owners see of a partner garage (never the admin's notes nor who applied). */
const PUBLIC = {
  id: true,
  name: true,
  phone: true,
  whatsapp: true,
  city: true,
  address: true,
  lat: true,
  lon: true,
  services: true,
  offer: true,
  hours: true,
  description: true,
} as const;

/** At most this many applications waiting per account. */
const MAX_PENDING = 3;

/**
 * Partner garages ("garages conventionnés RobiCar"): the approved ones near
 * the owner with their offer and the owner's coupon, the contacts made from
 * the app (counted to show garages what RobiCar brings), and the "Devenir
 * partenaire" applications that the admin approves (routes/admin.ts).
 */
export async function partnerRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  /** The approved partner garages, nearest first when the owner's position is given. */
  app.get("/partners", async (req) => {
    const { lat, lon } = Near.parse(req.query);
    const garages = await prisma.partnerGarage.findMany({ where: { status: "approved" }, select: PUBLIC });
    return { garages: byDistance(garages, lat, lon) };
  });

  /** The applications this account sent, with where they stand. */
  app.get("/partners/mine", async (req) => {
    const mine = await prisma.partnerGarage.findMany({
      where: { applicantId: req.user.sub },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true, city: true, status: true, createdAt: true },
    });
    return { applications: mine.map((g) => ({ ...g, createdAt: g.createdAt.toISOString() })) };
  });

  /** One partner garage, with this owner's coupon. */
  app.get("/partners/:id", async (req, reply) => {
    const { id } = Id.parse(req.params);
    const garage = await prisma.partnerGarage.findFirst({ where: { id, status: "approved" }, select: PUBLIC });
    if (!garage) return reply.code(404).send({ error: "Garage introuvable." });
    return { garage: { ...garage, coupon: couponCode(req.user.sub, garage.id) } };
  });

  /** The owner called, wrote, asked the way or showed the coupon: counted once a day per kind. */
  app.post("/partners/:id/leads", { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } }, async (req, reply) => {
    const { id } = Id.parse(req.params);
    const { kind } = Lead.parse(req.body);
    const garage = await prisma.partnerGarage.findFirst({ where: { id, status: "approved" }, select: { id: true } });
    if (!garage) return reply.code(404).send({ error: "Garage introuvable." });
    // Once a day per kind; taps sent together must not fail on the unique key.
    await prisma.garageLead.createMany({ data: [{ garageId: id, userId: req.user.sub, kind, day: tunisDay() }], skipDuplicates: true });
    return { ok: true };
  });

  /** "Devenir partenaire": a garage applies; it is shown once the admin approves it. */
  app.post("/partners/apply", { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } }, async (req, reply) => {
    const parsed = Application.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Vérifiez les champs du formulaire.", details: parsed.error.issues });
    const a = parsed.data;
    const phone = normalizePhone(a.phone);
    if (!phone) return reply.code(400).send({ error: "Numéro de téléphone invalide.", code: "PHONE" });
    const whatsapp = a.whatsapp ? normalizePhone(a.whatsapp) : null;
    if (a.whatsapp && !whatsapp) return reply.code(400).send({ error: "Numéro WhatsApp invalide.", code: "WHATSAPP" });
    // Count and create under one lock per account: applications sent together cannot pass the limit.
    const garage = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`partner-apply:${req.user.sub}`}))`;
      const waiting = await tx.partnerGarage.count({ where: { applicantId: req.user.sub, status: "pending" } });
      if (waiting >= MAX_PENDING) return null;
      return tx.partnerGarage.create({
        data: {
          name: a.name,
          contactName: a.contactName,
          phone,
          whatsapp,
          city: a.city,
          address: a.address,
          lat: a.lat ?? null,
          lon: a.lon ?? null,
          services: a.services,
          offer: a.offer,
          hours: a.hours,
          description: a.description,
          applicantId: req.user.sub,
        },
        select: { id: true, status: true },
      });
    });
    if (!garage) return reply.code(429).send({ error: "Vous avez déjà des demandes en attente.", code: "TOO_MANY" });
    req.log.info({ garageId: garage.id }, "Partner garage application");
    // The admin hears of it at once (the application waits on the admin website).
    void notifyNewPartner({ name: a.name, city: a.city, address: a.address, phone, whatsapp, contactName: a.contactName, offer: a.offer, services: a.services }, req.log).catch((err: Error) =>
      req.log.warn({ err: err.message }, "New partner email failed"),
    );
    return reply.code(201).send({ application: garage });
  });
}
