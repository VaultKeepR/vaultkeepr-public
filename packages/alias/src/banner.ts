export function escapeAliasHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export interface AliasForwardBannerInput {
  from: string;
  aliasAddress: string;
}

export function buildAliasForwardBannerHtml(input: AliasForwardBannerInput): string {
  const font =
    "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:0 0 20px;border-collapse:collapse;">
  <tr>
    <td width="4" bgcolor="#e55757" style="width:4px;padding:0;font-size:0;line-height:0;background-color:#e55757;">&nbsp;</td>
    <td bgcolor="#131010" style="padding:0;background-color:#131010;border-radius:0 12px 12px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="padding:14px 16px 6px;font-family:${font};">
            <img src="https://vaultkeepr.xyz/logos/vaultkeepr-shield-og.png" width="20" height="20" alt="VaultKeepR" style="display:inline-block;width:20px;height:20px;border-radius:5px;border:0;vertical-align:middle;margin-right:8px;">
            <span style="font-family:${font};font-size:14px;line-height:20px;font-weight:700;color:#ffffff;vertical-align:middle;">VaultKeepR</span>
            <span style="font-family:${font};font-size:12px;line-height:20px;color:#b5a8a8;vertical-align:middle;">&nbsp;· Transféré / Forwarded</span>
          </td>
        </tr>
        <tr>
          <td style="padding:0 16px 14px;font-family:${font};font-size:13px;line-height:1.55;color:#e6dcdc;">
            <div><span style="color:#b5a8a8;">De / From :</span> <strong style="color:#ffffff;">${escapeAliasHtml(input.from)}</strong></div>
            <div><span style="color:#b5a8a8;">Alias :</span> <span style="color:#e55757;">${escapeAliasHtml(input.aliasAddress)}</span></div>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`;
}
