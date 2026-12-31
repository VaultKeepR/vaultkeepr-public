import { EMAIL_COLORS, EMAIL_FONT_STACK, escapeHtml, renderEmailLayout, renderEmailPanel, renderEmailParagraph, type EmailLocale } from "./theme";

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function getContactEmailSubject(input: { name: string; email: string }): string {
  return `[VaultKeepR Contact] ${sanitizeHeaderValue(input.name)} <${sanitizeHeaderValue(input.email)}>`;
}

export interface ContactEmailInput {
  locale: EmailLocale;
  name: string;
  email: string;
  message: string;
}

export function buildContactEmailHtml(input: ContactEmailInput): string {
  const { locale, name, email, message } = input;
  const isFr = locale === "fr";

  const row = (label: string, valueHtml: string, extraStyle = "") => `<tr>
    <td style="padding:0 0 10px;vertical-align:top;width:92px;font-family:${EMAIL_FONT_STACK};font-size:13px;line-height:1.5;font-weight:600;color:${EMAIL_COLORS.muted};">${escapeHtml(label)}</td>
    <td style="padding:0 0 10px;vertical-align:top;font-family:${EMAIL_FONT_STACK};font-size:15px;line-height:1.55;color:${EMAIL_COLORS.body};word-break:break-word;${extraStyle}">${valueHtml}</td>
  </tr>`;

  const metaRows = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    ${row(isFr ? "Nom" : "Name", `<strong style="color:${EMAIL_COLORS.text};">${escapeHtml(name)}</strong>`)}
    ${row(isFr ? "E-mail" : "Email", `<span style="color:${EMAIL_COLORS.body};">${escapeHtml(email)}</span>`, "padding-bottom:0;")}
  </table>`;

  const messageBody = escapeHtml(message).replace(/\r\n|\r|\n/g, "<br>");
  const messagePanel = renderEmailPanel(
    `<p class="vk-muted" style="margin:0 0 10px;font-family:${EMAIL_FONT_STACK};font-size:12px;line-height:1.4;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:${EMAIL_COLORS.muted};">${escapeHtml("Message")}</p>
     <div class="vk-copy" style="font-family:${EMAIL_FONT_STACK};font-size:15px;line-height:1.7;color:${EMAIL_COLORS.body};word-break:break-word;">${messageBody}</div>`,
    { marginBottom: "0" }
  );

  const replyHint = isFr
    ? "Répondez directement à cet e-mail pour répondre à l'expéditeur."
    : "Reply directly to this email to answer the sender.";
  const bodyHtml = `${renderEmailPanel(metaRows)}${messagePanel}<div style="margin-top:16px;">${renderEmailParagraph(escapeHtml(replyHint), { muted: true, marginBottom: "0" })}</div>`;

  return renderEmailLayout({
    locale,
    title: getContactEmailSubject({ name, email }),
    heading: isFr ? "Nouveau message de contact" : "New contact message",
    preheader: isFr ? `Message de ${name}` : `Message from ${name}`,
    eyebrow: "Contact",
    bodyHtml,
  });
}
