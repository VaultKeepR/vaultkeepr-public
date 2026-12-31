import { markPostSyncPending } from "../components/PostSyncPrfPrompt";
import { evaluatePairPrfCoverageFromStorage } from "../lib/pairPrfCoverage";
import { getCachedPassword } from "../lib/getCachedPassword";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode } from
"react";
import { PromptDialog } from "../components/PromptDialog";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { useLocale } from "./LocaleContext";
import type { VaultEntry, VaultEntryDraft } from "../types";
import type { Identity } from "../types";
import type { GroupId, SortFilter } from "../types";
import { DEFAULT_GROUP } from "../types";
import {
  entryToIdentity,
  migrateEntries,
  entryMatchesTab,
  getCurrentPageHost,
  isWebPage,
  isIdentityFolder } from
"../lib/entries";
import { parseOurExportToEntries } from "../lib/importExport";
import {
  createEmptyVault,
  createExportPayload,
  exportEncryptedVault,
  encryptPgpContent,
  isEncryptedExport,
  importEncryptedVault,
  importFromPgp,
  importProtonPassJson,
  isProtonPassExport,
  importBitwardenJson,
  isBitwardenJson,
  importCsv,
  import1PasswordPif,
  isOnePasswordPif,
  mergeImportedEntries,
  deduplicateEntries } from
"@vaultkeepr/core";
import { fetchVaultFromPage } from "../lib/vault";
import { sendMessage, sendMessageToTab } from "../lib/chromeMessaging";
import { toast } from "sonner";
import type { PremiumTier } from "@vaultkeepr/premium";
import { useIdentity } from "@vaultkeepr/smart-account";
import { usePremium } from "../hooks/usePremium";

import { logger } from "@vaultkeepr/logger";
type ViewMode = "entries" | "identities";

interface VaultContextValue {
  entries: VaultEntry[];
  setEntries: (entries: VaultEntry[]) => Promise<void>;
  locked: boolean;
  setLocked: (locked: boolean) => Promise<void>;
  currentTabUrl: string;
  selectedEntryId: string | null;
  setSelectedEntryId: (id: string | null) => void;
  currentGroup: GroupId;
  setCurrentGroup: (g: GroupId) => void;
  sortFilter: SortFilter;
  setSortFilter: (f: SortFilter) => void;
  customGroupFilter: string;
  setCustomGroupFilter: (g: string) => void;
  customFolders: string[];
  setCustomFolders: (folders: string[]) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  showAllIdentifiers: boolean;
  setShowAllIdentifiers: (v: boolean) => void;
  showFavoritesOnly: boolean;
  setShowFavoritesOnly: (v: boolean) => void;
  selectedTag: string | null;
  setSelectedTag: (t: string | null) => void;
  viewMode: ViewMode;
  setViewMode: (v: ViewMode) => void;
  addFormOpen: boolean;
  setAddFormOpen: (v: boolean) => void;
  editFormOpen: boolean;
  setEditFormOpen: (v: boolean) => void;
  editEntryId: string | null;
  setEditEntryId: (id: string | null) => void;
  identityFormOpen: boolean;
  setIdentityFormOpen: (v: boolean) => void;
  selectedIdentityIndex: number;
  setSelectedIdentityIndex: (i: number) => void;
  identities: Identity[];
  filteredEntries: VaultEntry[];
  selectedEntry: VaultEntry | null;
  selectedIdentity: Identity | null;
  pageHost: string;
  matchingCount: number;
  showEmptySiteMessage: boolean;
  isOnSiteWithDomain: boolean;
  offerIpfsSave: () => Promise<void>;
  deleteEntry: (entry: VaultEntry) => Promise<boolean>;
  addOrUpdateEntry: (entry: VaultEntryDraft) => Promise<boolean>;
  saveFeedback: {type: "ipfs" | "local";message: string;} | null;
  clearSaveFeedback: () => void;
  fillCredentials: (
  username: string,
  password: string,
  entry?: VaultEntry)
  => Promise<void>;


  fillBusy: boolean;
  fillIdentity: (identity: Identity) => Promise<void>;
  recordEntryUse: (entry: VaultEntry) => void;
  lockVault: () => Promise<void>;
  exportVault: () => void;
  exportVaultEncrypted: () => Promise<void>;
  exportVaultPgp: () => Promise<void>;
  importVaultFile: (file: File) => Promise<void>;
  deduplicateVault: () => Promise<number>;
  address: string | undefined;
  needsReUnlock: boolean;
  setNeedsReUnlock: (v: boolean) => void;
  refreshIdentity: () => Promise<void>;
  isPremium: boolean;
  tier: PremiumTier;
  saveToIpfs: (
  password: string,
  opts?: {forceOverwrite?: boolean;})
  => Promise<{
    ok: boolean;
    cid?: string;
    error?: string;
    remoteNewer?: boolean;
  }>;
  refreshFromPage: () => Promise<void>;

  runSilentIpfsBackgroundPoll: () => void;

  syncFromIpfs: () => Promise<void>;
  settingsOpen: boolean;
  setSettingsOpen: (v: boolean) => void;

  generatorOverlayOpen: boolean;
  setGeneratorOverlayOpen: (v: boolean) => void;
  documentsOpen: boolean;
  setDocumentsOpen: (v: boolean) => void;

