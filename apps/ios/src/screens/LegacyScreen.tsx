










import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  TextInput, ActivityIndicator, Alert, Share, Platform,
  type AlertButton } from
"react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import {
  ChevronLeft, Shield, HeartPulse, Users, UserPlus, Trash2,
  Link2, QrCode, AlertTriangle, Clock, Activity, Mail, Wallet,
  Check, Crown } from
"lucide-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useLocale } from "../context/LocaleContext";
import { useVault } from "../context/VaultContext";
import { useWallet } from "../context/WalletContext";
import { usePremium } from "../context/PremiumContext";
import { C, R, shadows, useThemedStyles } from "../theme";
import {
  revokeLegacyOnChain,
  sendHeartbeatOnChain,
  readLegacyFromChain,
  readBeneficiariesFromChain,
  computeHeartbeatStatus,
  isLegacyContractConfigured,
  syncBeneficiariesToIpfs,
  fetchBeneficiariesFromIpfs,
  type BeneficiaryMetaEntry,
  type BeneSyncAuthOptions,
  type ArmLegacyClaim,
  type SmartAccountLike } from
"@vaultkeepr/legacy";
import { getIdentitySmartAccount } from "@vaultkeepr/smart-account";
import { ownerProofOrNull } from "../sync/ownerProof";
import { getStoredSecretKey } from "../storage/secretKeyStorage";
import { identityFromKey } from "../sync/keyIdentity";
import {
  armLegacyOnDevice,
  clearLegacyClaims,
  dropLegacyPendingClaims,
  legacyArmErrorKey,
  loadLegacyClaims,
  promoteLegacyClaims,
  resolveCurrentVaultCid,
  saveLegacyPendingClaims,
  type LegacyClaimsRecord } from
"../sync/legacyArm";
import type { Address } from "viem";
import { LegacyModal } from "../components/LegacyModal";
import { useSecureScreen } from "../hooks/useSecureScreen";

const API_BASE = process.env.EXPO_PUBLIC_API_URL || "https://vaultkeepr.xyz";
const STORAGE_KEY = "vaultKeeperLegacyBeneficiaries";

type LegacyView = "overview" | "setup" | "status";

interface BeneficiaryEntry {
  label: string;
  email?: string;
  address?: string;
  status: "pending" | "confirmed";
}

