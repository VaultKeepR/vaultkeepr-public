










const APP_NAME = "VaultKeepR";
const LOGO_URL = "https://app.vaultkeepr.xyz/logos/vaultkeepr-shield-og.png";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}



export function buildInviteEmailHtml(inviteLink: string, locale: "fr" | "en"): string {
  const isFr = locale === "fr";
  return `<!DOCTYPE html>
<html lang="${isFr ? "fr" : "en"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#111111;font-family:Arial,Helvetica,sans-serif;color:#d4d4d4;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#111111;padding:40px 16px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;">
        <!-- Logo -->
        <tr><td align="center" style="padding-bottom:24px;">
          <img src="${LOGO_URL}" width="40" height="40" alt="${APP_NAME}" style="border-radius:8px;display:block;margin:0 auto;" />
        </td></tr>
        <!-- Card -->
        <tr><td style="background-color:#1c1c1c;border:1px solid #333333;border-radius:12px;padding:36px 28px;">
          <h1 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#eeeeee;text-align:center;">
            ${isFr ? "Heritage Numerique" : "Digital Legacy"}
          </h1>
          <p style="margin:0 0 24px;font-size:14px;color:#888888;text-align:center;">
            ${isFr ? "Vous avez ete designe(e) comme beneficiaire" : "You have been designated as a beneficiary"}
          </p>

          <p style="margin:0 0 28px;font-size:14px;color:#bbbbbb;line-height:1.7;text-align:left;">
            ${isFr ?
  "Quelqu'un vous a designe(e) comme beneficiaire de son coffre-fort numerique VaultKeepR. Ce message annonce seulement la designation : la personne qui vous a designe(e) detient un lien prive pour vous et vous le remettra. Conservez cet email pour reconnaitre l'invitation." :
  "Someone has designated you as a beneficiary of their VaultKeepR digital vault. This message only announces the designation: the person who designated you holds a private link for you and will hand it over. Keep this email so you can recognise the invitation."}
          </p>

          <!-- CTA Button -->
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr><td align="center" style="padding-bottom:28px;">
              <a href="${
  escapeHtml(inviteLink)}" style="display:inline-block;padding:14px 36px;background-color:#7c3aed;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:8px;">
                ${isFr ? "En savoir plus" : "Learn more"}
              </a>
            </td></tr>
          </table>

          <!-- Info box -->
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr><td style="background-color:#222222;border:1px solid #333333;border-radius:6px;padding:16px 20px;">
              <p style="margin:0;font-size:13px;color:#999999;line-height:1.6;">
                ${isFr ?
  "Vous n'avez rien a faire pour le moment. Le lien prive vous sera remis par la personne qui vous a designe(e), pas par VaultKeepR." :
  "No action needed right now. The private link will be handed to you by the person who designated you, not by VaultKeepR."}
              </p>
            </td></tr>
          </table>
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding-top:24px;text-align:center;">
          <p style="margin:0;font-size:11px;color:#555555;">${
  APP_NAME} — Decentralized. Private. Yours.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}



export function buildClaimEmailHtml(claimLink: string, locale: "fr" | "en"): string {
  const isFr = locale === "fr";
  return `<!DOCTYPE html>
<html lang="${isFr ? "fr" : "en"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#111111;font-family:Arial,Helvetica,sans-serif;color:#d4d4d4;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#111111;padding:40px 16px;">
    <tr><td align="center">
      <table width="520" cellpadding="0" cellspacing="0" role="presentation" style="max-width:520px;width:100%;">
        <!-- Logo -->
        <tr><td align="center" style="padding-bottom:24px;">
          <img src="${LOGO_URL}" width="40" height="40" alt="${APP_NAME}" style="border-radius:8px;display:block;margin:0 auto;" />
        </td></tr>
        <!-- Card -->
        <tr><td style="background-color:#1c1c1c;border:1px solid #333333;border-radius:12px;padding:36px 28px;">
          <h1 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#eeeeee;text-align:center;">
            ${isFr ? "Heritage reclamable on-chain" : "Legacy claimable on chain"}
          </h1>
          <p style="margin:0 0 24px;font-size:14px;color:#888888;text-align:center;">
            ${isFr ? "Un heritage numerique est reclamable" : "A digital legacy is claimable"}
          </p>

          <p style="margin:0 0 28px;font-size:14px;color:#bbbbbb;line-height:1.7;text-align:left;">
            ${isFr ?
  "L'heritage numerique dont vous etes beneficiaire est reclamable. Ouvrez le lien prive ci-dessous : il envoie la reclamation ; une fois la reclamation validee, notre serveur vous laisse ouvrir et dechiffrer la part qui vous est destinee. Selon le mode de designation, des frais reseau peuvent rester a la charge du beneficiaire." :
  "The digital legacy you are a beneficiary of is claimable. Open the private link below: it sends the claim; once the claim is validated, our server lets you open and decrypt the part set aside for you. Depending on how the beneficiary is designated, network fees may remain the beneficiary's responsibility."}
          </p>

          <!-- CTA Button -->
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr><td align="center" style="padding-bottom:28px;">
              <a href="${
  escapeHtml(claimLink)}" style="display:inline-block;padding:14px 36px;background-color:#dc2626;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;border-radius:8px;">
                ${isFr ? "Reclamer l'heritage" : "Claim the legacy"}
              </a>
            </td></tr>
          </table>

          <!-- Urgency box -->
          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
            <tr><td style="background-color:#2a1515;border:1px solid #442222;border-radius:6px;padding:16px 20px;">
              <p style="margin:0;font-size:13px;color:#f87171;line-height:1.6;">
                ${isFr ?
  "La periode de grace est limitee. Reclamez l'enregistrement on-chain des que possible." :
  "The grace period is limited. Claim the on-chain record as soon as possible."}
              </p>
            </td></tr>
          </table>
        </td></tr>
        <!-- Footer -->
        <tr><td style="padding-top:24px;text-align:center;">
          <p style="margin:0;font-size:11px;color:#555555;">${
  APP_NAME} — Decentralized. Private. Yours.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}



export function getInviteSubject(locale: "fr" | "en"): string {
  return locale === "fr" ?
  "VaultKeepR — Vous etes beneficiaire d'un heritage numerique" :
  "VaultKeepR — You've been designated as a digital legacy beneficiary";
}

export function getClaimSubject(locale: "fr" | "en"): string {
  return locale === "fr" ?
  "VaultKeepR — Heritage Numerique, reclamable on-chain" :
  "VaultKeepR — Digital Legacy, claimable on chain";
}