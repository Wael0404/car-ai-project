import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config.js";
import { prisma } from "./db.js";

/** True for the accounts listed in ADMIN_EMAILS (the app's owner). */
export async function isAdmin(userId: string): Promise<boolean> {
  if (config.ADMIN_EMAILS.length === 0) return false;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return !!user && config.ADMIN_EMAILS.includes(user.email.toLowerCase());
}

/** Route guard, after app.authenticate: 404 for everyone else (the admin pages stay unknown). */
export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!(await isAdmin(req.user.sub))) await reply.code(404).send({ error: "Introuvable." });
}
