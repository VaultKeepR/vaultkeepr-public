

























const V1_LEFTOVER_IDS = [
"vault-keeper-overlay-root",
"vk-save-prompt",
"vk-locked-overlay",
"vk-totp-overlay",
"vk-phishing-warning",
"vk-overlay-card",
"vk-overlay-floater",
"vk-overlay-banner",
"vk-overlay-toast",
"vk-overlay-block"];




const VK_CUSTOM_ELEMENT_RE = /^vk-(?:root|control)-[0-9a-z]{6}$/;






export function cleanupStaleVaultKeepRDom(root: Document | ShadowRoot = document): number {
  if (!root) return 0;
  let removed = 0;



  for (const id of V1_LEFTOVER_IDS) {
    try {
      const el = root.getElementById?.(id);
      if (el) {
        el.remove();
        removed += 1;
      }
    } catch {

    }
  }



  try {
    const all = root.querySelectorAll("*");
    all.forEach((el) => {
      if (VK_CUSTOM_ELEMENT_RE.test(el.tagName.toLowerCase())) {
        el.remove();
        removed += 1;
      }
    });
  } catch {

  }




  for (const cls of ["vk-overlay-card", "vk-overlay-floater"]) {
    try {
      const matches = root.querySelectorAll(`.${cls}`);
      matches.forEach((el) => {
        el.remove();
        removed += 1;
      });
    } catch {

    }
  }
  return removed;
}





export function __getV1LeftoverIds(): readonly string[] {
  return V1_LEFTOVER_IDS;
}


export function __getCustomElementRe(): RegExp {
  return VK_CUSTOM_ELEMENT_RE;
}