"use client";

import { useEffect, useMemo, useState } from "react";
import { isAddress } from "viem";

const MESSAGES = {
  en: {
    title: "VaultKeepR Digital Legacy",
    subtitle: "You have been designated as a beneficiary of a VaultKeepR digital legacy.",
    statusTitle: "Legacy status",
    notActive: "This legacy is not active (yet). The owner has not activated the dead man's switch, or it has been revoked.",
    daysRemaining: "Days of inactivity before the legacy becomes claimable",
    claimed: "This legacy has already been claimed.",
    graceNote: "The grace period has started — the legacy becomes claimable soon.",
    checkTitle: "Check your claim",
    privateLinkNote:
      "If the person who designated you handed you a private link, open it: it claims the legacy and, once the claim is validated, opens your part for you, with nothing to install.",
    linkNotice:
      "The heir link gives access to the vault: only give it to someone you trust. Our server refuses access until the claim is validated, but this is a protection enforced by our server, not a guarantee from encryption: someone who holds the link and obtains the envelope by another channel could decrypt it.",
    addressLabel: "The account identifier registered for you",
    addressPlaceholder: "0x…",
    check: "Check",
    checking: "Checking…",
    claimReady:
      "This legacy is claimable. The claim itself is sent from the account identifier registered for you: the transaction data below is what your account signs. Depending on how the beneficiary is designated, network fees may remain the beneficiary's responsibility. Once the claim is validated, use the private link the owner handed you to open the encrypted part.",
    calldataLabel: "Transaction data",
    envelopeLabel: "Encrypted envelope (content identifier)",
    copy: "Copy",
    copied: "Copied",
    notBeneficiary: "This address is not registered as a beneficiary of this legacy.",
    notClaimable: "The inactivity delay has not elapsed yet.",
    alreadyClaimed: "This legacy has already been claimed.",
    invalid: "This invite link is invalid or has expired.",
    loading: "Loading…",
    contractUnconfigured: "The legacy contract is not configured on this deployment. Contact support."
  },
  fr: {
    title: "Héritage numérique VaultKeepR",
    subtitle: "Vous avez été désigné(e) bénéficiaire d'un héritage numérique VaultKeepR.",
    statusTitle: "Statut de l'héritage",
    notActive: "Cet héritage n'est pas actif (encore). Le propriétaire n'a pas activé le dead man's switch, ou il a été révoqué.",
    daysRemaining: "Jours d'inactivité avant que l'héritage soit réclamable",
    claimed: "Cet héritage a déjà été réclamé.",
    graceNote: "La période de grâce a commencé — l'héritage devient bientôt réclamable.",
    checkTitle: "Vérifier votre réclamation",
    privateLinkNote:
      "Si la personne qui vous a désigné(e) vous a remis un lien privé, ouvrez-le : il réclame l'héritage et, une fois la réclamation validée, ouvre votre part, sans rien à installer.",
    linkNotice:
      "Le lien héritier donne accès au coffre : ne le confiez qu'à une personne de confiance. Notre serveur refuse l'accès tant que la réclamation n'est pas validée, mais c'est une protection assurée par notre serveur, pas une garantie de chiffrement : un détenteur du lien qui obtiendrait l'enveloppe par un autre canal pourrait déchiffrer.",
    addressLabel: "L'identifiant de compte enregistré pour vous",
    addressPlaceholder: "0x…",
    check: "Vérifier",
    checking: "Vérification…",
    claimReady:
      "Cet héritage est réclamable. La réclamation est envoyée depuis l'identifiant de compte enregistré pour vous : les données ci-dessous sont ce que votre compte signe. Selon le mode de désignation, des frais de réseau peuvent rester à la charge du bénéficiaire. Une fois la réclamation validée, utilisez le lien privé que le propriétaire vous a remis pour ouvrir la part chiffrée.",
    calldataLabel: "Données de transaction",
    envelopeLabel: "Enveloppe chiffrée (identifiant de contenu)",
    copy: "Copier",
    copied: "Copié",
    notBeneficiary: "Cette adresse n'est pas enregistrée comme bénéficiaire de cet héritage.",
    notClaimable: "Le délai d'inactivité n'est pas encore écoulé.",
    alreadyClaimed: "Cet héritage a déjà été réclamé.",
    invalid: "Ce lien d'invitation est invalide ou a expiré.",
    loading: "Chargement…",
    contractUnconfigured: "Le contrat d'héritage n'est pas configuré sur ce déploiement. Contactez le support."
  }
};

type InviteMessages = (typeof MESSAGES)["en"];

interface LegacyStatus {
  active: boolean;
  configured: boolean;
  claimed?: boolean;
  daysRemaining?: number | null;
  isInGracePeriod?: boolean;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">{label}</span>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-800">
          {value}
        </code>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(value).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
          className="shrink-0 rounded-md border border-zinc-300 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
        >
          {copied ? MESSAGES.en.copied : MESSAGES.en.copy}
        </button>
      </div>
    </div>
  );
}

