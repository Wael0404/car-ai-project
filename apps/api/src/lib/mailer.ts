import nodemailer from "nodemailer";
import type { FastifyBaseLogger } from "fastify";
import { config } from "../config.js";
import { EMAIL_LOGO_PNG } from "./emailLogo.js";
import { LOGO_CID, loginEmail } from "./loginEmail.js";

const transport = config.SMTP_URL ? nodemailer.createTransport(config.SMTP_URL) : null;

export async function sendLoginCode(email: string, code: string, log: FastifyBaseLogger): Promise<void> {
  if (!transport) {
    // Development only (config.ts refuses to start in production without SMTP).
    log.warn({ email, code }, "SMTP_URL not set: login code printed instead of emailed");
    return;
  }
  const { subject, text, html } = loginEmail(code);
  await transport.sendMail({
    from: config.MAIL_FROM,
    to: email,
    subject,
    text,
    html,
    // Robi's icon, shown inside the email (cid:) rather than as a file to open.
    attachments: [{ filename: "robicar.png", content: EMAIL_LOGO_PNG, cid: LOGO_CID, contentType: "image/png", contentDisposition: "inline" }],
  });
}
