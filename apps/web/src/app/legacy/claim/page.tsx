"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Vault } from "@vaultkeepr/core";
import { getAddress, isAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import {
  claimLegacyOnChain,
  deriveClaimPrivateKey,
  parseClaimLink,
  type LegacyClaimLink,
} from "@vaultkeepr/legacy";
import { computeSmartAccountAddress, createVaultSmartAccount } from "@vaultkeepr/smart-account";
import { claimStatus } from "@/lib/legacyClaimStatus";
import { fetchLegacyPart, openLegacyVaultPayload, resolveLatestVaultCid } from "@/lib/legacyPart";

// The heir's page. Everything that matters happens on their own device: the private link carries the secret, the
// secret rebuilds the account key, the account key opens the encrypted part and can sign the claim. No account is
// required beforehand: the claim is a sponsored transaction; depending on how the beneficiary is designated, network fees may remain their responsibility.

const MESSAGES = {
  en: {
    title: "VaultKeepR digital legacy",
    intro: "This private link is yours alone. It opens the part of a vault that was set aside for you.",
    linkNotice:
      "The heir link gives access to the vault: only give it to someone you trust. Our server refuses access until the claim is validated, but this is a protection enforced by our server, not a guarantee from encryption: someone who holds the link and obtains the envelope by another channel could decrypt it.",
    invalid: "This link is incomplete or has been altered. Ask the person who designated you for the link again.",
    invalidHint: "A link looks like …/legacy/claim#base64url(…). Copy it whole, without cutting the end.",
    loading: "Checking the legacy…",
    accountLabel: "Your account for this legacy",
    ownerLabel: "Legacy held by",
    notActive: "This legacy is no longer active: the person who created it has withdrawn it, or it was already claimed.",
    notBeneficiary: "This link does not match a beneficiary of this legacy. Ask the person who designated you for a new link.",
    waiting: "The waiting period is not over yet. This legacy can be claimed in {days} day(s).",
    claimable: "The waiting period is over: you can claim this legacy now.",
    claimed: "This legacy has already been claimed.",
    claim: "Claim the legacy",
    ownAccount: "This legacy is registered under your own account. Claim it from that account, then come back to this link to open your part.",
    ownAccountShort:
      "The claim itself has to come from the account you gave to the owner. Once it is validated, come back to this link to open your part.",
    claiming: "Sending the claim…",
    claimDone: "Legacy claimed. The transaction is recorded under {hash}.",
    claimFailed:
      "The claim could not be sent. Try again later; your part can only be opened once the claim is validated.",
    open: "Open my part",
    opening: "Opening…",
    openFailed: "Your part could not be opened. The link may belong to another legacy, or the envelope is missing.",
    envelopeRearm:
      "This legacy envelope is not linked to a beneficiary, so it cannot be opened. The owner must arm inheritance again.",
    latestFallback:
      "The latest synced version could not be checked. Showing the version saved when the legacy was created; it may miss entries added since.",
    openedTitle: "Your part is open",
    openedSummary: "{entries} entrie(s) in this vault, last saved on {date}.",
    download: "Download this vault (unencrypted file)",
    downloadWarning: "The downloaded file contains the passwords in clear. Keep it on a device you control.",
    noInstallNote: "Depending on how the beneficiary is designated, network fees may remain the beneficiary's responsibility.",
    folder: "Folder",
  },
  fr: {
    title: "Héritage numérique VaultKeepR",
    intro: "Ce lien privé vous est destiné. Il ouvre la part d'un coffre qui a été mise de côté pour vous.",
    linkNotice:
      "Le lien héritier donne accès au coffre : ne le confiez qu'à une personne de confiance. Notre serveur refuse l'accès tant que la réclamation n'est pas validée, mais c'est une protection assurée par notre serveur, pas une garantie de chiffrement : un détenteur du lien qui obtiendrait l'enveloppe par un autre canal pourrait déchiffrer.",
    invalid: "Ce lien est incomplet ou a été modifié. Redemandez le lien à la personne qui vous a désigné(e).",
    invalidHint: "Un lien ressemble à …/legacy/claim#base64url(…). Copiez-le en entier, sans couper la fin.",
    loading: "Vérification de l'héritage…",
    accountLabel: "Votre identifiant de compte pour cet héritage",
    ownerLabel: "Héritage détenu par",
    notActive: "Cet héritage n'est plus actif : la personne qui l'a créé l'a retiré, ou il a déjà été réclamé.",
    notBeneficiary:
      "Ce lien ne correspond pas à un bénéficiaire de cet héritage. Redemandez un lien à la personne qui vous a désigné(e).",
    waiting: "Le délai d'attente n'est pas écoulé. Cet héritage sera réclamable dans {days} jour(s).",
    claimable: "Le délai d'attente est écoulé : vous pouvez réclamer cet héritage maintenant.",
    claimed: "Cet héritage a déjà été réclamé.",
    claim: "Réclamer l'héritage",
    ownAccount:
      "Cet héritage est enregistré sous votre propre identifiant de compte. Réclamez-le depuis ce compte, puis revenez sur ce lien pour ouvrir votre part.",
    ownAccountShort:
      "La réclamation doit venir de l'identifiant de compte que vous avez communiqué au propriétaire. Une fois qu'elle est validée, revenez sur ce lien pour ouvrir votre part.",
    claiming: "Envoi de la réclamation…",
    claimDone: "Héritage réclamé. La transaction est enregistrée sous {hash}.",
    claimFailed:
      "La réclamation n'a pas pu être envoyée. Réessayez plus tard ; votre part ne peut être ouverte qu'une fois la réclamation validée.",
    open: "Ouvrir ma part",
    opening: "Ouverture…",
    openFailed:
      "Votre part n'a pas pu être ouverte. Le lien appartient peut-être à un autre héritage, ou l'enveloppe est introuvable.",
    envelopeRearm:
      "Cette enveloppe d'héritage n'est pas liée à un bénéficiaire, elle ne peut donc pas être ouverte. Le propriétaire doit armer l'héritage à nouveau.",
    latestFallback:
      "La dernière version synchronisée n'a pas pu être vérifiée. La version enregistrée lors de la création de l'héritage est affichée ; elle peut ne pas contenir les entrées ajoutées depuis.",
    openedTitle: "Votre part est ouverte",
    openedSummary: "{entries} entrée(s) dans ce coffre, dernière sauvegarde le {date}.",
    download: "Télécharger ce coffre (fichier non chiffré)",
    downloadWarning: "Le fichier téléchargé contient les mots de passe en clair. Gardez-le sur un appareil que vous maîtrisez.",
    noInstallNote: "Selon le mode de désignation, des frais de réseau peuvent rester à la charge du bénéficiaire.",
    folder: "Dossier",
  },
};

type ClaimMessages = (typeof MESSAGES)["en"];

interface ClaimInfo {
  configured: boolean;
  active: boolean;
  claimed?: boolean;
  claimedBy?: string;
  isBeneficiary?: boolean;
  isClaimable?: boolean;
  envelopeCid?: string;
  daysRemaining?: number;
}

function format(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((acc, [key, value]) => acc.replace(`{${key}}`, value), template);
}

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/**
 * The beneficiary address registered on-chain for this link: the heir's own address when the owner designated
 * them by address (`beneficiaryAddress` in the link), or the account derived from the secret when designated by
 * email only. The legacy envelope bundle is indexed by this registered address, never by a distinct derived one.
 */
function registeredHeirAddress(link: LegacyClaimLink | null, derived: string | null): `0x${string}` | null {
  const candidate = link?.beneficiaryAddress ?? derived;
  if (!candidate || !isAddress(candidate)) return null;
  return getAddress(candidate);
}

export default function LegacyClaimPage() {
  const [messages, setMessages] = useState<ClaimMessages>(MESSAGES.en);
  const [link, setLink] = useState<LegacyClaimLink | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [heirAddress, setHeirAddress] = useState<string | null>(null);
  const [canSelfClaim, setCanSelfClaim] = useState(false);
  const [info, setInfo] = useState<ClaimInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimHash, setClaimHash] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [vault, setVault] = useState<Vault | null>(null);
  const [latestWarning, setLatestWarning] = useState<string | null>(null);

  useEffect(() => {
    if (navigator.language.toLowerCase().startsWith("fr")) setMessages(MESSAGES.fr);
  }, []);

  useEffect(() => {
    const parsed = parseClaimLink(window.location.href);
    if (!parsed) {
      setInvalid(true);
      return;
    }
    setLink(parsed);
    void (async () => {
      try {
        const account = privateKeyToAccount(deriveClaimPrivateKey(parsed.secret) as `0x${string}`);
        const address = await computeSmartAccountAddress(account);
        setHeirAddress(address);
        // An heir who supplied their own address keeps it on-chain: only an heir registered at the account derived
        // from the secret can claim in one click from this page.
        const registered = registeredHeirAddress(parsed, address);
        if (!registered) throw new Error("legacyErrorBeneficiaryAddress");
        setCanSelfClaim(registered.toLowerCase() === address.toLowerCase());
        const res = await fetch(
          `/api/legacy/claim-info?owner=${parsed.ownerAddress}&address=${registered}`,
        );
        if (!res.ok) throw new Error(String(res.status));
        setInfo((await res.json()) as ClaimInfo);
      } catch (e) {
        setError(e instanceof Error ? e.message : "claim-info-failed");
      }
    })();
  }, []);

  const handleClaim = useCallback(async () => {
    if (!link || !heirAddress) return;
    setClaiming(true);
    setError(null);
    try {
      const account = privateKeyToAccount(deriveClaimPrivateKey(link.secret) as `0x${string}`);
      const smartAccount = await createVaultSmartAccount({ ownerAccount: account, mode: "password" });
      const txHash = await claimLegacyOnChain(smartAccount, link.ownerAddress, { strict: true });
      setClaimHash(txHash);
      setInfo((current) => (current ? { ...current, claimed: true } : current));
    } catch {
      setError(messages.claimFailed);
    } finally {
      setClaiming(false);
    }
  }, [heirAddress, link, messages.claimFailed]);

  const handleOpen = useCallback(async () => {
    // The bundle is indexed by the beneficiary address registered on-chain, which is the heir's own address when
    // designated by address and differs from the one derived from the link secret. Use the registered one.
    const registered = registeredHeirAddress(link, heirAddress);
    if (!link || !registered || !info?.envelopeCid || info.claimed !== true) return;
    setOpening(true);
    setError(null);
    setLatestWarning(null);
    try {
      const payload = await fetchLegacyPart({
        envelopeCid: info.envelopeCid,
        secret: link.secret,
        heirAddress: registered,
      });
      const resolved = await resolveLatestVaultCid({ secret: link.secret, snapshotCid: payload.vaultCid });
      let cid = resolved.cid;
      let warning = resolved.stale;
      const fetchAndOpen = async (targetCid: string) => {
        const payloadRes = await fetch(`/api/storage/get?id=${encodeURIComponent(targetCid)}`);
        if (!payloadRes.ok) throw new Error(String(payloadRes.status));
        return openLegacyVaultPayload(payload, await payloadRes.text());
      };
      let opened: Vault;
      try {
        opened = await fetchAndOpen(cid);
      } catch (latestError) {
        if (cid === payload.vaultCid) throw latestError;
        cid = payload.vaultCid;
        warning = true;
        opened = await fetchAndOpen(cid);
      }
      setVault(opened);
      setLatestWarning(warning ? messages.latestFallback : null);
    } catch (e) {
      setError(e instanceof Error && e.message === "legacyErrorEnvelopeRearm" ? messages.envelopeRearm : messages.openFailed);
    } finally {
      setOpening(false);
    }
  }, [
    heirAddress,
    info?.claimed,
    info?.envelopeCid,
    link,
    messages.envelopeRearm,
    messages.latestFallback,
    messages.openFailed,
  ]);

  const download = useCallback(() => {
    if (!vault) return;
    const blob = new Blob([JSON.stringify(vault, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "vaultkeepr-legacy-vault.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }, [vault]);

  const displayHeirAddress = registeredHeirAddress(link, heirAddress);

  const status = useMemo(
    () =>
      claimStatus(
        info && { ...info, claimed: info.claimed === true, isClaimable: info.isClaimable === true },
        canSelfClaim,
        messages,
      ),
    [canSelfClaim, info, messages],
  );

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-zinc-900">{messages.title}</h1>
        <p className="text-sm text-zinc-600">{messages.intro}</p>
        <p
          data-testid="legacy-link-notice"
          className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
        >
          {messages.linkNotice}
        </p>
      </header>

      {invalid && (
        <section className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-medium">{messages.invalid}</p>
          <p className="mt-1 text-red-700">{messages.invalidHint}</p>
        </section>
      )}

      {!invalid && link && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-zinc-500">{messages.ownerLabel}</span>
            <code className="font-mono text-xs text-zinc-800">{shortAddress(link.ownerAddress)}</code>
          </div>
          {displayHeirAddress && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-zinc-500">{messages.accountLabel}</span>
              <code className="font-mono text-xs text-zinc-800">{shortAddress(displayHeirAddress)}</code>
            </div>
          )}
          <p className="text-xs text-zinc-500">{messages.noInstallNote}</p>
        </section>
      )}

      {!invalid && !info && !error && <p className="text-sm text-zinc-500">{messages.loading}</p>}

      {status && (
        <p
          className={
            status.tone === "ok"
              ? "rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
              : "rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          }
          data-testid="legacy-claim-status"
        >
          {status.text}
        </p>
      )}

      {claimHash && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          {format(messages.claimDone, { hash: shortAddress(claimHash) })}
        </p>
      )}

      {!invalid && info?.isBeneficiary && !canSelfClaim && !info.claimed && (
        <p className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-700">
          {messages.ownAccount}
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800" data-testid="legacy-claim-error">
          {error}
        </p>
      )}

      {latestWarning && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" data-testid="legacy-latest-warning">
          {latestWarning}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        {!invalid && info?.isBeneficiary && !info.claimed && canSelfClaim && (
          <button
            type="button"
            onClick={() => void handleClaim()}
            disabled={claiming || !info.isClaimable}
            data-testid="legacy-claim-submit"
            className="rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
          >
            {claiming ? messages.claiming : messages.claim}
          </button>
        )}
        {!invalid && info?.envelopeCid && info.claimed === true && (
          <button
            type="button"
            onClick={() => void handleOpen()}
            disabled={opening}
            data-testid="legacy-claim-open"
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:text-zinc-400"
          >
            {opening ? messages.opening : messages.open}
          </button>
        )}
      </div>

      {vault && (
        <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 bg-white p-4">
          <h2 className="text-base font-semibold text-zinc-900">{messages.openedTitle}</h2>
          <p className="text-sm text-zinc-600">
            {format(messages.openedSummary, {
              entries: String(vault.entries.length),
              date: vault.createdAt,
            })}
          </p>
          <ul className="flex flex-col divide-y divide-zinc-100">
            {vault.entries.map((entry) => (
              <li key={entry.id} className="flex flex-col gap-0.5 py-2">
                <span className="text-sm font-medium text-zinc-900">{entry.title || entry.url || entry.id}</span>
                <span className="text-xs text-zinc-500">{entry.username}</span>
                {entry.folder && (
                  <span className="text-xs text-zinc-400">
                    {messages.folder}: {entry.folder}
                  </span>
                )}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={download}
            data-testid="legacy-claim-download"
            className="self-start rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800"
          >
            {messages.download}
          </button>
          <p className="text-xs text-amber-700">{messages.downloadWarning}</p>
        </section>
      )}
    </main>
  );
}