  beginAddLogin: (folder?: GroupId) => void;
  beginAddIdentity: (editId: string | null) => void;
  beginEditEntry: (id: string) => void;
  beginSettings: () => void;
  openStandaloneGenerator: () => void;
  beginDocuments: () => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

/** Error code of a pointer write refused on a key-less device (background/passage-guard.js). */
const PASSAGE_READ_ONLY_CODE = "passage-read-only";

async function hasActivePasskeyUnlock(): Promise<boolean> {
  try {
    const password = await getCachedPassword();
    if (!password) return false;
    const coverage = await evaluatePairPrfCoverageFromStorage({
      authType: "password",
      masterPassword: password
    });
    return coverage.covered;
  } catch {
    return false;
  }
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault must be used within VaultProvider");
  return ctx;
}

interface VaultProviderProps {
  children: ReactNode;
  entries: VaultEntry[];
  setEntries: (entries: VaultEntry[]) => Promise<void>;
  locked: boolean;
  setLocked: (locked: boolean) => Promise<void>;
  currentTabUrl: string;
}

export function VaultProvider({
  children,
  entries,
  setEntries,
  locked,
  setLocked,
  currentTabUrl
}: VaultProviderProps) {
  const { t } = useLocale();
  const identity = useIdentity();
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [currentGroup, setCurrentGroup] = useState<GroupId>(DEFAULT_GROUP);
  const [sortFilter, setSortFilter] = useState<SortFilter>("default");
  const [customGroupFilter, setCustomGroupFilter] = useState("");
  const [customFolders, setCustomFoldersState] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [showAllIdentifiers, setShowAllIdentifiers] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("entries");
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [editFormOpen, setEditFormOpen] = useState(false);
  const [editEntryId, setEditEntryId] = useState<string | null>(null);
  const [identityFormOpen, setIdentityFormOpen] = useState(false);
  const [selectedIdentityIndex, setSelectedIdentityIndex] = useState(0);
  const [saveFeedback, setSaveFeedback] = useState<{
    type: "ipfs" | "local";
    message: string;
  } | null>(null);
  const [fillBusy, setFillBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [generatorOverlayOpen, setGeneratorOverlayOpen] = useState(false);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [address, setAddress] = useState<string | undefined>(undefined);



  const [needsReUnlock, setNeedsReUnlock] = useState(false);










  const { isPremium: premiumActive } = usePremium(address);
  const tier: PremiumTier = premiumActive ? "premium" : "free";
  const [isPremium, setIsPremium] = useState<boolean>(false);
  useEffect(() => {
    setIsPremium(premiumActive);
  }, [premiumActive]);


  const [promptState, setPromptState] = useState<{
    open: boolean;
    title: string;
    message: string;
    placeholder?: string;
    inputType?: "text" | "password";
    confirmLabel?: string;
  }>({ open: false, title: "", message: "" });
  const promptResolveRef = useRef<((value: string | null) => void) | null>(
    null
  );

  const openPrompt = useCallback(
    (opts: {
      title: string;
      message: string;
      placeholder?: string;
      inputType?: "text" | "password";
      confirmLabel?: string;
    }): Promise<string | null> => {
      return new Promise((resolve) => {
        promptResolveRef.current = resolve;
        setPromptState({ open: true, ...opts });
      });
    },
    []
  );

  const handlePromptConfirm = useCallback((value: string) => {
    setPromptState((prev) => ({ ...prev, open: false }));
    promptResolveRef.current?.(value);
    promptResolveRef.current = null;
  }, []);

  const handlePromptCancel = useCallback(() => {
    setPromptState((prev) => ({ ...prev, open: false }));
    promptResolveRef.current?.(null);
    promptResolveRef.current = null;
  }, []);


  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
  }>({ open: false, title: "", message: "" });
  const confirmResolveRef = useRef<((ok: boolean) => void) | null>(null);

  const openConfirm = useCallback(
    (opts: {
      title: string;
      message: string;
      confirmLabel?: string;
    }): Promise<boolean> => {
      return new Promise((resolve) => {
        confirmResolveRef.current = resolve;
        setConfirmState({ open: true, ...opts });
      });
    },
    []
  );

  const handleConfirmYes = useCallback(() => {
    setConfirmState((prev) => ({ ...prev, open: false }));
    confirmResolveRef.current?.(true);
    confirmResolveRef.current = null;
  }, []);

  const handleConfirmNo = useCallback(() => {
    setConfirmState((prev) => ({ ...prev, open: false }));
    confirmResolveRef.current?.(false);
    confirmResolveRef.current = null;
  }, []);

  const _hasChromeLocal =
  typeof chrome !== "undefined" && !!chrome?.storage?.local;


  useEffect(() => {
    async function fetchAuthData() {
      if (!_hasChromeLocal) return;


      if (!identity.isConnected) {
        try {
          const [addrResult, sigResult] = await Promise.all([
          chrome.storage.session.get("vaultKeeperWalletAddress"),
          chrome.storage.session.get("vaultKeeperCachedSignature")]
          );


          const walletAddr = addrResult?.vaultKeeperWalletAddress;

          const sigAddr = (sigResult?.vaultKeeperCachedSignature as any)?.
          address;
          const resolvedAddr = walletAddr || sigAddr;

          if (resolvedAddr) {
            setAddress(resolvedAddr);
          }






          try {
            const idRes = await chrome.runtime.sendMessage({
              type: "GET_IDENTITY"
            });
            if (idRes?.ok && idRes.address) {
              setAddress(idRes.address);
              if (idRes.smartAccountAddress) {


                try {
                  await chrome.storage.session.set({
                    vaultKeeperSAAddress: idRes.smartAccountAddress
                  });
                } catch {}
              }
              setNeedsReUnlock(false);
            }
          } catch {

          }


        } catch {

          const sigResult = (await chrome.storage.session.get(
            "vaultKeeperCachedSignature"
          )) as Record<string, any>;
          if (sigResult.vaultKeeperCachedSignature?.address) {
            setAddress(sigResult.vaultKeeperCachedSignature.address);
          }
        }
      } else {
        setAddress(identity.address ?? undefined);
      }


    }

    fetchAuthData();

    if (_hasChromeLocal) {
      const listener = (
      changes: {[key: string]: chrome.storage.StorageChange;},
      area: string) =>
      {

        if (area === "session" && changes.vaultKeeperWalletAddress) {
          const addr = changes.vaultKeeperWalletAddress.newValue;
          if (addr && typeof addr === "string") setAddress(addr);
        }



        if (area === "session" && changes.vaultKeeperCachedSignature) {
          const sig = changes.vaultKeeperCachedSignature.newValue as
          {address?: string;} |
          undefined;
          if (sig?.address && typeof sig.address === "string") {
            setAddress(sig.address);
          }
        }


        if (area === "session" && changes.vaultKeeperSAAddress) {
          const sa = changes.vaultKeeperSAAddress.newValue;
          if (sa && typeof sa === "string") {


          }
        }

      };
      chrome.storage.onChanged.addListener(listener);
      return () => chrome.storage.onChanged.removeListener(listener);
    }





  }, [_hasChromeLocal, locked]);



  const refreshIdentity = useCallback(async () => {
    if (!_hasChromeLocal) return;
    try {
      const idRes = await chrome.runtime.sendMessage({
        type: "GET_IDENTITY"
      });
      if (idRes?.ok && idRes.address) {
        setAddress(idRes.address);
        if (idRes.smartAccountAddress) {
          try {
            await chrome.storage.session.set({
              vaultKeeperSAAddress: idRes.smartAccountAddress
            });
          } catch {}
        }
        setNeedsReUnlock(false);
      }
    } catch {

    }
  }, [_hasChromeLocal]);

  const beginAddLogin = useCallback((folder?: GroupId) => {
    if (folder) {
      setCurrentGroup(folder);
    }
    setGeneratorOverlayOpen(false);
    setSettingsOpen(false);
    setEditFormOpen(false);
    setEditEntryId(null);
    setIdentityFormOpen(false);
    setAddFormOpen(true);
    setShowFavoritesOnly(false);
    setSelectedTag(null);
  }, []);

  const beginAddIdentity = useCallback((editId: string | null) => {
    setGeneratorOverlayOpen(false);
    setSettingsOpen(false);
    setAddFormOpen(false);
    setEditFormOpen(false);
    setEditEntryId(editId);
    setIdentityFormOpen(true);
  }, []);

  const beginEditEntry = useCallback((id: string) => {
    setGeneratorOverlayOpen(false);
    setSettingsOpen(false);
    setAddFormOpen(false);
    setIdentityFormOpen(false);
    setEditEntryId(id);
    setEditFormOpen(true);
    setShowFavoritesOnly(false);
    setSelectedTag(null);
  }, []);

  const beginSettings = useCallback(() => {
    setGeneratorOverlayOpen(false);
    setAddFormOpen(false);
    setEditFormOpen(false);
    setEditEntryId(null);
    setIdentityFormOpen(false);
    setSettingsOpen(true);
  }, []);

  const openStandaloneGenerator = useCallback(() => {
    setSettingsOpen(false);
    setAddFormOpen(false);
    setEditFormOpen(false);
    setEditEntryId(null);
    setIdentityFormOpen(false);
    setDocumentsOpen(false);
    setGeneratorOverlayOpen(true);
  }, []);

  const beginDocuments = useCallback(() => {
    setGeneratorOverlayOpen(false);
    setSettingsOpen(false);
    setAddFormOpen(false);
    setEditFormOpen(false);
    setEditEntryId(null);
    setIdentityFormOpen(false);
    setDocumentsOpen(true);
  }, []);

  const clearSaveFeedback = useCallback(() => setSaveFeedback(null), []);

  const CUSTOM_FOLDERS_KEY = "vaultKeeperCustomFolders";
  useEffect(() => {
    if (_hasChromeLocal) {
      chrome.storage.local.get(CUSTOM_FOLDERS_KEY, (r) => {
        const list = r[CUSTOM_FOLDERS_KEY];
        setCustomFoldersState(Array.isArray(list) ? list : []);
      });
    } else {
      try {
        const stored = localStorage.getItem(CUSTOM_FOLDERS_KEY);
        setCustomFoldersState(stored ? JSON.parse(stored) : []);
      } catch {
        setCustomFoldersState([]);
      }
    }
  }, [_hasChromeLocal]);
  const setCustomFolders = useCallback(
    async (folders: string[]) => {
      if (_hasChromeLocal) {
        await chrome.storage.local.set({ [CUSTOM_FOLDERS_KEY]: folders });
      } else {
        localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(folders));
      }
      setCustomFoldersState(folders);
    },
    [_hasChromeLocal]
  );

