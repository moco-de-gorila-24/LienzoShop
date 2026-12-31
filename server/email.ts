// The only email the API sends. The ones about orders come from the Edge Functions.
const html = (link: string) => `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background:#eeeef1;font-family:Arial,Helvetica,sans-serif;color:#191536">
    <div style="max-width:440px;margin:0 auto;padding:32px;background:#ffffff;border-radius:24px">
      <p style="margin:0 0 24px;font-size:20px;font-weight:bold">LienzoShop</p>
      <h1 style="margin:0 0 12px;font-size:26px">Pon una contraseña nueva</h1>
      <p style="margin:0 0 24px;font-size:16px;line-height:1.5">Recibimos una solicitud para cambiar la contraseña de tu cuenta. El enlace vence en 1 hora y solo sirve una vez.</p>
      <a href="${link}" style="display:inline-block;padding:14px 28px;background:#d3105f;border-radius:999px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">Cambiar contraseña</a>
      <p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#5f5b78">Si no la pediste tú, ignora este correo: tu contraseña sigue igual.</p>
    </div>
  </body>
</html>`;

const SUBJECT = "Cambia tu contraseña de LienzoShop";
const text = (link: string) =>
  `Para poner una contraseña nueva, abre este enlace. Vence en 1 hora y solo sirve una vez.\n\n${link}\n\nSi no la pediste tú, ignora este correo.`;

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Email rejected (${res.status}): ${await res.text()}`);
}

export const sendWithResend = (apiKey: string, from: string, to: string, link: string) =>
  post("https://api.resend.com/emails", { Authorization: `Bearer ${apiKey}` }, {
    from, to: [to], subject: SUBJECT, html: html(link), text: text(link),
  });

/** Local Supabase: emails stay in Mailpit (http://127.0.0.1:54324), so tests never reach anyone. */
export const sendToMailpit = (to: string, link: string) =>
  post("http://127.0.0.1:54324/api/v1/send", {}, {
    From: { Name: "LienzoShop", Email: "onboarding@resend.dev" }, To: [{ Email: to }],
    Subject: SUBJECT, HTML: html(link), Text: text(link),
  });