export default function LegacyInvitePage() {
  const [messages, setMessages] = useState<InviteMessages>(MESSAGES.en);
  const [ownerAddress, setOwnerAddress] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [beneficiaryAddress, setBeneficiaryAddress] = useState("");
  const [checking, setChecking] = useState(false);
  const [claim, setClaim] = useState<{ envelopeCid: string; calldata: string; contractAddress: string } | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

  useEffect(() => {
    if (navigator.language.toLowerCase().startsWith("fr")) setMessages(MESSAGES.fr);
  }, []);

  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    let owner: string | null = null;
    if (hash.startsWith("base64(")) {
      try {
        const payload = JSON.parse(atob(hash.slice(7, -1))) as { o?: string };
        if (payload.o && isAddress(payload.o)) owner = payload.o;
      } catch {
        owner = null;
      }
    } else if (hash) {
      void fetch(`/api/legacy/invite-token?token=${encodeURIComponent(hash)}`)
        .then(async (res) => (res.ok ? ((await res.json()) as { ownerAddress?: string }) : null))
        .then((data) => {
          if (data?.ownerAddress && isAddress(data.ownerAddress)) setOwnerAddress(data.ownerAddress);
          else setInvalid(true);
        })
        .catch(() => setInvalid(true));
      return;
    }
    if (owner) setOwnerAddress(owner);
    else setInvalid(true);
  }, []);

  useEffect(() => {
    if (!ownerAddress) return;
    void fetch(`/api/legacy/status?owner=${ownerAddress}`)
      .then(async (res) => (res.ok ? ((await res.json()) as LegacyStatus) : null))
      .then((data) => {
        if (data) setStatus(data);
        else setStatusError(messages.loading);
      })
      .catch(() => setStatusError(messages.loading));
  }, [ownerAddress, messages]);

  const handleCheck = async () => {
    if (!ownerAddress || !isAddress(beneficiaryAddress) || checking) return;
    setChecking(true);
    setClaim(null);
    setClaimError(null);
    try {
      const res = await fetch("/api/legacy/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ beneficiaryAddress, ownerAddress })
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        envelopeCid?: string;
        calldata?: string;
        contractAddress?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const err = data.error ?? "";
        setClaimError(
          err.toLowerCase().includes("not registered") || err.toLowerCase().includes("bénéficiaire")
            ? messages.notBeneficiary
            : err.toLowerCase().includes("not yet claimable") || err.toLowerCase().includes("pas encore")
              ? messages.notClaimable
              : err.toLowerCase().includes("déjà") || err.toLowerCase().includes("already")
                ? messages.alreadyClaimed
                : err || messages.invalid
        );
        return;
      }
      setClaim({ envelopeCid: data.envelopeCid ?? "", calldata: data.calldata ?? "", contractAddress: data.contractAddress ?? "" });
    } catch {
      setClaimError(messages.invalid);
    } finally {
      setChecking(false);
    }
  };

  const statusBody = useMemo(() => {
    if (!status) return null;
    if (!status.configured) return <p className="text-sm text-amber-600">{messages.contractUnconfigured}</p>;
    if (!status.active) return <p className="text-sm text-zinc-600">{messages.notActive}</p>;
    if (status.claimed) return <p className="text-sm text-zinc-600">{messages.claimed}</p>;
    return (
      <div className="flex flex-col gap-1 text-sm text-zinc-700">
        <p>
          <span className="font-medium">{messages.daysRemaining} :</span> {status.daysRemaining ?? "?"}
        </p>
        {status.isInGracePeriod ? <p className="text-amber-600">{messages.graceNote}</p> : null}
      </div>
    );
  }, [status, messages]);

  return (
    <main className="mx-auto flex min-h-[100dvh] w-full max-w-2xl flex-col justify-center gap-6 px-6 py-16">
      <div className="flex flex-col gap-2 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">{messages.title}</h1>
        <p className="text-sm text-zinc-600">{messages.subtitle}</p>
        <p className="text-sm text-zinc-600">{messages.privateLinkNote}</p>
        <p
          data-testid="legacy-link-notice"
          className="rounded-md border border-amber-200 bg-amber-50 p-3 text-left text-xs text-amber-900"
        >
          {messages.linkNotice}
        </p>
      </div>

      {invalid ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-vk-accent">
          {messages.invalid}
        </p>
      ) : !ownerAddress ? (
        <p className="text-center text-sm text-zinc-500">{messages.loading}</p>
      ) : (
        <>
          <section className="rounded-lg border border-zinc-200 p-5">
            <h2 className="mb-3 text-base font-semibold text-zinc-900">{messages.statusTitle}</h2>
            {statusError ? <p className="text-sm text-vk-accent">{statusError}</p> : statusBody}
          </section>

          <section className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-5">
            <h2 className="text-base font-semibold text-zinc-900">{messages.checkTitle}</h2>
            <label className="flex flex-col gap-1 text-sm font-medium text-zinc-800">
              {messages.addressLabel}
              <input
                type="text"
                value={beneficiaryAddress}
                onChange={(e) => {
                  setBeneficiaryAddress(e.target.value);
                  setClaimError(null);
                }}
                placeholder={messages.addressPlaceholder}
                spellCheck={false}
                className="rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-300"
              />
            </label>
            <button
              type="button"
              data-testid="legacy-claim-check"
              disabled={checking || !isAddress(beneficiaryAddress)}
              onClick={() => void handleCheck()}
              className="self-start rounded-md bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-50"
            >
              {checking ? messages.checking : messages.check}
            </button>
            {claimError ? (
              <p role="alert" data-testid="legacy-claim-error" className="text-sm text-vk-accent">
                {claimError}
              </p>
            ) : null}
            {claim ? (
              <div data-testid="legacy-claim-result" className="flex flex-col gap-3 rounded-md border border-emerald-200 bg-emerald-50 p-4">
                <p className="text-sm text-emerald-800">{messages.claimReady}</p>
                <p className="font-mono text-xs text-emerald-900">{claim.contractAddress}</p>
                <CopyRow label={messages.calldataLabel} value={claim.calldata} />
                {claim.envelopeCid ? <CopyRow label={messages.envelopeLabel} value={claim.envelopeCid} /> : null}
              </div>
            ) : null}
          </section>
        </>
      )}
    </main>
  );
}