  const recordEntryUse = useCallback(
    (entry: VaultEntry) => {
      const now = Date.now();
      const next = entries.map((e) =>
      e.id === entry.id ?
      { ...e, useCount: (e.useCount ?? 0) + 1, lastUsedAt: now } :
      e
      );
      setEntries(next);
    },
    [entries, setEntries]
  );

  const identities = useMemo(() => {
    return entries.
    filter((e) => isIdentityFolder(e.folder)).
    map((e) => entryToIdentity(e)).
    filter((x): x is Identity => x !== null);
  }, [entries]);

  const byGroup = useMemo(() => {

    if (showFavoritesOnly || selectedTag) return entries;

    let list = entries.filter(
      (e) => (e.folder || DEFAULT_GROUP) === currentGroup
    );
    if (currentGroup === "identifiants" && customGroupFilter) {
      list = list.filter((e) => (e.customGroup || "") === customGroupFilter);
    }
    return list;
  }, [
  entries,
  currentGroup,
  customGroupFilter,
  showFavoritesOnly,
  selectedTag]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    let list = q ? entries : byGroup;
    if (q) {
      const tokens = q.split(/[\s.@/]+/).filter(Boolean);
      list = list.filter((e) => {
        const url = (e.url || "").toLowerCase();
        const username = (e.username || "").toLowerCase();
        const notes = (e.notes || "").toLowerCase();
        const customGroup = (e.customGroup || "").toLowerCase();
        const title = (e.title || "").toLowerCase();
        const tagString = (e.tags || []).join(" ").toLowerCase();
        const haystack =
        url +
        " " +
        title +
        " " +
        username +
        " " +
        notes +
        " " +
        customGroup +
        " " +
        tagString;
        return (
          haystack.includes(q) || tokens.every((tok) => haystack.includes(tok)));

      });
    }

    if (showFavoritesOnly) {
      list = list.filter((e) => e.favorite);
    }
    if (selectedTag) {
      list = list.filter((e) => (e.tags || []).includes(selectedTag));
    }

    if (sortFilter === "mostUsed") {
      list = [...list].sort((a, b) => (b.useCount ?? 0) - (a.useCount ?? 0));
    } else if (sortFilter === "lastSaved") {
      list = [...list].sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return tb - ta;
      });
    }
    return list;
  }, [entries, byGroup, searchQuery, sortFilter, showFavoritesOnly, selectedTag]);

  const pageHost = getCurrentPageHost(currentTabUrl);
  const matching = useMemo(
    () =>
    isWebPage(currentTabUrl) ?
    filteredEntries.filter((e) => entryMatchesTab(e, currentTabUrl)) :
    [],
    [currentTabUrl, filteredEntries]
  );
  const onSiteWithDomain = isWebPage(currentTabUrl) && !showAllIdentifiers;
  const displayEntries =
  onSiteWithDomain && matching.length > 0 ? matching : filteredEntries;

  const selectedEntry =
  displayEntries.find((e) => e.id === selectedEntryId) ??
  displayEntries[0] ??
  null;
  const selectedIdentity = identities[selectedIdentityIndex] ?? null;

  const matchingCount = matching.length;
  const showEmptySiteMessage =
  onSiteWithDomain && matching.length === 0 && filteredEntries.length > 0;
  const isOnSiteWithDomain = onSiteWithDomain;

  const offerIpfsSave = useCallback(async () => {
    const { connected } = await sendMessage<{connected: boolean;}>({
      type: "GET_EXTENSION_CONNECTED"
    }).catch(() => ({ connected: false }));
    const ok = await openConfirm({
      title: t("common.save"),
      message: t("vaultContext.saveToIpfsConfirm"),
      confirmLabel: t("common.save")
    });
    if (!ok) return;
    let payload: {
      type: string;
      password?: string;
      useCachedPassword?: boolean;
    } = { type: "UPLOAD_TO_IPFS" };
    if (connected) {
      payload.useCachedPassword = true;
    } else {
      const password = await openPrompt({
        title: t("common.masterPassword"),
        message: t("vaultContext.masterPasswordPrompt"),
        inputType: "password"
      });
      if (password == null || password === "") return;
      payload.password = password;
    }
    const res = await sendMessage<any>(payload);
    if (res?.ok) {
      toast.success(t("vaultContext.vaultSavedIpfs"));
    } else toast.error(res?.error === PASSAGE_READ_ONLY_CODE ? t("keyPassage.readOnly") : res?.error || t("vaultContext.saveFailed"));
  }, [t, openPrompt, openConfirm]);

  const deleteEntry = useCallback(
    async (entry: VaultEntry): Promise<boolean> => {
      if (!entry.id) return false;
      const prev = [...entries];
      const prevId = selectedEntryId;
      const nextEntries = entries.filter((e) => e.id !== entry.id);
      await setEntries(nextEntries);
      setSelectedEntryId(null);
      try {
        const res = await sendMessage<any>({
          type: "DELETE_ENTRY",
          data: { id: entry.id }
        });
        if (res?.ok && (res.openedApp || res.focusedApp)) await offerIpfsSave();else
        if (!res?.ok) {
          await setEntries(prev);
          setSelectedEntryId(prevId);
          toast.error(t("vaultContext.openAppUnlock"));
          return false;
        }

        try {
          chrome.storage.local.set({
            vaultKeeperPrfCachedEntries: nextEntries
          });
        } catch (_) {

        }
      } catch (e) {
        await setEntries(prev);
        setSelectedEntryId(prevId);
        toast.error(
          t("common.error") +
          ": " + (
          e instanceof Error ? e.message : t("vaultContext.deleteError"))
        );
        return false;
      }
      return true;
    },
    [entries, selectedEntryId, setEntries, offerIpfsSave, t]
  );

  const addOrUpdateEntry = useCallback(
    async (entry: VaultEntryDraft): Promise<boolean> => {
      const isUpdate = entries.some((e) => e.id === entry.id);
      const toSend = isUpdate ?
      entry :
      {
        ...entry,



        id: entry.id ?? crypto.randomUUID(),
        createdAt: entry.createdAt ?? new Date().toISOString()
      };
      const msg = isUpdate ?
      { type: "UPDATE_ENTRY", data: toSend } :
      { type: "ADD_ENTRY", data: toSend };
      try {
        const res = await sendMessage<any>(msg);
        if (!res?.ok) {
          toast.error(t("vaultContext.openAppUnlock"));
          return false;
        }
        // Updates arrive through the session listener after the background
        // applies the patch. Rewriting the popup's snapshot can undo that write.
        if (!isUpdate) {
          await setEntries([...entries, toSend as VaultEntry]);
        }
        if (res.openedApp || res.focusedApp) await offerIpfsSave();
        if (res.cid) {
          setSaveFeedback({
            type: "ipfs",
            message: t("vaultContext.savedIpfs")
          });
        } else {
          setSaveFeedback({
            type: "local",
            message: t("vaultContext.savedLocally")
          });
        }




        return true;
      } catch (e) {
        toast.error(
          t("common.error") +
          ": " + (
          e instanceof Error ? e.message : t("vaultContext.saveError"))
        );
        return false;
      }
    },
    [entries, setEntries, offerIpfsSave, t]
  );

  const fillCredentials = useCallback(
    async (username: string, password: string, entry?: VaultEntry) => {

      setFillBusy(true);
      try {
        if (entry) recordEntryUse(entry);
        if (typeof chrome === "undefined" || !chrome?.tabs?.query) {
          toast.success(
            t("vaultContext.fillDemo").replace("{username}", username)
          );
          return;
        }
        const [tab] = await chrome.tabs.query({
          active: true,
          lastFocusedWindow: true
        });
        if (!tab?.id) return;
        try {
          const res = await sendMessageToTab<any>(tab.id, {
            type: "FILL",
            username,
            password
          });
          if (res?.success) {


            toast.success(t("detailPane.filled") || "Filled");
            setTimeout(() => window.close(), 700);
          } else toast.error(t("vaultContext.noLoginForm"));
        } catch (e) {
          toast.error(
            t("vaultContext.fillErrorPrefix") + (
            e instanceof Error ? e.message : t("vaultContext.reloadRetry"))
          );
        }
      } finally {
        setFillBusy(false);
      }
    },
    [recordEntryUse, t]
  );

  const fillIdentity = useCallback(async (identity: Identity) => {
    if (typeof chrome === "undefined" || !chrome?.tabs?.query) {
      toast.success(
        t("vaultContext.fillIdentityDemo").replace(
          "{name}",
          identity.firstName
        )
      );
      return;
    }
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true
    });
    if (!tab?.id) return;
    try {
      await sendMessageToTab(tab.id, { type: "FILL_IDENTITY", identity });
      window.close();
    } catch {
      toast.error(t("vaultContext.reloadRetry"));
    }
  }, []);

  const lockVault = useCallback(async () => {

    if (_hasChromeLocal) {
      try {
        const prfData = await chrome.storage.local.get(
          "vaultKeeperPrfCredentials"
        );
        const hasPrf =
        Array.isArray(prfData?.vaultKeeperPrfCredentials) &&
        prfData.vaultKeeperPrfCredentials.length > 0;
        if (hasPrf && entries.length > 0) {




          await chrome.storage.local.set({
            vaultKeeperPrfCachedEntries: entries
          });
        }
      } catch (_) {

      }
    }

    await identity.cleanupOnLock();
    await setLocked(true);
  }, [setLocked, entries, _hasChromeLocal, identity]);

  const getSecretKey = useCallback(async (): Promise<string | undefined> => {
    if (!_hasChromeLocal) return undefined;
    try {
      const r = (await chrome.storage.local.get(
        "vaultKeeperSecretKey"
      )) as Record<string, any>;
      return r.vaultKeeperSecretKey || undefined;
    } catch {
      return undefined;
    }
  }, [_hasChromeLocal]);

  const restoreSecretKey = useCallback(
    async (sk: string | undefined) => {
      if (!sk || !_hasChromeLocal) return;



      try {



        await sendMessage({ type: "STORE_SECRET_KEY", secretKey: sk });
        logger.debug("[VaultContext] SecretKey restored from import");
      } catch {}
    },
    [_hasChromeLocal]
  );

  const exportVault = useCallback(async () => {
    const sk = await getSecretKey();
    const vault = { ...createEmptyVault(), entries };
    const json = createExportPayload(vault, sk);
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download =
    "vaultkeepr-export-plain-" +
    new Date().toISOString().slice(0, 10) +
    ".json";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [entries, getSecretKey]);

  const exportVaultEncrypted = useCallback(async () => {
    const password = await openPrompt({
      title: t("header.exportEncrypted"),
      message: t("vaultContext.exportEncryptedPrompt"),
      inputType: "password",
      confirmLabel: t("common.export")
    });
    if (password == null || password === "") return;
    if (password.length < 8) {
      toast.error(t("locked.passwordTooShort"));
      return;
    }
    try {
      const sk = await getSecretKey();
      const vault = { ...createEmptyVault(), entries };
      const encrypted = await exportEncryptedVault(vault, password, sk);
      const blob = new Blob([encrypted], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
      "vaultkeepr-export-encrypted-" +
      new Date().toISOString().slice(0, 10) +
      ".json";
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success(t("vaultContext.exportDownloaded"));
    } catch (e) {
      toast.error(
        t("common.error") +
        " : " + (
        e instanceof Error ? e.message : String(e))
      );
    }
  }, [entries, openPrompt, t, getSecretKey]);

  const exportVaultPgp = useCallback(async () => {
    const passphrase = await openPrompt({
      title: t("settings.exportPgp"),
      message: t("settings.exportPgpHint"),
      inputType: "password",
      confirmLabel: t("common.export")
    });
    if (passphrase == null || passphrase === "") return;
    if (passphrase.length < 8) {
      toast.error(t("locked.passwordTooShort"));
      return;
    }
    try {
      const sk = await getSecretKey();
      const vault = { ...createEmptyVault(), entries };
      const plaintext = createExportPayload(vault, sk);
      const encrypted = await encryptPgpContent(plaintext, passphrase);
      const blob = new Blob([encrypted], { type: "application/pgp-encrypted" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
      "vaultkeepr-export-pgp-" +
      new Date().toISOString().slice(0, 10) +
      ".asc";
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success(t("vaultContext.exportDownloaded"));
    } catch (e) {
      toast.error(
        t("common.error") +
        " : " + (
        e instanceof Error ? e.message : String(e))
      );
    }
  }, [entries, openPrompt, t, getSecretKey]);

  const importVaultFile = useCallback(
    async (file: File) => {
      const isPgp = /\.(asc|gpg|pgp)$/i.test(file.name);
      if (isPgp) {
        const passphrase = await openPrompt({
          title: t("common.import"),
          message: t("vaultContext.importPgpPrompt"),
          inputType: "password",
          confirmLabel: t("common.import")
        });
        if (passphrase == null || passphrase === "") return;
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const isArmored =
          bytes.length >= 15 &&
          new TextDecoder().decode(bytes.slice(0, 15)) === "-----BEGIN PGP ";
          const content = isArmored ? new TextDecoder().decode(bytes) : bytes;
          let pgpResult;
          try {
            pgpResult = await importFromPgp(content, passphrase);
          } catch (e) {
            if (
            e instanceof Error &&
            e.message.includes("Export chiffré Vault Keeper détecté"))
            {
              const vkPass = await openPrompt({
                title: t("common.import"),
                message: t("vaultContext.importEncryptedPrompt"),
                inputType: "password",
                confirmLabel: t("common.import")
              });
              if (vkPass == null || vkPass === "") return;
              pgpResult = await importFromPgp(content, passphrase, vkPass);
            } else throw e;
          }

          if (pgpResult.secretKey) {
            const decision = await sendMessage<{ ok?: boolean; decision?: { action: string; reason?: string } }>({
              type: "CHECK_IMPORT_KEY",
              fileKey: pgpResult.secretKey
            });
            if (decision?.decision?.action === "refuse") {
              toast.error(t(decision.decision.reason === "keyless_file_on_keyed_device" ? "keyImport.refusedKeyless" : "keyImport.refusedOtherAccount"));
              return;
            }
            await restoreSecretKey(pgpResult.secretKey);
          }
          const { entries: merged, stats } = mergeImportedEntries(
            entries,
            pgpResult.vault.entries
          );
          const passkeyActive = await hasActivePasskeyUnlock();
          await setEntries(migrateEntries(merged));
          if (!passkeyActive) await markPostSyncPending();
          await setLocked(false);
          const parts: string[] = [];
          if (stats.added > 0)
          parts.push(`${stats.added} ${t("vaultContext.importAdded")}`);
          if (stats.skipped > 0)
          parts.push(`${stats.skipped} ${t("vaultContext.importSkipped")}`);
          if (stats.enriched > 0)
          parts.push(`${stats.enriched} ${t("vaultContext.importEnriched")}`);
          toast.success(
            parts.join(", ") ||
            t("vaultContext.entriesImported").replace(
              "{count}",
              String(pgpResult.vault.entries.length)
            )
          );
          if (passkeyActive) toast.success(t("postImportReenroll.staysActivePasskey"));
        } catch (e) {
          toast.error(
            t("common.error") +
            " : " + (
            e instanceof Error ? e.message : String(e))
          );
        }
        return;
      }
      const text = await file.text();
      const trimmed = text.trim();
      if (isEncryptedExport(trimmed)) {
        const password = await openPrompt({
          title: t("common.import"),
          message: t("vaultContext.importEncryptedPrompt"),
          inputType: "password",
          confirmLabel: t("common.import")
        });
        if (password == null || password === "") return;
        try {
          const result = await importEncryptedVault(trimmed, password);

          const decision = await sendMessage<{ ok?: boolean; decision?: { action: string; reason?: string } }>({
            type: "CHECK_IMPORT_KEY",
            fileKey: result.secretKey ?? null
          });
          if (decision?.decision?.action === "refuse") {
            toast.error(t(decision.decision.reason === "keyless_file_on_keyed_device" ? "keyImport.refusedKeyless" : "keyImport.refusedOtherAccount"));
            return;
          }
          if (result.secretKey) await restoreSecretKey(result.secretKey);
          const { entries: merged, stats } = mergeImportedEntries(
            entries,
            result.vault.entries
          );
          const passkeyActive = await hasActivePasskeyUnlock();
          await setEntries(migrateEntries(merged));
          if (!passkeyActive) await markPostSyncPending();
          await setLocked(false);
          const parts: string[] = [];
          if (stats.added > 0)
          parts.push(`${stats.added} ${t("vaultContext.importAdded")}`);
          if (stats.skipped > 0)
          parts.push(`${stats.skipped} ${t("vaultContext.importSkipped")}`);
          if (stats.enriched > 0)
          parts.push(`${stats.enriched} ${t("vaultContext.importEnriched")}`);
          toast.success(
            parts.join(", ") ||
            t("vaultContext.entriesImported").replace(
              "{count}",
              String(result.vault.entries.length)
            )
          );
          if (passkeyActive) toast.success(t("postImportReenroll.staysActivePasskey"));
        } catch (e) {
          toast.error(
            t("common.error") +
            " : " + (
            e instanceof Error ? e.message : String(e))
          );
        }
        return;
      }
      let list: VaultEntry[] = [];
      let importedSecretKey: string | undefined;
      if (isOnePasswordPif(text)) {
        list = import1PasswordPif(text).entries;
      } else if (trimmed.startsWith("{")) {
        const data = JSON.parse(trimmed);
        if (isProtonPassExport(text)) list = importProtonPassJson(text).entries;else
        if (isBitwardenJson(text))
        list = importBitwardenJson(text).entries;else
        if (Array.isArray(data.entries)) {
          list = parseOurExportToEntries(text);

          if (data.secretKey && typeof data.secretKey === "string") {
            importedSecretKey = data.secretKey;
          }
        } else {
          toast.error(t("vaultContext.unknownFormat"));
          return;
        }
      } else {
        list = importCsv(text).entries;
      }
      if (list.length === 0) {
        toast.error(t("vaultContext.noEntriesFound"));
        return;
      }

      if (importedSecretKey) await restoreSecretKey(importedSecretKey);
      const { entries: merged, stats } = mergeImportedEntries(entries, list);
      const passkeyActive = await hasActivePasskeyUnlock();
      await setEntries(migrateEntries(merged));
      if (!passkeyActive) await markPostSyncPending();
      const parts: string[] = [];
      if (stats.added > 0)
      parts.push(`${stats.added} ${t("vaultContext.importAdded")}`);
      if (stats.skipped > 0)
      parts.push(`${stats.skipped} ${t("vaultContext.importSkipped")}`);
      if (stats.enriched > 0)
      parts.push(`${stats.enriched} ${t("vaultContext.importEnriched")}`);
      toast.success(
        parts.join(", ") ||
        t("vaultContext.entriesImportedOpenApp").replace(
          "{count}",
          String(list.length)
        )
      );
      if (passkeyActive) toast.success(t("postImportReenroll.staysActivePasskey"));
    },
    [
    entries,
    setEntries,
    setLocked,
    t,
    openPrompt,
    restoreSecretKey,
    getSecretKey]

  );

  const deduplicateVault = useCallback(async () => {
    const { entries: deduped, removed } = deduplicateEntries(entries);
    if (removed > 0) {
      await setEntries(migrateEntries(deduped));
      toast.success(`${removed} ${t("vaultContext.importSkipped")}`);
    } else {
      toast.success(`0 ${t("vaultContext.importSkipped")}`);
    }
    return removed;
  }, [entries, setEntries, t]);

  const saveToIpfs = useCallback(
    async (
    password: string,
    opts?: {forceOverwrite?: boolean;})
    : Promise<{
      ok: boolean;
      cid?: string;
      error?: string;
      remoteNewer?: boolean;
    }> => {
      try {
        const payload = !password.trim() ?
        {
          type: "UPLOAD_TO_IPFS",
          useCachedPassword: true,
          forceOverwrite: opts?.forceOverwrite
        } :
        {
          type: "UPLOAD_TO_IPFS",
          password: password.trim(),
          forceOverwrite: opts?.forceOverwrite
        };
        const res = await sendMessage<any>(payload);
        if (res?.ok) {

          return { ok: true, cid: res.cid };
        }
        return {
          ok: false,
          error: res?.error === PASSAGE_READ_ONLY_CODE ? t("keyPassage.readOnly") : res?.error || t("vaultContext.saveFailed"),
          remoteNewer: res?.remoteNewer
        };
      } catch (e) {
        return {
          ok: false,
          error: e instanceof Error ? e.message : t("vaultContext.saveFailed")
        };
      }
    },
    [t]
  );

  const refreshFromPage = useCallback(async () => {
    const fromPage = await fetchVaultFromPage();
    if (!Array.isArray(fromPage) || fromPage.length === 0) {
      toast.error(t("vaultContext.openAppUnlock"));
      return;
    }
    await setEntries(fromPage);
    await setLocked(false);
  }, [setEntries, setLocked]);

  const runSilentIpfsBackgroundPoll = useCallback(() => {
    void sendMessage({ type: "SYNC_FROM_IPFS" });
  }, []);

  const syncFromIpfs = useCallback(async () => {
    try {
      const res = await sendMessage<{
        ok: boolean;
        applied?: boolean;
        error?: string;
      }>({
        type: "SYNC_FROM_IPFS",
        manual: true
      });
      if (res?.ok && res.applied) {
        const vaultRes = await sendMessage<
          {entries?: VaultEntry[];locked?: boolean;} | VaultEntry[]>(
          {
            type: "GET_VAULT_ENTRIES"
          });
        const data =
        vaultRes && typeof vaultRes === "object" && !Array.isArray(vaultRes) ?
        vaultRes :
        {
          entries: Array.isArray(vaultRes) ? vaultRes : [],
          locked: false
        };
        if (!data.locked && Array.isArray(data.entries)) {
          await setEntries(migrateEntries(data.entries));
        }
        toast.success(t("settings.syncIpfsSuccess"));
        return;
      }
      const err =
      res && typeof res === "object" && "error" in res ? res.error : "";
      const msg =
      err === "no-wallet" ?
      t("settings.syncIpfsErrWallet") :
      err === "no-remote-vault" ?
      t("settings.syncIpfsErrNoRemote") :
      err === "no-password" ?
      t("settings.syncIpfsErrPassword") :
      err === "no-signature" ?
      t("settings.syncIpfsErrSignature") :
      err === "decrypt-failed" ?
      t("settings.syncIpfsErrDecrypt") :
      err === "fetch-failed" ?
      t("settings.syncIpfsErrFetch") :
      t("settings.syncIpfsErrGeneric");
      toast.error(msg);
    } catch {
      toast.error(t("settings.syncIpfsErrGeneric"));
    }
  }, [setEntries, t]);

  const value: VaultContextValue = useMemo(
    () => ({
      entries,
      setEntries,
      locked,
      setLocked,
      currentTabUrl,
      selectedEntryId,
      setSelectedEntryId,
      currentGroup,
      setCurrentGroup,
      sortFilter,
      setSortFilter,
      customGroupFilter,
      setCustomGroupFilter,
      customFolders,
      setCustomFolders,
      searchQuery,
      setSearchQuery,
      showAllIdentifiers,
      setShowAllIdentifiers,
      showFavoritesOnly,
      setShowFavoritesOnly,
      selectedTag,
      setSelectedTag,
      viewMode,
      setViewMode,
      addFormOpen,
      setAddFormOpen,
      editFormOpen,
      setEditFormOpen,
      editEntryId,
      setEditEntryId,
      identityFormOpen,
      setIdentityFormOpen,
      selectedIdentityIndex,
      setSelectedIdentityIndex,
      identities,
      filteredEntries: displayEntries,
      selectedEntry,
      selectedIdentity,
      pageHost,
      matchingCount,
      showEmptySiteMessage,
      isOnSiteWithDomain,
      offerIpfsSave,
      deleteEntry,
      addOrUpdateEntry,
      saveFeedback,
      clearSaveFeedback,
      fillCredentials,
      fillBusy,
      fillIdentity,
      recordEntryUse,
      lockVault,
      exportVault,
      exportVaultEncrypted,
      exportVaultPgp,
      importVaultFile,
      deduplicateVault,
      address,
      needsReUnlock,
      setNeedsReUnlock,
      refreshIdentity,
      isPremium,
      tier,
      saveToIpfs,
      refreshFromPage,
      runSilentIpfsBackgroundPoll,
      syncFromIpfs,
      settingsOpen,
      setSettingsOpen,
      generatorOverlayOpen,
      setGeneratorOverlayOpen,
      documentsOpen,
      setDocumentsOpen,
      beginAddLogin,
      beginAddIdentity,
      beginEditEntry,
      beginSettings,
      openStandaloneGenerator,
      beginDocuments
    }),
    [
    entries,
    setEntries,
    locked,
    setLocked,
    currentTabUrl,
    selectedEntryId,
    currentGroup,
    sortFilter,
    customGroupFilter,
    customFolders,
    searchQuery,
    showAllIdentifiers,
    showFavoritesOnly,
    selectedTag,
    viewMode,
    addFormOpen,
    editFormOpen,
    editEntryId,
    identityFormOpen,
    selectedIdentityIndex,
    identities,
    displayEntries,
    selectedEntry,
    selectedIdentity,
    pageHost,
    matchingCount,
    showEmptySiteMessage,
    isOnSiteWithDomain,
    offerIpfsSave,
    deleteEntry,
    addOrUpdateEntry,
    saveFeedback,
    clearSaveFeedback,
    fillCredentials,
    fillBusy,
    fillIdentity,
    recordEntryUse,
    lockVault,
    exportVault,
    exportVaultEncrypted,
    exportVaultPgp,
    importVaultFile,
    saveToIpfs,
    refreshFromPage,
    runSilentIpfsBackgroundPoll,
    syncFromIpfs,
    settingsOpen,
    generatorOverlayOpen,
    documentsOpen,
    beginAddLogin,
    beginAddIdentity,
    beginEditEntry,
    beginSettings,
    openStandaloneGenerator,
    beginDocuments,
    tier,
    address,
    needsReUnlock,
    setNeedsReUnlock,
    refreshIdentity]

  );

  return (
    <VaultContext.Provider value={value}>
      {children}
      <PromptDialog
        open={promptState.open}
        title={promptState.title}
        message={promptState.message}
        placeholder={promptState.placeholder}
        inputType={promptState.inputType || "password"}
        confirmLabel={promptState.confirmLabel}
        onConfirm={handlePromptConfirm}
        onCancel={handlePromptCancel} />
      
      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        variant="danger"
        confirmLabel={confirmState.confirmLabel}
        onConfirm={handleConfirmYes}
        onCancel={handleConfirmNo} />
      
    </VaultContext.Provider>);

}
