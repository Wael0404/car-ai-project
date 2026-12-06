import { LOGO_CID } from "./loginEmail.js";

/**
 * Emails about partner garages, in the RobiCar look of the login email:
 * - to the admin, when a garage asks to become a partner (with a button to
 *   the admin website, where it is accepted or refused);
 * - to the garage's account, once the admin decided.
 */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FONT = "Arial, Helvetica, sans-serif";

interface Layout {
  preheader: string;
  heading: string;
  intro: string;
  /** Label and value lines, in a light box. */
  rows?: [string, string][];
  /** A big button (the admin website). */
  button?: { label: string; url: string };
  footer: string;
}

function layout(l: Layout): string {
  const rows = l.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F1F7F6;border-radius:14px;margin:18px 0 6px;">
        ${l.rows
          .map(
            ([k, v]) =>
              `<tr><td style="font:13px/20px ${FONT};color:#56637A;padding:8px 14px;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="font:bold 14px/20px ${FONT};color:#13203A;padding:8px 14px 8px 0;">${esc(v)}</td></tr>`,
          )
          .join("")}
      </table>`
    : "";
  const button = l.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:22px auto 4px;"><tr><td style="background:#06756E;border-radius:12px;">
        <a href="${esc(l.button.url)}" style="display:inline-block;padding:14px 26px;font:bold 16px/20px ${FONT};color:#FFFFFF;text-decoration:none;">${esc(l.button.label)}</a>
      </td></tr></table>`
    : "";
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(l.heading)}</title></head>
<body style="margin:0;padding:0;background:#EAF3F7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(l.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EAF3F7;"><tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;">
    <tr><td align="center" style="padding-bottom:18px;">
      <img src="cid:${LOGO_CID}" width="60" height="60" alt="RobiCar" style="display:block;width:60px;height:60px;border:0;border-radius:15px;">
    </td></tr>
    <tr><td style="background:#FFFFFF;border:1px solid #D2DEE9;border-bottom:4px solid #B9CADA;border-radius:24px;padding:30px 28px;">
      <div style="font:800 22px/30px ${FONT};color:#13203A;">${esc(l.heading)}</div>
      <div style="font:15px/23px ${FONT};color:#3B4A63;padding-top:8px;">${esc(l.intro)}</div>
      ${rows}${button}
    </td></tr>
    <tr><td align="center" style="font:13px/20px ${FONT};color:#56637A;padding-top:18px;">${esc(l.footer)}</td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

export interface GarageInfo {
  name: string;
  city: string;
  address: string;
  phone: string;
  whatsapp: string | null;
  contactName: string | null;
  offer: string;
  services: string[];
}

const SERVICES: Record<string, string> = {
  oil: "Vidange",
  mechanics: "Mécanique",
  body: "Carrosserie",
  tyres: "Pneus",
  electric: "Électricité",
  diagnosis: "Diagnostic",
  aircon: "Climatisation",
  wash: "Lavage",
};

/** To the admin: a garage asks to become a partner. */
export function newPartnerEmail(g: GarageInfo, adminUrl: string | null) {
  const rows: [string, string][] = [
    ["Garage", g.name],
    ["Ville", g.city],
    ["Adresse", g.address],
    ["Téléphone", g.phone + (g.whatsapp ? ` · WhatsApp ${g.whatsapp}` : "")],
    ...(g.contactName ? ([["Contact", g.contactName]] as [string, string][]) : []),
    ["Offre RobiCar", g.offer],
    ["Services", g.services.map((s) => SERVICES[s] ?? s).join(", ")],
  ];
  const subject = `Nouveau garage partenaire à valider : ${g.name} (${g.city})`;
  const text = [
    `${g.name} (${g.city}) demande à devenir garage partenaire RobiCar.`,
    "",
    ...rows.map(([k, v]) => `${k} : ${v}`),
    "",
    adminUrl ? `Accepter ou refuser : ${adminUrl}` : "Acceptez ou refusez-le sur le site admin, page Garages partenaires.",
  ].join("\n");
  const html = layout({
    preheader: `${g.name} (${g.city}) attend votre réponse.`,
    heading: "Un garage veut devenir partenaire",
    intro: "Il n'apparaîtra dans l'application que si vous l'acceptez.",
    rows,
    ...(adminUrl ? { button: { label: "Accepter ou refuser", url: adminUrl } } : {}),
    footer: "Vous recevez cet email parce que vous êtes l'administrateur de RobiCar.",
  });
  return { subject, text, html };
}

/** To the garage's account: the admin's answer. */
export function partnerDecisionEmail(name: string, accepted: boolean, reason: string | null) {
  const subject = accepted ? `${name} est maintenant garage partenaire RobiCar ✓` : `Votre demande de partenariat RobiCar (${name})`;
  const intro = accepted
    ? "Bonne nouvelle : votre garage apparaît maintenant dans l'application RobiCar, avec votre offre. Les clients RobiCar vous montreront leur coupon (ROBI-…) : notez-le pour profiter du suivi."
    : "Nous ne pouvons pas accepter votre garage pour le moment.";
  const rows: [string, string][] = !accepted && reason ? [["Raison", reason]] : [];
  const text = [intro, ...(rows.length ? ["", `Raison : ${reason}`] : []), "", "L'équipe RobiCar"].join("\n");
  const html = layout({
    preheader: accepted ? "Votre garage est visible dans RobiCar." : "Réponse à votre demande de partenariat.",
    heading: accepted ? "Bienvenue chez les partenaires RobiCar" : "Votre demande de partenariat",
    intro,
    rows,
    footer: accepted ? "Merci de votre confiance. L'équipe RobiCar" : "Vous pourrez refaire une demande plus tard depuis l'application. L'équipe RobiCar",
  });
  return { subject, text, html };
}
