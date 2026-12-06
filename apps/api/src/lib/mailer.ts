import nodemailer from "nodemailer";
import type { FastifyBaseLogger } from "fastify";
import { config } from "../config.js";
import { EMAIL_LOGO_PNG } from "./emailLogo.js";
import { LOGO_CID, loginEmail } from "./loginEmail.js";
import { newPartnerEmail, partnerDecisionEmail, type GarageInfo } from "./partnerEmails.js";

const transport = config.SMTP_URL ? nodemailer.createTransport(config.SMTP_URL) : null;

export async function sendLoginCode(email: string, code: string, log: FastifyBaseLogger): Promise<void> {
  if (!transport) {
    // Development only (config.ts refuses to start in production without SMTP).
    log.warn({ email, code }, "SMTP_URL not set: login code printed instead of emailed");
    return;
  }
  await sendBranded(email, loginEmail(code));
}

/** An email in the RobiCar look: Robi's icon is attached and shown inside (cid:), not as a file to open. */
async function sendBranded(to: string | string[], { subject, text, html }: { subject: string; text: string; html: string }): Promise<void> {
  if (!transport) return;
  await transport.sendMail({
    from: config.MAIL_FROM,
    to,
    subject,
    text,
    html,
    attachments: [{ filename: "robicar.png", content: EMAIL_LOGO_PNG, cid: LOGO_CID, contentType: "image/png", contentDisposition: "inline" }],
  });
}

/** Tells the admin (ADMIN_EMAILS) that a garage asks to become a partner, with a link to accept or refuse it. */
export async function notifyNewPartner(garage: GarageInfo, log: FastifyBaseLogger): Promise<void> {
  if (config.ADMIN_EMAILS.length === 0) return;
  if (!transport) return void log.warn({ garage: garage.name }, "SMTP_URL not set: new partner garage not emailed to the admin");
  const url = config.PUBLIC_URL ? `${config.PUBLIC_URL}/admin/#/garages` : null;
  await sendBranded(config.ADMIN_EMAILS, newPartnerEmail(garage, url));
}

/** Tells the garage's account the admin's answer. */
export async function notifyPartnerDecision(email: string, name: string, accepted: boolean, reason: string | null): Promise<void> {
  await sendBranded(email, partnerDecisionEmail(name, accepted, reason));
}