export default function LegacyScreen() {
  const s = useThemedStyles(() => LegacyStyles());
  const { t, locale } = useLocale();
  useSecureScreen();
  const navigation = useNavigation();
  const { address } = useWallet();
  const { isPremium } = usePremium();
  const { masterPassword } = useVault();


  const getAuthOptions = React.useCallback(async (ownerAddr: string): Promise<BeneSyncAuthOptions | undefined> => {
    // Each request signs its own proof, made now with the account key: no delegation is sent.
    return { proofFor: (action) => ownerProofOrNull(ownerAddr, action) };
  }, []);


  const beneCidRef = React.useRef<string | null>(null);

  const [view, setView] = useState<LegacyView>("overview");
  const [isActive, setIsActive] = useState(false);
  const [loading, setLoading] = useState(true);


  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryEntry[]>([]);
  const [claims, setClaims] = useState<LegacyClaimsRecord | null>(null);
  const [newLabel, setNewLabel] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [delayDays, setDelayDays] = useState(90);
  const [graceDays, setGraceDays] = useState(7);
  const [activating, setActivating] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);


  const [daysRemaining, setDaysRemaining] = useState(0);
  const [lastHeartbeat, setLastHeartbeat] = useState<Date | null>(null);
  const [statusLevel, setStatusLevel] = useState<"green" | "yellow" | "red">("green");
  const [beneficiaryCount, setBeneficiaryCount] = useState(0);
  const [sendingHeartbeat, setSendingHeartbeat] = useState(false);
  const [revokePending, setRevokePending] = useState(false);


  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<"success" | "error" | "confirm" | "confirm_destructive" | "info">("info");
  const [modalTitle, setModalTitle] = useState("");
  const [modalMessage, setModalMessage] = useState("");
  const [modalConfirmText, setModalConfirmText] = useState<string | undefined>(undefined);
  const [modalCancelText, setModalCancelText] = useState<string | undefined>(undefined);

  const modalOnConfirmRef = React.useRef<(() => void) | undefined>(undefined);

  const showModal = (
  type: typeof modalType,
  title: string,
  message: string,
  onConfirm?: () => void,
  confirmText?: string,
  cancelText?: string) =>
  {
    setModalType(type);
    setModalTitle(title);
    setModalMessage(message);
    setModalConfirmText(confirmText);
    setModalCancelText(cancelText);
    modalOnConfirmRef.current = onConfirm;
    setModalVisible(true);
  };



  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).
    then((raw) => {
      if (raw) {
        const stored: BeneficiaryEntry[] = JSON.parse(raw);
        if (stored.length) setBeneficiaries(stored);
      }
    }).
    catch(() => {});
  }, []);


  useEffect(() => {
    if (beneficiaries.length > 0) {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(beneficiaries)).catch(() => {});
    }
  }, [beneficiaries]);


  const syncedOnce = React.useRef(false);
  useEffect(() => {
    if (!syncedOnce.current) {syncedOnce.current = true;return;}
    if (!isPremium || !address || !masterPassword || beneficiaries.length === 0) return;
    const sa = getIdentitySmartAccount();
    const ownerAddr = (sa?.address || address) as string;
    (async () => {
      const auth = await getAuthOptions(ownerAddr);
      syncBeneficiariesToIpfs(ownerAddr, masterPassword, beneficiaries, auth).
      then((cid: string | null) => {if (cid) beneCidRef.current = cid;}).
      catch(() => {});
    })();
  }, [beneficiaries, address, masterPassword, isPremium]);

  const refreshClaims = useCallback(async (ownerAddr: string) => {
    const record = await loadLegacyClaims(ownerAddr);
    setClaims(record);
  }, []);

  useEffect(() => {checkStatus();}, [address]);

  const checkStatus = useCallback(async () => {
    if (!address) {setLoading(false);return;}
    try {

      if (masterPassword) {
        const sa = getIdentitySmartAccount();
        const ownerAddr = (sa?.address || address) as string;
        fetchBeneficiariesFromIpfs(ownerAddr, masterPassword).
        then((remote: import("@vaultkeepr/legacy").BeneficiaryMetaEntry[] | null) => {
          if (remote && remote.length > 0) {
            setBeneficiaries(remote);
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(remote)).catch(() => {});
          }
        }).
        catch(() => {});
      }


      const sa = getIdentitySmartAccount();
      const queryAddr = (sa?.address || address) as `0x${string}`;
      refreshClaims(queryAddr).catch(() => {});

      if (isLegacyContractConfigured()) {
        const config = await readLegacyFromChain(queryAddr);
        if (config?.active) {
          const hbStatus = computeHeartbeatStatus(
            config.lastHeartbeat,
            config.delaySeconds,
            config.gracePeriodSeconds
          );
          setIsActive(true);
          setDaysRemaining(hbStatus.daysRemaining);
          setBeneficiaryCount(config.beneficiaryCount);
          setLastHeartbeat(config.lastHeartbeat ? new Date(config.lastHeartbeat * 1000) : null);
          if (hbStatus.daysRemaining > 30) setStatusLevel("green");else
          if (hbStatus.daysRemaining > 7) setStatusLevel("yellow");else
          setStatusLevel("red");




          const stored = await AsyncStorage.getItem(STORAGE_KEY);
          const parsed: BeneficiaryEntry[] = stored ? JSON.parse(stored) : [];
          if (!parsed.length && config.beneficiaryCount > 0) {
            const addresses = await readBeneficiariesFromChain(queryAddr);

            const saLower = queryAddr.toLowerCase();
            const realAddresses = addresses.filter(
              (addr) => addr.toLowerCase() !== saLower
            );
            if (realAddresses.length) {
              const onChain: BeneficiaryEntry[] = realAddresses.map((addr, i) => ({
                label: `Bénéficiaire ${i + 1}`,
                address: addr,
                status: "confirmed" as const
              }));
              setBeneficiaries(onChain);
              await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(onChain));
            }


          } else if (parsed.length) {
            setBeneficiaries(parsed);
          }

          setLoading(false);
          return;
        } else if (config !== null) {
          setIsActive(false);
          setLoading(false);
          return;
        }
      }

      const res = await fetch(`${API_BASE}/api/legacy/status?owner=${queryAddr}`);
      if (res.ok) {
        const data = await res.json();
        if (data.active) {
          setIsActive(true);
          setDaysRemaining(data.daysRemaining);
          setBeneficiaryCount(data.beneficiaryCount);
          setLastHeartbeat(data.lastHeartbeat ? new Date(data.lastHeartbeat * 1000) : null);
          if (data.daysRemaining > 30) setStatusLevel("green");else
          if (data.daysRemaining > 7) setStatusLevel("yellow");else
          setStatusLevel("red");

          if (data.beneficiaryAddresses?.length) {
            const stored = await AsyncStorage.getItem(STORAGE_KEY);
            const parsed: BeneficiaryEntry[] = stored ? JSON.parse(stored) : [];
            if (!parsed.length) {
              const onChain: BeneficiaryEntry[] = data.beneficiaryAddresses.map(
                (addr: string, i: number) => ({
                  label: `Bénéficiaire ${i + 1}`,
                  address: addr,
                  status: "confirmed" as const
                })
              );
              setBeneficiaries(onChain);
            }
          }
        }
      }
    } catch {}
    setLoading(false);
  }, [address]);

  const handleAddBeneficiary = async () => {
    const label = newLabel.trim();
    const email = newEmail.trim();
    const addr = newAddress.trim();

    if (!label) {showModal("error", t("common.error"), t("legacy.beneficiaryLabel"));return;}
    if (!email && !addr) {
      showModal("error", t("common.error"), t("legacy.contactRequired"));
      return;
    }
    if (beneficiaries.length >= 5) {
      showModal("error", t("common.error"), t("legacy.errorTooManyBeneficiaries"));
      return;
    }

    const entry: BeneficiaryEntry = {
      label,
      email: email || undefined,
      address: addr || undefined,
      status: addr ? "confirmed" : "pending"
    };

    if (email && address) {
      setSendingInvite(true);
      try {
        const ownerAddress = (getIdentitySmartAccount()?.address || address) as string;
        const proof = await ownerProofOrNull(address, "legacy-invite");
        if (!proof) {
          showModal("error", t("common.error"), t("legacy.inviteErrorProof"));
        } else {
          const res = await fetch(`${API_BASE}/api/legacy/invite`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ownerAddress,
              walletAddress: address,
              signature: proof.signature,
              message: proof.message,
              beneficiary: { email, label },
              locale
            })
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            const serverError = typeof data?.error === "string" ? data.error.toLowerCase() : "";
            let errorKey = "legacy.inviteErrorGeneric";
            if (res.status === 403 && /premium|paiement|payment/.test(serverError)) errorKey = "legacy.inviteErrorPremium";
            else if (res.status === 403 && /preuve|proof/.test(serverError)) errorKey = "legacy.inviteErrorProof";
            showModal("error", t("common.error"), t(errorKey));
          } else {
            showModal("success", t("common.success"), t("legacy.inviteSent"));
          }
        }
      } catch {
        showModal("error", t("common.error"), t("legacy.inviteErrorGeneric"));
      }
      setSendingInvite(false);
    }

    setBeneficiaries((prev) => [...prev, entry]);
    setNewLabel("");
    setNewEmail("");
    setNewAddress("");
  };

  const handleRemoveBeneficiary = (index: number) => {
    showModal(
      "confirm_destructive",
      t("legacy.removeBeneficiary"),
      t("legacy.revokeConfirm"),
      () => {
        setBeneficiaries((prev) => {
          const next = prev.filter((_, i) => i !== index);
          if (next.length === 0) AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});else
          AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
          return next;
        });
      },
      t("legacy.removeBeneficiary"),
      t("common.cancel")
    );
  };

  const handleShareInvite = async () => {
    if (!address) return;


    try {
      const proof = await ownerProofOrNull(address, "legacy-invite-token");
      if (!proof) return;
      const res = await fetch(`${API_BASE}/api/legacy/invite-token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerAddress: (getIdentitySmartAccount()?.address || address) as string,
          walletAddress: address,
          signature: proof.signature,
          message: proof.message
        })
      });
      if (!res.ok) throw new Error("invite-token");
      const data = await res.json();
      const link = data?.link as string | undefined;
      if (!link) return;
      await Share.share({ message: link, title: t("legacy.inviteLink") });
    } catch {}
  };

  const handleShareClaim = async (claim: ArmLegacyClaim) => {
    if (!claim.claimUrl) return;
    try {
      await Share.share({ message: claim.claimUrl, title: t("legacy.claimLinkShare") });
    } catch {}
  };

  const handleActivate = async () => {
    if (beneficiaries.length === 0) return;
    showModal(
      "confirm",
      t("legacy.activate"),
      isActive ? t("legacy.rearmConfirm") : t("legacy.activateConfirm"),
      async () => {
        let owner = "";
        let pendingEnvelopeCid: string | null = null;
        let revokedActive = false;
        setActivating(true);
        try {
          const sa = getIdentitySmartAccount();
          if (!sa) throw new Error("legacyErrorNoIdentity");
          if (!address) throw new Error("legacyErrorNoIdentity");
          owner = sa.address;
          const secretKey = await getStoredSecretKey();
          if (!secretKey) throw new Error("legacyErrorNoSecretKey");
          const identity = await identityFromKey(secretKey);
          if (identity.address.toLowerCase() !== address.toLowerCase()) throw new Error("legacyErrorNoIdentity");
          const vaultCid = await resolveCurrentVaultCid(address);
          if (!vaultCid) throw new Error("legacyErrorNoVaultCid");
          if (isActive) {
            const revoked = await revokeLegacyOnChain(sa);
            if (!revoked) throw new Error("legacyErrorRevocation");
            revokedActive = true;
            await clearLegacyClaims(owner);
            setClaims(null);
          }
          const result = await armLegacyOnDevice({
            ownerAddress: sa.address as Address,
            walletAddress: identity.address as Address,
            vaultSecretKeyHex: secretKey,
            vaultCid,
            delayDays,
            gracePeriodDays: graceDays,
            beneficiaries: beneficiaries.map((b) => ({
              label: b.label,
              email: b.email,
              address: b.address && /^0x[0-9a-fA-F]{40}$/.test(b.address) ? (b.address as Address) : undefined
            })),
            signMessage: (message) => identity.signMessage({ message }),
            smartAccount: sa as unknown as SmartAccountLike,
            onEnvelopeReady: async ({ envelopeCid, claims: readyClaims }) => {
              const saved = await saveLegacyPendingClaims(owner, envelopeCid, readyClaims);
              if (!saved) throw new Error("legacyErrorClaimsNotSaved");
              pendingEnvelopeCid = envelopeCid;
            },
            registration: {
              onOutcome: (outcome) => {
                if (pendingEnvelopeCid && (outcome.kind === "refused-before-submit" || outcome.kind === "confirmed-revert")) {
                  void dropLegacyPendingClaims(owner, pendingEnvelopeCid);
                }
              }
            }
          });
          await promoteLegacyClaims(owner, result.envelopeCid);
          const stored = await loadLegacyClaims(owner);
          setClaims(stored);
          setIsActive(true);
          setBeneficiaryCount(beneficiaries.length);
          showModal("success", t("common.success"), t("legacy.activateSuccess"));
          checkStatus();
        } catch (error) {
          if (revokedActive) {
            setIsActive(false);
            showModal("error", t("common.error"), t("legacy.errorRearmRevoked"));
            checkStatus();
          } else {
            const key = legacyArmErrorKey(error);
            const translated = t(key);
            showModal("error", t("common.error"), translated === key ? t("legacy.errorActivation") : translated);
          }
        } finally {
          setActivating(false);
        }
      },
      t("legacy.activate"),
      t("common.cancel")
    );
  };

  const handleRevoke = () => {
    showModal(
      "confirm_destructive",
      t("legacy.revoke"),
      t("legacy.revokeConfirm"),
      async () => {
        setRevokePending(true);
        try {
          const sa = getIdentitySmartAccount();
          if (!sa) {
            showModal("error", t("common.error"), t("legacy.errorSmartAccountNotReady"));
            return;
          }
          const txHash = await revokeLegacyOnChain(sa);
          if (!txHash) {
            showModal("error", t("common.error"), t("legacy.errorRevocation"));
            return;
          }
          setBeneficiaries([]);
          await AsyncStorage.removeItem(STORAGE_KEY);
          setClaims(null);
          await clearLegacyClaims(sa.address);
          setIsActive(false);
          showModal("success", t("common.success"), t("legacy.inactive"), () => {
            setView("overview");
          });
        } catch (error: any) {
          showModal("error", t("common.error"), error.message);
        } finally {
          setRevokePending(false);
        }
      },
      t("legacy.revoke"),
      t("common.cancel")
    );
  };

  const handleSendHeartbeat = async () => {
    setSendingHeartbeat(true);
    try {
      const sa = getIdentitySmartAccount();
      if (!sa) {
        showModal("error", t("common.error"), t("legacy.errorSmartAccountNotReady"));
        return;
      }
      const txHash = await sendHeartbeatOnChain(sa);
      if (txHash) {
        showModal("success", t("common.success"), t("legacy.heartbeat"), () => {
          checkStatus();
        });
      } else {
        showModal("success", t("common.success"), t("legacy.heartbeatCooldown"));
      }
    } catch (error: any) {
      const msg = error?.message || String(error);
      if (msg.includes("HeartbeatCooldown") || msg.includes("0x80cb55e2")) {
        showModal("success", t("common.success"), t("legacy.heartbeatCooldown"));
      } else {
        showModal("error", t("common.error"), msg);
      }
    } finally {
      setSendingHeartbeat(false);
    }
  };

  const formatAddress = (addr: string) => `${addr.slice(0, 6)}…${addr.slice(-4)}`;
  const statusColor = statusLevel === "green" ? "#34d399" : statusLevel === "yellow" ? "#fbbf24" : "#ef4444";

  if (loading) {
    return (
      <SafeAreaView style={s.safe} edges={["top"]}>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator color={C.accent} size="large" />
        </View>
      </SafeAreaView>);

  }

  if (!isPremium && !isActive) {
    return (
      <SafeAreaView style={s.safe} edges={["top"]}>
        <View style={s.header}>
          <TouchableOpacity
            style={s.backButton}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <ChevronLeft size={22} color={C.accent} />
            <Text style={s.backButtonText}>{t("common.back")}</Text>
          </TouchableOpacity>
          <Text style={s.title}>{t("legacy.title")}</Text>
        </View>
        <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent}>
          <View style={s.heroContainer}>
            <View style={s.heroIcon}>
              <Shield size={30} color={C.textMuted} strokeWidth={1.5} />
            </View>
            <Text style={s.heroTitle}>{t("legacy.premiumRequired")}</Text>
            <Text style={s.heroDesc}>{t("legacy.premiumRequiredDescription")}</Text>
          </View>
          <TouchableOpacity style={s.primaryBtn} onPress={() => (navigation as any).navigate("Premium")}>
            <Text style={s.primaryBtnText}>{t("premium.title")}</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>);
  }

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      {}
      <View style={s.header}>
        <TouchableOpacity
          style={s.backButton}
          onPress={view === "overview" ? () => navigation.goBack() : () => setView("overview")}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
          
          <ChevronLeft size={22} color={C.accent} />
          <Text style={s.backButtonText}>{t("common.back")}</Text>
        </TouchableOpacity>
        <Text style={s.title}>{t("legacy.title")}</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent}>

        {}
        {view === "overview" &&
        <>
            {}
            <View style={s.heroContainer}>
              <View style={s.heroIcon}>
                <Shield size={30} color={C.textMuted} strokeWidth={1.5} />
              </View>
              <Text style={s.heroTitle}>{t("legacy.title")}</Text>
              <Text style={s.heroDesc}>{t("legacy.description")}</Text>
            </View>

            {!isPremium && isActive ? (
              <View style={s.card}>
                <Text style={s.cardMuted}>{t("legacy.premiumExistingReadOnly")}</Text>
              </View>
            ) : null}

            {isActive ?
          <>
                {}
                <View style={[s.card, { borderColor: statusColor + "40" }]}>
                  <View style={s.cardRow}>
                    <Text style={s.cardLabel}>{t("legacy.status")}</Text>
                    <View style={[s.badge, { backgroundColor: statusColor + "20" }]}>
                      <Text style={[s.badgeText, { color: statusColor }]}>{t("legacy.active")}</Text>
                    </View>
                  </View>

                  <View style={s.progressTrack}>
                    <View style={[s.progressFill, {
                  width: `${Math.max(5, Math.min(100, daysRemaining / delayDays * 100))}%` as any,
                  backgroundColor: statusColor
                }]} />
                  </View>

                  <View style={s.cardRow}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Clock size={13} color={C.textMuted} />
                      <Text style={s.cardMuted}>{daysRemaining} {t("legacy.daysRemaining")}</Text>
                    </View>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Users size={13} color={C.textMuted} />
                      <Text style={s.cardMuted}>{beneficiaryCount} {t("legacy.beneficiaries")}</Text>
                    </View>
                  </View>

                  {lastHeartbeat &&
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                      <Activity size={13} color={C.textMuted} />
                      <Text style={s.cardMuted}>
                        {t("legacy.lastHeartbeat")}: {lastHeartbeat.toLocaleDateString()}
                      </Text>
                    </View>
              }

                  <View style={[s.statusMessage, { backgroundColor: statusColor + "10", borderColor: statusColor + "30" }]}>
                    <Text style={[s.statusMessageText, { color: statusColor }]}>
                      {statusLevel === "green" ? t("legacy.statusGreen") :
                  statusLevel === "yellow" ? t("legacy.statusYellow") :
                  t("legacy.statusRed")}
                    </Text>
                  </View>
                </View>

                {}
                {isPremium ? (
                  <TouchableOpacity style={s.actionBtn} onPress={handleSendHeartbeat} disabled={sendingHeartbeat}>
                    <View style={[s.actionIcon, { backgroundColor: "rgba(52,211,153,0.12)" }]}>
                      {sendingHeartbeat ?
                  <ActivityIndicator color="#34d399" size="small" /> :
                  <HeartPulse size={18} color="#34d399" />}
                    </View>
                    <Text style={s.actionBtnText}>{t("legacy.sendHeartbeat")}</Text>
                  </TouchableOpacity>
                ) : null}

                {}
                <TouchableOpacity style={s.actionBtn} onPress={() => setView("setup")}>
                  <View style={[s.actionIcon, { backgroundColor: C.accentSoft }]}>
                    <Users size={18} color={C.accent} />
                  </View>
                  <Text style={s.actionBtnText}>{t("legacy.beneficiaries")}</Text>
                </TouchableOpacity>

                {}
                <TouchableOpacity style={[s.actionBtn, s.dangerBtn]} onPress={handleRevoke} disabled={revokePending}>
                  <View style={[s.actionIcon, { backgroundColor: "rgba(239,68,68,0.12)" }]}>
                    {revokePending ?
                <ActivityIndicator color="#ef4444" size="small" /> :
                <AlertTriangle size={18} color="#ef4444" />}
                  </View>
                  <Text style={[s.actionBtnText, { color: "#ef4444" }]}>{t("legacy.revoke")}</Text>
                </TouchableOpacity>
              </> :

          <TouchableOpacity style={s.primaryBtn} onPress={() => setView("setup")}>
                <Shield size={18} color="#fff" style={{ marginRight: 8 }} />
                <Text style={s.primaryBtnText}>{t("legacy.setup")}</Text>
              </TouchableOpacity>
          }

            {}
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>{t("legacy.incomingTitle")}</Text>
            </View>
            <View style={s.card}>
              <Text style={s.cardMuted}>{t("legacy.incomingDescription")}</Text>
            </View>
          </>
        }

        {}
        {view === "setup" &&
        <>
            <Text style={s.sectionTitle}>
              {t("legacy.beneficiaries")} ({beneficiaries.length}/5)
            </Text>

            {}
            {beneficiaries.map((b, i) =>
          <View key={i} style={s.beneficiaryRow}>
                <View style={[s.statusDot, { backgroundColor: b.status === "confirmed" ? "#34d399" : "#fbbf24" }]} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Text style={s.beneficiaryLabel}>{b.label}</Text>
                    <View style={[s.badge, {
                  backgroundColor: b.status === "confirmed" ? "rgba(52,211,153,0.15)" : "rgba(251,191,36,0.15)"
                }]}>
                      <Text style={[s.badgeText, { color: b.status === "confirmed" ? "#34d399" : "#fbbf24" }]}>
                        {t(b.status === "confirmed" ? "legacy.statusConfirmed" : "legacy.statusPending")}
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 }}>
                    {b.address ?
                <><Wallet size={11} color={C.textMuted} /><Text style={s.beneficiaryAddress}>{formatAddress(b.address)}</Text></> :
                b.email ?
                <><Mail size={11} color={C.textMuted} /><Text style={s.beneficiaryAddress}>{b.email}</Text></> :
                null}
                  </View>
                </View>
                {isPremium ? (
                  <TouchableOpacity disabled={isActive} onPress={() => handleRemoveBeneficiary(i)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Trash2 size={18} color="#ef4444" />
                  </TouchableOpacity>
                ) : null}
              </View>
          )}

            {}
            {isPremium && !isActive && beneficiaries.length < 5 &&
          <View style={s.card}>
                <TextInput
              style={s.input}
              placeholder={`${t("legacy.beneficiaryLabel")} *`}
              placeholderTextColor={C.textMuted}
              value={newLabel}
              onChangeText={setNewLabel} />
            

                <View style={[s.inputRow, { marginTop: 8 }]}>
                  <Mail size={16} color={C.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder={t("legacy.contactEmail")}
                placeholderTextColor={C.textMuted}
                value={newEmail}
                onChangeText={setNewEmail}
                keyboardType="email-address"
                autoCapitalize="none" />
              
                </View>

                <View style={[s.inputRow, { marginTop: 8 }]}>
                  <Wallet size={16} color={C.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                style={[s.input, { flex: 1 }]}
                placeholder={t("legacy.contactAddress")}
                placeholderTextColor={C.textMuted}
                value={newAddress}
                onChangeText={setNewAddress}
                autoCapitalize="none"
                autoCorrect={false} />
              
                </View>

                <Text style={s.requiredHint}>{t("legacy.contactRequired")}</Text>

                <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                  <TouchableOpacity
                style={[s.smallBtn, { flex: 1, opacity: sendingInvite ? 0.6 : 1 }]}
                onPress={handleAddBeneficiary}
                disabled={sendingInvite}>
                
                    {sendingInvite ?
                <ActivityIndicator color={C.accent} size="small" /> :
                <><UserPlus size={15} color={C.accent} /><Text style={[s.smallBtnText, { marginLeft: 6 }]}>{t("legacy.addBeneficiary")}</Text></>}
                  </TouchableOpacity>

                  <TouchableOpacity style={s.smallBtn} onPress={handleShareInvite}>
                    <Link2 size={16} color={C.accent} />
                  </TouchableOpacity>

                  <TouchableOpacity style={s.smallBtn} onPress={() => (navigation as any).navigate("SyncScanner")}>
                    <QrCode size={16} color={C.accent} />
                  </TouchableOpacity>
                </View>
              </View>
          }

            {claims && claims.claims.length > 0 &&
            <>
              <View style={s.sectionHeader}>
                <Text style={s.sectionTitle}>{t("legacy.claimsTitle")}</Text>
              </View>
              <Text style={s.cardMuted}>{t("legacy.claimsHint")}</Text>
              {claims.claims.map((claim) =>
                <View key={claim.address} style={s.card}>
                  <Text style={s.beneficiaryLabel}>{claim.label}</Text>
                  <Text style={s.beneficiaryAddress}>{claim.email ?? claim.claimUrl ?? ""}</Text>
                  {claim.claimUrl ?
                    <TouchableOpacity style={[s.smallBtn, { marginTop: 8, alignSelf: "flex-start" }]} onPress={() => handleShareClaim(claim)}>
                      <Link2 size={14} color={C.accent} />
                      <Text style={[s.smallBtnText, { marginLeft: 6 }]}>{t("legacy.claimLinkShare")}</Text>
                    </TouchableOpacity> : null}
                </View>
              )}
            </>
            }

            {isPremium ? (
              <>
            {}
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>{t("legacy.delay")}</Text>
            </View>
            <View style={s.card}>
              <Text style={s.cardMuted}>{t("legacy.delayDescription")}</Text>
              <View style={s.sliderRow}>
                <TouchableOpacity onPress={() => setDelayDays(Math.max(30, delayDays - 30))} style={s.sliderBtn}>
                  <Text style={s.sliderBtnText}>−</Text>
                </TouchableOpacity>
                <View style={{ flex: 1, alignItems: "center" }}>
                  <Text style={s.sliderValue}>{delayDays} {t("legacy.days")}</Text>
                </View>
                <TouchableOpacity onPress={() => setDelayDays(Math.min(730, delayDays + 30))} style={s.sliderBtn}>
                  <Text style={s.sliderBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {}
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>{t("legacy.gracePeriod")}</Text>
            </View>
            <View style={s.card}>
              <Text style={s.cardMuted}>{t("legacy.gracePeriodDescription")}</Text>
              <View style={s.sliderRow}>
                <TouchableOpacity onPress={() => setGraceDays(Math.max(3, graceDays - 1))} style={s.sliderBtn}>
                  <Text style={s.sliderBtnText}>−</Text>
                </TouchableOpacity>
                <View style={{ flex: 1, alignItems: "center" }}>
                  <Text style={s.sliderValue}>{graceDays} {t("legacy.days")}</Text>
                </View>
                <TouchableOpacity onPress={() => setGraceDays(Math.min(30, graceDays + 1))} style={s.sliderBtn}>
                  <Text style={s.sliderBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {}
            <TouchableOpacity
            style={[s.primaryBtn, { marginTop: 20, opacity: beneficiaries.length === 0 ? 0.5 : 1 }]}
            onPress={handleActivate}
            disabled={beneficiaries.length === 0 || activating}>
            
              {activating ?
            <ActivityIndicator color="#fff" /> :
            <><Shield size={18} color="#fff" style={{ marginRight: 8 }} /><Text style={s.primaryBtnText}>{t("legacy.activate")}</Text></>}
            </TouchableOpacity>
              </>
            ) : null}
          </>
        }
      </ScrollView>
      <LegacyModal
        visible={modalVisible}
        type={modalType}
        title={modalTitle}
        message={modalMessage}
        confirmText={modalConfirmText}
        cancelText={modalCancelText}
        loading={activating || revokePending}
        onConfirm={() => {
          setModalVisible(false);
          if (modalOnConfirmRef.current) modalOnConfirmRef.current();
        }}
        onCancel={() => setModalVisible(false)} />
      
    </SafeAreaView>);

}

const LegacyStyles = () => StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 12,
    minHeight: 56,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: C.surface,
    ...(Platform.OS === "ios" ? shadows.header : { elevation: 4 })
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minWidth: 44,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12
  },
  backButtonText: { color: C.accent, fontSize: 17, fontWeight: "600" },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
    flex: 1,
    textAlign: "center",
    marginRight: 44
  },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 60 },


  heroContainer: { alignItems: "center", marginBottom: 24, paddingTop: 8 },
  heroIcon: {
    width: 64, height: 64, borderRadius: 20,
    backgroundColor: C.accentSoft,
    alignItems: "center", justifyContent: "center",
    marginBottom: 12
  },
  heroTitle: { fontSize: 20, fontWeight: "800", color: C.text, marginBottom: 6 },
  heroDesc: { fontSize: 13, color: C.textMuted, textAlign: "center", lineHeight: 20, paddingHorizontal: 16 },


  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    padding: 16,
    marginBottom: 12
  },
  cardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8
  },
  cardLabel: { fontSize: 14, fontWeight: "700", color: C.text },
  cardMuted: { fontSize: 12, color: C.textMuted, lineHeight: 18 },


  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: "700" },


  progressTrack: {
    height: 6, borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.06)",
    marginBottom: 8, overflow: "hidden"
  },
  progressFill: { height: "100%", borderRadius: 3 },


  statusMessage: { borderWidth: 1, borderRadius: R.sm, padding: 10, marginTop: 8 },
  statusMessageText: { fontSize: 12, fontWeight: "600", textAlign: "center" },


  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    marginBottom: 8
  },
  actionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  actionBtnText: { fontSize: 15, fontWeight: "600", color: C.text },
  dangerBtn: { borderColor: "rgba(239,68,68,0.2)" },


  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.accent,
    borderRadius: R.md,
    paddingVertical: 16,
    marginBottom: 24,
    ...(Platform.OS === "ios" ? shadows.primaryBtn : { elevation: 4 })
  },
  primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 17 },


  sectionHeader: { marginTop: 16, marginBottom: 8 },
  sectionTitle: {
    fontSize: 13, fontWeight: "700", color: C.textMuted,
    textTransform: "uppercase", letterSpacing: 0.5
  },


  beneficiaryRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.md,
    marginBottom: 8
  },
  beneficiaryLabel: { fontSize: 14, fontWeight: "600", color: C.text },
  beneficiaryAddress: {
    fontSize: 12, color: C.textMuted,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace"
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  inputRow: { flexDirection: "row" as const, alignItems: "center" as const },
  requiredHint: { fontSize: 11, color: C.textMuted, fontStyle: "italic" as const, marginTop: 6 },


  input: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.sm,
    padding: 14,
    fontSize: 14,
    color: C.text
  },


  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.sm,
    backgroundColor: "rgba(255,255,255,0.02)"
  },
  smallBtnText: { color: C.accent, fontWeight: "700", fontSize: 13 },


  sliderRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },
  sliderBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center", justifyContent: "center"
  },
  sliderBtnText: { fontSize: 20, fontWeight: "700", color: C.accent },
  sliderValue: { fontSize: 18, fontWeight: "800", color: C.text }
});