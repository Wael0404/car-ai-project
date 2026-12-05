/**
 * The email that carries the login code: the RobiCar look (teal, white card,
 * Robi's icon) with the code in big, readable at a glance in the phone's
 * mail app. Built with tables and inline styles, the only layout every mail
 * app keeps (Gmail drops <style> rules it does not support).
 */

/** The icon is attached to the email under this name (see mailer.ts). */
export const LOGO_CID = "robicar-logo";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const FONT = "Arial, Helvetica, sans-serif";
const MONO = "'SFMono-Regular', Menlo, Consolas, 'Roboto Mono', 'Courier New', monospace";

export function loginEmail(code: string, minutes = 10) {
  const c = esc(code);
  const subject = `Votre code de connexion : ${code}`;
  const text = `Votre code de connexion RobiCar est ${code}. Il expire dans ${minutes} minutes.\n\nRobiCar ne vous demandera jamais ce code : ne le donnez à personne.\nSi vous n'avez rien demandé, ignorez cet email.`;
  const html = `<!doctype html>
<html lang="fr" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Votre code de connexion RobiCar</title>
<style>
  @media (prefers-color-scheme: dark) {
    .rc-bg { background: #0B1522 !important; }
    .rc-card { background: #13233A !important; border-color: #24364F !important; }
    .rc-ink { color: #EEF3F9 !important; }
    .rc-muted { color: #A9B6C8 !important; }
    .rc-codebox { background: #103A37 !important; border-color: #2CC8B9 !important; }
    .rc-code { color: #7FF0E4 !important; }
    .rc-line { border-color: #24364F !important; }
  }
  @media (max-width: 520px) {
    .rc-pad { padding: 28px 20px !important; }
    .rc-code { font-size: 34px !important; letter-spacing: 7px !important; }
  }
</style>
</head>
<body class="rc-bg" style="margin:0;padding:0;background:#EAF3F7;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Il expire dans ${minutes} minutes. Tapez-le dans l'application RobiCar.</div>
<table role="presentation" class="rc-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#EAF3F7;">
  <tr>
    <td align="center" style="padding:32px 16px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
        <tr>
          <td align="center" style="padding-bottom:20px;">
            <img src="cid:${LOGO_CID}" width="72" height="72" alt="RobiCar" style="display:block;width:72px;height:72px;border:0;border-radius:18px;">
            <div class="rc-ink" style="font:800 22px/28px ${FONT};color:#13203A;padding-top:10px;">RobiCar</div>
          </td>
        </tr>
        <tr>
          <td class="rc-card rc-pad" style="background:#FFFFFF;border:1px solid #D2DEE9;border-bottom:4px solid #B9CADA;border-radius:24px;padding:36px 32px;">
            <div class="rc-ink" style="font:800 24px/32px ${FONT};color:#13203A;text-align:center;">Votre code de connexion</div>
            <div class="rc-muted" style="font:16px/24px ${FONT};color:#56637A;text-align:center;padding:8px 0 24px;">Tapez ce code dans l'application RobiCar pour vous connecter.</div>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td class="rc-codebox" align="center" style="background:#D7F3EF;border:2px dashed #9FD9D1;border-radius:16px;padding:20px 12px;">
                  <span class="rc-code" style="font:800 40px/48px ${MONO};color:#06756E;letter-spacing:10px;padding-left:10px;">${c}</span>
                </td>
              </tr>
            </table>
            <div class="rc-ink" style="font:15px/22px ${FONT};color:#13203A;text-align:center;padding-top:18px;">⏱️ Il expire dans <strong>${minutes} minutes</strong>.</div>
            <div class="rc-line" style="border-top:1px solid #D2DEE9;margin:28px 0 20px;line-height:0;font-size:0;">&nbsp;</div>
            <div class="rc-muted" style="font:14px/21px ${FONT};color:#56637A;text-align:center;">🔒 RobiCar ne vous demandera jamais ce code&nbsp;: ne le donnez à personne.<br>Vous n'avez rien demandé&nbsp;? Ignorez cet email, votre compte ne risque rien.</div>
          </td>
        </tr>
        <tr>
          <td class="rc-muted" align="center" style="font:13px/20px ${FONT};color:#56637A;padding-top:20px;">Robi veille sur votre voiture 🚗</td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
  return { subject, text, html };
}
