import type { FastifyReply, FastifyRequest } from "fastify";
import { config } from "../config.js";
import { prisma } from "./db.js";

/** The admin's email when this account is in ADMIN_EMAILS (the app's owner), else null. */
export async function adminEmail(userId: string): Promise<string | null> {
  if (config.ADMIN_EMAILS.length === 0) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user && config.ADMIN_EMAILS.includes(user.email.toLowerCase()) ? user.email : null;
}

/** True for the accounts listed in ADMIN_EMAILS. */
export const isAdmin = async (userId: string) => (await adminEmail(userId)) !== null;

/** Route guard, after app.authenticate: 404 for everyone else (the admin pages stay unknown). */
export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  if (!(await isAdmin(req.user.sub))) await reply.code(404).send({ error: "Introuvable." });
}
