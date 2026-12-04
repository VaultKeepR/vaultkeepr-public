



















export function isDomainWhitelisted(url, orgDomains) {
  if (!url || !Array.isArray(orgDomains) || orgDomains.length === 0) return false;
  try {
    const pageHost = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (!pageHost) return false;
    return orgDomains.some((domain) => {
      const d = String(domain || "").toLowerCase().replace(/^www\./, "");
      if (!d) return false;

      return pageHost === d || pageHost.endsWith("." + d);
    });
  } catch {
    return false;
  }
}












export function mergeOrgEntries({ personal, org, pageUrl, orgDomains }) {
  const pers = Array.isArray(personal) ? personal : [];
  const orgs = Array.isArray(org) ? org : [];
  if (orgs.length === 0) return pers;
  if (!isDomainWhitelisted(pageUrl, orgDomains || [])) return pers;
  return pers.concat(orgs);
}