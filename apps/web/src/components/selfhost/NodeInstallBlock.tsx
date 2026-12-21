import { Download } from "lucide-react";

const INSTALL_SH =
  "curl -fsSL https://github.com/VaultKeepR/vaultkeepr-node/releases/latest/download/install.sh -o install.sh && bash install.sh";
const INSTALL_PS1 =
  "Invoke-WebRequest https://github.com/VaultKeepR/vaultkeepr-node/releases/latest/download/install.ps1 -OutFile install.ps1; .\\install.ps1";

interface NodeInstallBlockProps {
  lang: "en" | "fr";
}

/**
 * Installer block for the self-hosted IPFS node (vaultkeepr-node).
 *
 * Facts checked against the published installer on 2026-12-01 (release v0.1.0:
 * install.sh, install.ps1, start/stop scripts) and install.sh itself: Kubo
 * checksum verified (SHA-512), RPC 5001 and gateway 8080 bound to loopback by
 * default, `--lan` binding them to all interfaces. No version, no binary and no
 * performance figure is invented here.
 */
export function NodeInstallBlock({ lang }: NodeInstallBlockProps) {
  const isFr = lang === "fr";
  return (
    <section
      className="rounded-2xl p-6 sm:p-8"
      style={{ border: "1px solid var(--vk-border)", background: "var(--vk-bg)" }}
    >
      <h2 className="text-xl font-semibold mb-3 flex items-center gap-2" style={{ color: "var(--vk-text)" }}>
        <Download className="w-5 h-5 text-vk-accent" />
        {isFr ? "Faites tourner votre propre node IPFS" : "Run your own IPFS node"}
      </h2>
      <p className="text-sm leading-relaxed mb-5" style={{ color: "var(--vk-text-muted)" }}>
        {isFr
          ? "Installez le script vaultkeepr-node pour synchroniser votre coffre via un node que vous exécutez. Le node ne stocke que des données chiffrées."
          : "Install the vaultkeepr-node script to sync your vault through a node you run. The node stores only encrypted data."}
      </p>

      <p className="text-xs font-mono uppercase tracking-wider mb-2" style={{ color: "var(--vk-soft)" }}>
        Linux / macOS
      </p>
      <pre
        className="overflow-x-auto rounded-xl border p-4 text-xs leading-relaxed mb-4"
        style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)" }}
      >
        <code>{INSTALL_SH}</code>
      </pre>

      <p className="text-xs font-mono uppercase tracking-wider mb-2" style={{ color: "var(--vk-soft)" }}>
        Windows (PowerShell)
      </p>
      <pre
        className="overflow-x-auto rounded-xl border p-4 text-xs leading-relaxed mb-4"
        style={{ borderColor: "var(--vk-border)", background: "var(--vk-bg-subtle)" }}
      >
        <code>{INSTALL_PS1}</code>
      </pre>

      <p className="text-xs leading-relaxed" style={{ color: "var(--vk-text-muted)" }}>
        {isFr
          ? "La dernière release publie aussi les scripts de démarrage et d'arrêt. L'installeur vérifie la somme de Kubo et lie la RPC et la passerelle à la boucle locale, sauf si vous passez --lan."
          : "The latest release also publishes the start and stop scripts. The installer checks the Kubo checksum and binds the RPC and gateway to loopback unless you pass --lan."}
      </p>
    </section>
  );
}
