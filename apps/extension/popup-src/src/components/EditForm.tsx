import { useState, useEffect, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Crown, Folder, Globe, User, Key, Lock, FileText, CreditCard, Calendar, Star, Hash, Plus, ChevronLeft, X } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { toast } from "sonner";
import { useLocale } from "../context/LocaleContext";
import { usePremium } from "../hooks/usePremium";
import { DEFAULT_GROUP } from "../types";
import { entryToCard } from "../lib/entries";
import { cardToEntry } from "../lib/entries";
import { getCardBrand, getLast4, formatCardDisplayMasked } from "../lib/cards";
import { entryToSeed } from "../lib/entries";
import { apiKeyDaysLeft, apiKeyToEntry } from "../lib/apiKey";
import { suggestBip39Words } from "@vaultkeepr/core";
import { PasswordGeneratorField } from "./PasswordGeneratorField";
import { AddGroupModal } from "./AddGroupModal";
import { ApiKeyFields, EMPTY_API_KEY_FIELDS, type ApiKeyFieldValues } from "./ApiKeyFields";
import { formatExpiryMMAA } from "../lib/format";

export function EditForm() {
  const { t } = useLocale();
  const {
    editEntryId,
    setEditFormOpen,
    setEditEntryId,
    entries,
    addOrUpdateEntry,
    customFolders,
    setCustomFolders,
    address
  } = useVault();
  const { isPremium, getUpgradeUrl } = usePremium(address || undefined);
  const entry = entries.find((e) => e.id === editEntryId) ?? null;

  const reduce = useReducedMotion();
  const motionProps = reduce ?
  { initial: false as const, animate: {}, transition: { duration: 0 } } :
  {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.85 }
  };

  const [folder, setFolder] = useState<typeof DEFAULT_GROUP>(DEFAULT_GROUP);
  const [url, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [notes, setNotes] = useState("");
  const [notesMasked, setNotesMasked] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteMasked, setNoteMasked] = useState(false);
  const [cardNumberRaw, setCardNumberRaw] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [cardTitle, setCardTitle] = useState("");
  const [customGroup, setCustomGroup] = useState("");
  const [favorite, setFavorite] = useState(false);
  const [tags, setTags] = useState("");
  const [addGroupModalOpen, setAddGroupModalOpen] = useState(false);
  const [apiKey, setApiKey] = useState<ApiKeyFieldValues>(EMPTY_API_KEY_FIELDS);


  const [seedLength, setSeedLength] = useState<12 | 24>(12);
  const [seedWords, setSeedWords] = useState<string[]>(Array(24).fill(""));
  const [seedWalletName, setSeedWalletName] = useState("");
  const [seedAppPassword, setSeedAppPassword] = useState("");
  const [focusedSeedIndex, setFocusedSeedIndex] = useState<number | null>(null);

  const seedSuggestions = useMemo(() => {
    if (focusedSeedIndex === null) return [];
    const word = seedWords[focusedSeedIndex] || "";
    if (!word || word.length < 1) return [];
    return suggestBip39Words(word, 5);
  }, [focusedSeedIndex, seedWords]);

  useEffect(() => {
    if (!entry) return;
    setFolder(entry.folder as typeof DEFAULT_GROUP || DEFAULT_GROUP);
    setCustomGroup(entry.customGroup || "");
    setUrl(entry.url || "");
    setUsername(entry.username || "");
    setPassword(entry.password || "");
    setNotes(entry.notes || "");
    setNotesMasked(!!entry.notesMasked);
    setTotpSecret(entry.totpSecret || "");
    if ((entry.folder || DEFAULT_GROUP) === "notes") {
      setNoteTitle((entry.username || "").trim());
      setNoteContent(entry.notes || "");
      setNoteMasked(!!entry.notesMasked);
    }
    setFavorite(!!entry.favorite);
    setTags((entry.tags || []).join(", "));
    const card = entryToCard(entry);
    if (card) {
      setCardNumberRaw(card.fullNumber);
      setCardExpiry(card.expiry || "");
      setCardCvv(card.cvv || "");
      setCardholderName(card.cardholderName || "");
      setCardTitle(card.cardTitle || "");
    }
    if ((entry.folder || DEFAULT_GROUP) === "api") {
      const left = apiKeyDaysLeft(entry);
      setApiKey({
        label: entry.title || entry.username || "",
        value: entry.password || "",
        serviceUrl: entry.url || "",
        note: entry.notes || "",
        expiresDays: left === null ? "" : String(left)
      });
    }
    const seed = entryToSeed(entry);
    if (seed) {
      const initialPwWords = entry.password ? entry.password.split(" ") : [];
      const len = initialPwWords.length > 12 ? 24 : 12;
      setSeedLength(len);
      setSeedWords([...initialPwWords, ...Array(24).fill("")].slice(0, 24));
      setSeedWalletName(seed.walletName || "");
      setSeedAppPassword(seed.appPassword || "");
    }
  }, [entry]);

  const isCartes = folder === "cartes";
  const isNotes = folder === "notes";
  const isSeeds = folder === "seeds";
  const isApi = folder === "api";

  const handleSeedWordChange = (index: number, val: string) => {
    if (val.includes(" ")) {
      const parts = val.trim().split(/\s+/);
      if (parts.length > 1) {
        const nextWords = [...seedWords];
        for (let i = 0; i < parts.length && index + i < seedLength; i++) {
          nextWords[index + i] = parts[i];
        }
        setSeedWords(nextWords);
        return;
      }
    }
    const nextWords = [...seedWords];
    nextWords[index] = val.trim();
    setSeedWords(nextWords);
  };

  const handleSubmit = async () => {
    if (!entry?.id) return;
    if (folder === "cartes") {
      const fullNumber = cardNumberRaw.replace(/\D/g, "");
      if (fullNumber.length < 13 || fullNumber.length > 19) {
        toast.error(t("addForm.invalidCardNumber"));
        return;
      }
      const data = cardToEntry(
        {
          fullNumber,
          expiry: cardExpiry,
          cvv: cardCvv,
          cardholderName: cardholderName.trim(),
          cardTitle: cardTitle.trim(),
          brand: getCardBrand(fullNumber),
          last4: getLast4(fullNumber)
        },
        entry.id
      );
      const ok = await addOrUpdateEntry(data);
      if (ok) setEditFormOpen(false);
    } else if (folder === "notes") {
      if (!noteContent.trim()) {
        toast.error(t("addForm.noteContentEmpty"));
        return;
      }
      const data = {
        ...entry,
        folder: "notes" as typeof DEFAULT_GROUP,
        username: noteTitle.trim(),
        notes: noteContent.trim(),
        notesMasked: noteMasked
      };
      const ok = await addOrUpdateEntry(data);
      if (ok) setEditFormOpen(false);
    } else if (folder === "seeds") {
      const rawPhrase = seedWords.slice(0, seedLength).map((w) => w.trim()).filter(Boolean).join(" ");
      if (!rawPhrase) {
        toast.error(t("seed.phraseRequired"));
        return;
      }
      const data = {
        ...entry,
        folder: "seeds" as typeof DEFAULT_GROUP,
        url: "",
        username: "",
        password: rawPhrase,
        notes: JSON.stringify({
          walletName: seedWalletName.trim(),
          appPassword: seedAppPassword
        }),
        notesMasked: true
      };
      const ok = await addOrUpdateEntry(data);
      if (ok) setEditFormOpen(false);
    } else if (folder === "api") {
      if (!apiKey.label.trim() || !apiKey.value.trim()) {
        toast.error(t("apiEntry.errorRequired"));
        return;
      }
      const parsedDays = /^\d+$/.test(apiKey.expiresDays.trim())
      ? Number.parseInt(apiKey.expiresDays.trim(), 10)
      : null;
      const data = apiKeyToEntry(
        {
          id: entry.id,
          label: apiKey.label,
          value: apiKey.value,
          serviceUrl: apiKey.serviceUrl,
          note: apiKey.note,
          expiresInDays: parsedDays !== null && parsedDays > 0 ? parsedDays : null
        },
        Date.now()
      );
      const ok = await addOrUpdateEntry({
        ...data,
        notes: data.notes ?? (entry.notes === undefined ? undefined : null),
        passwordMaxAgeDays: data.passwordMaxAgeDays ??
          (entry.passwordMaxAgeDays === undefined ? undefined : null),
        passwordChangedAt: data.passwordChangedAt ??
          (entry.passwordChangedAt === undefined ? undefined : null)
      });
      if (ok) setEditFormOpen(false);
    } else {
      const data = {
        id: entry.id,
        folder: folder || "identifiants",
        customGroup: customGroup.trim() || (entry.customGroup === undefined ? undefined : null),
        url: url.trim(),
        username: username.trim(),
        password,
        notes: notes.trim() || (entry.notes === undefined ? undefined : null),
        notesMasked,
        totpSecret: totpSecret.trim() || (entry.totpSecret === undefined ? undefined : null),
        favorite,
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean)
      };
      const ok = await addOrUpdateEntry(data);
      if (ok) setEditFormOpen(false);
    }
  };

  if (!entry) return null;

  const handleCancel = () => {
    setEditFormOpen(false);
    setEditEntryId(null);
  };

  return (
    <div className="detail-pane">
      <button
        type="button"
        className="form-close-btn"
        onClick={handleCancel}
        title={t("common.close")}
        aria-label={t("common.close")}>
        
        <X size={15} />
      </button>
      <motion.div
        className="detail-content"
        key={entry.id}
        {...motionProps}>
        
        <div className="detail-header">
          <button
            type="button"
            className="detail-back-btn"
            onClick={handleCancel}
            aria-label={t("common.back")}>
            
            <ChevronLeft size={18} />
          </button>
          <div className="detail-title">{t("editForm.title")}</div>
        </div>
      
        <div className="detail-section">
          <div className="detail-group">
            <div className="detail-field detail-field-inline">
              <span className="detail-field-icon">
                <Folder size={16} strokeWidth={2} />
              </span>
              <select
                className="add-input-seamless detail-inline-select"
                aria-label={t("addForm.group")}
                value={folder}
                onChange={(e) => setFolder(e.target.value as typeof DEFAULT_GROUP)}>
                
                <option value="identifiants">{t("addForm.groupIdentifiants")}</option>
                <option value="cartes">{t("addForm.groupCartes")}</option>
                <option value="notes">{t("addForm.groupNotes")}</option>
                <option value="identites">{t("addForm.groupIdentites")}</option>
                <option value="seeds">{t("seed.cryptoSeedTitle") || "Crypto Seed"}</option>
                <option value="api">{t("listScreen.apiKeys")}</option>
              </select>
              <span className="detail-inline-sep" aria-hidden />
              {!isCartes && !isNotes && !isSeeds && !isApi ?
              <select
                className="add-input-seamless detail-inline-select"
                aria-label={t("addForm.customGroupLabel")}
                style={{ flex: 1 }}
                value={customGroup}
                onChange={(e) => setCustomGroup(e.target.value)}>
                
                  <option value="">{t("listPane.allGroups")}</option>
                  {(customFolders || []).map((g: string) =>
                <option key={g} value={g}>
                      {g}
                    </option>
                )}
                </select> :

              <span style={{ flex: 1 }} />
              }
              <div className="detail-field-actions">
                {!isCartes && !isNotes && !isSeeds && !isApi &&
                <button
                  type="button"
                  className="btn-toggle"
                  onClick={() => setAddGroupModalOpen(true)}
                  title={t("addForm.newGroup")}
                  aria-label={t("addForm.newGroup")}>
                  
                    <Plus size={14} strokeWidth={2.5} />
                  </button>
                }
                <button
                  type="button"
                  className={"btn-toggle" + (favorite ? " active" : "")}
                  onClick={() => setFavorite(!favorite)}
                  title={t("favorite.toggle") || "Marquer comme favori"}
                  aria-label={t("favorite.toggle") || "Marquer comme favori"}
                  style={favorite ? { color: "#f59e0b" } : undefined}>
                  
                  <Star
                    size={14}
                    fill={favorite ? "#f59e0b" : "none"}
                    strokeWidth={2} />
                  
                </button>
              </div>
            </div>
          </div>
        </div>
        
        {!isCartes && !isNotes && !isApi && <AddGroupModal
          open={addGroupModalOpen}
          onClose={() => setAddGroupModalOpen(false)}
          onConfirm={(name) => {
            setCustomFolders([...customFolders, name].sort());
            setCustomGroup(name);
          }}
          existingGroups={customFolders} />
        }

        {isCartes &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon"><Folder size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.cardTitle")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addForm.cardTitlePlaceholder")} value={cardTitle} onChange={(e) => setCardTitle(e.target.value)} />
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><CreditCard size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.cardNumber")}</div>
                  <input
                  type="text"
                  className="add-input-seamless"
                  placeholder={t("addForm.cardNumberPlaceholder")}
                  inputMode="numeric"
                  value={formatCardDisplayMasked(cardNumberRaw, getCardBrand(cardNumberRaw))}
                  onKeyDown={(e) => {
                    const raw = cardNumberRaw.replace(/\D/g, "");
                    if (e.key === "Backspace") {
                      e.preventDefault();
                      setCardNumberRaw(raw.slice(0, -1));
                      return;
                    }
                    if (e.key.length === 1 && /\d/.test(e.key)) {
                      e.preventDefault();
                      setCardNumberRaw((raw + e.key).slice(0, 19));
                    }
                  }}
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = (e.clipboardData?.getData("text") ?? "").replace(/\D/g, "").slice(0, 19);
                    const raw = cardNumberRaw.replace(/\D/g, "") + pasted;
                    setCardNumberRaw(raw.slice(0, 19));
                  }} />
                
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><Calendar size={18} strokeWidth={2} /></span>
                <div className="detail-field-content" style={{ flexDirection: "row", gap: 16 }}>
                  <div style={{ flex: 1 }}>
                    <div className="detail-field-label">{t("addForm.expiry")}</div>
                    <input
                    type="text"
                    className="add-input-seamless"
                    placeholder={t("addForm.expiryPlaceholder")}
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiryMMAA(e.target.value))}
                    maxLength={5} />
                  
                  </div>
                  <div style={{ flex: 1 }}>
                    <div className="detail-field-label">{t("addForm.cvv")}</div>
                    <input type="password" className="add-input-seamless" placeholder={t("addForm.cvvPlaceholder")} value={cardCvv} onChange={(e) => setCardCvv(e.target.value.slice(0, 4))} maxLength={4} />
                  </div>
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><User size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.cardholder")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addForm.cardholderPlaceholder")} value={cardholderName} onChange={(e) => setCardholderName(e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        }

        {isNotes &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon"><FileText size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.noteTitle")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addForm.noteTitlePlaceholder")} value={noteTitle} onChange={(e) => setNoteTitle(e.target.value)} />
                </div>
              </div>
              <div className="detail-field">
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.content")}</div>
                  <textarea className="add-input-seamless" rows={4} style={{ resize: "vertical", minHeight: 80 }} placeholder={t("addForm.contentPlaceholder")} value={noteContent} onChange={(e) => setNoteContent(e.target.value)} />
                </div>
              </div>
              <div className="detail-field">
                <label className="detail-field-label" style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: "normal", color: "var(--vk-text-muted)" }}>
                  <input type="checkbox" checked={noteMasked} onChange={(e) => setNoteMasked(e.target.checked)} /> {t("addForm.notesMasked")}
                </label>
              </div>
            </div>
          </div>
        }

        {isSeeds &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon"><Folder size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("seed.walletName") || "Account name"}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("seed.walletNamePlaceholder") || "Ex: Phantom, Metamask..."} value={seedWalletName} onChange={(e) => setSeedWalletName(e.target.value)} />
                </div>
              </div>
              <div className="detail-field" style={{ flexDirection: "column", alignItems: "stretch", paddingBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Key size={18} strokeWidth={2} />
                    <span className="detail-field-label">{t("seed.bip39Phrase") || "Phrase BIP-39"}</span>
                  </div>
                  <div className="password-gen-lengths" style={{ marginBottom: 0 }}>
                    <button type="button" className={"password-gen-chip" + (seedLength === 12 ? " active" : "")} onClick={() => setSeedLength(12)}>12</button>
                    <button type="button" className={"password-gen-chip" + (seedLength === 24 ? " active" : "")} onClick={() => setSeedLength(24)}>24</button>
                  </div>
                </div>
                <div style={{ paddingLeft: 26 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    {seedWords.slice(0, seedLength).map((word, i) =>
                  <div key={i} style={{ position: "relative" }}>
                        <span style={{ position: "absolute", left: 8, top: "50%", transform: "translateY(-50%)", fontSize: 9, color: "var(--vk-text-muted)", pointerEvents: "none", width: 14, textAlign: "right", zIndex: 2 }}>{i + 1}.</span>
                        <input
                      className="add-input-seamless"
                      style={{ paddingLeft: 26, fontSize: 13, background: "rgba(255,255,255,0.03)", borderRadius: 6, borderColor: focusedSeedIndex === i ? "var(--vk-accent)" : undefined }}
                      value={word}
                      onChange={(e) => handleSeedWordChange(i, e.target.value)}
                      onFocus={() => setFocusedSeedIndex(i)}
                      onBlur={() => {setTimeout(() => {setFocusedSeedIndex((prev) => prev === i ? null : prev);}, 150);}}
                      type={focusedSeedIndex === i ? "text" : "password"}
                      autoComplete="off"
                      placeholder="..." />
                    
                        {focusedSeedIndex === i && seedSuggestions.length > 0 && word.length > 0 &&
                    <div className="seed-suggestions">
                            {seedSuggestions.map((suggestion) =>
                      <button
                        key={suggestion}
                        type="button"
                        className="seed-suggestion-item"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          const nextWords = [...seedWords];
                          nextWords[i] = suggestion;
                          setSeedWords(nextWords);
                          setFocusedSeedIndex(null);
                        }}>
                                {suggestion}
                              </button>
                      )}
                          </div>
                    }
                      </div>
                  )}
                  </div>
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><Lock size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("vault.password")} (Optionnel)</div>
                  <input type="password" className="add-input-seamless" placeholder="Mot de passe de l'application..." value={seedAppPassword} onChange={(e) => setSeedAppPassword(e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        }

        {isApi &&
        <div className="detail-section">
            <ApiKeyFields
            values={apiKey}
            onChange={setApiKey}
            expiresOnLabel={apiKey.expiresDays.trim().length > 0
            ? t("apiEntry.expiresOn").replace(
              "{date}",
              new Date(
                Date.now() +
                Number.parseInt(apiKey.expiresDays.trim() || "0", 10) * 24 * 60 * 60 * 1000
              ).toLocaleDateString("fr-FR")
            )
            : undefined} />
          </div>
        }

        {!isCartes && !isNotes && !isSeeds && !isApi &&
        <div className="detail-section">
            <div className="detail-group">
              <div className="detail-field">
                <span className="detail-field-icon"><Globe size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.site")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.sitePlaceholder")} value={url} onChange={(e) => setUrl(e.target.value)} />
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><User size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.username")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.usernamePlaceholder")} value={username} onChange={(e) => setUsername(e.target.value)} />
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><Key size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("addForm.password")}</div>
                  <PasswordGeneratorField value={password} onChange={setPassword} placeholder={t("passwordGenerator.placeholder")} />
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><Lock size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("addForm.totp")} {!isPremium && <span style={{ color: "var(--vk-accent)", fontSize: 11 }}>— {t("detailPane.premiumRequired")}</span>}
                  </div>
                  {isPremium ?
                <input type="password" className="add-input-seamless" placeholder={t("addForm.totpSecretPlaceholder")} value={totpSecret} onChange={(e) => setTotpSecret(e.target.value)} /> :
                <div style={{ padding: "8px 0" }}>
                      <span style={{ fontSize: 12, color: "var(--vk-text-muted)", display: "flex", alignItems: "center", gap: 6 }}>
                        <Crown size={14} /> {t("addForm.totpPremiumOnly")}
                      </span>
                      <a href={getUpgradeUrl()} target="_blank" rel="noopener noreferrer" className="list-toggle-link" style={{ fontSize: 12 }}>{t("header.subscribeAnnual")}</a>
                    </div>
                }
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><Lock size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">
                    {t("addForm.notes")}
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <textarea className="add-input-seamless" rows={3} style={{ resize: "vertical", minHeight: 60 }} placeholder={t("addForm.notesPlaceholder")} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, cursor: "pointer", flexShrink: 0 }}>
                      <input type="checkbox" checked={notesMasked} onChange={(e) => setNotesMasked(e.target.checked)} /> {t("addForm.notesMasked")}
                    </label>
                  </div>
                </div>
              </div>
              <div className="detail-field">
                <span className="detail-field-icon"><Hash size={18} strokeWidth={2} /></span>
                <div className="detail-field-content">
                  <div className="detail-field-label">{t("vault.tags")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("vault.tagsPlaceholder")} value={tags} onChange={(e) => setTags(e.target.value)} />
                </div>
              </div>
            </div>
          </div>
        }

        <div className="action-bar" style={{ marginTop: 24, marginBottom: 16 }}>
          <button type="button" className="btn-fill" onClick={handleSubmit}>{t("addForm.save")}</button>
        </div>
      </motion.div>
    </div>);

}
