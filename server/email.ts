// The emails the API sends: to recover a password and about customers' own designs. The ones about orders come from the Edge Functions.
export type Email = { subject: string; title: string; paragraphs: string[]; button: { text: string; link: string }; note?: string };

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// The name of a design is typed by the customer: never put it in the HTML unescaped.
const esc = (value: string) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

const html = ({ title, paragraphs, button, note }: Email) => `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:32px 16px;background:#eeeef1;font-family:Arial,Helvetica,sans-serif;color:#191536">
    <div style="max-width:440px;margin:0 auto;padding:32px;background:#ffffff;border-radius:24px">
      <p style="margin:0 0 24px;font-size:20px;font-weight:bold">LienzoShop</p>
      <h1 style="margin:0 0 12px;font-size:26px">${esc(title)}</h1>
      ${paragraphs.map((p) => `<p style="margin:0 0 24px;font-size:16px;line-height:1.5">${esc(p)}</p>`).join("\n      ")}
      <a href="${esc(button.link)}" style="display:inline-block;padding:14px 28px;background:#d3105f;border-radius:999px;color:#ffffff;font-size:16px;font-weight:bold;text-decoration:none">${esc(button.text)}</a>${
  note ? `\n      <p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#5f5b78">${esc(note)}</p>` : ""}
    </div>
  </body>
</html>`;

const text = ({ paragraphs, button, note }: Email) => [...paragraphs, button.link, ...(note ? [note] : [])].join("\n\n");

export const passwordResetEmail = (link: string): Email => ({
  subject: "Cambia tu contraseña de LienzoShop",
  title: "Pon una contraseña nueva",
  paragraphs: ["Recibimos una solicitud para cambiar la contraseña de tu cuenta. El enlace vence en 1 hora y solo sirve una vez."],
  button: { text: "Cambiar contraseña", link },
  note: "Si no la pediste tú, ignora este correo: tu contraseña sigue igual.",
});

/** With a reason, it was rejected. */
export const designReviewEmail = ({ name, reason }: { name: string; reason: string | null }, link: string): Email =>
  reason === null
    ? {
      subject: `Aprobamos tu diseño “${name}”`,
      title: "¡Tu diseño está aprobado!",
      paragraphs: [`Ya puedes comprar “${name}”. Elige en qué producto lo quieres, el color y la talla.`],
      button: { text: "Elegir producto", link },
    }
    : {
      subject: `Tu diseño “${name}” necesita cambios`,
      title: "Tu diseño necesita cambios",
      paragraphs: [`Revisamos “${name}” y no podemos imprimirlo así.`, `Motivo: ${reason}`, "Puedes corregirlo y subirlo de nuevo. No se te cobró nada."],
      button: { text: "Subir otro diseño", link },
    };

export const designToReviewEmail = ({ name, email }: { name: string; email: string }, link: string): Email => ({
  subject: `Diseño por aprobar: “${name}”`,
  title: "Tienes un diseño por aprobar",
  paragraphs: [`${email} subió “${name}”. No puede comprarlo hasta que lo apruebes.`],
  button: { text: "Revisar diseño", link },
});

async function post(url: string, headers: Record<string, string>, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Email rejected (${res.status}): ${await res.text()}`);
}

export const sendWithResend = (apiKey: string, from: string, to: string, email: Email) =>
  post("https://api.resend.com/emails", { Authorization: `Bearer ${apiKey}` }, {
    from, to: [to], subject: email.subject, html: html(email), text: text(email),
  });

/** Local Supabase: emails stay in Mailpit (http://127.0.0.1:54324), so tests never reach anyone. */
export const sendToMailpit = (to: string, email: Email) =>
  post("http://127.0.0.1:54324/api/v1/send", {}, {
    From: { Name: "LienzoShop", Email: "onboarding@resend.dev" }, To: [{ Email: to }],
    Subject: email.subject, HTML: html(email), Text: text(email),
  });
