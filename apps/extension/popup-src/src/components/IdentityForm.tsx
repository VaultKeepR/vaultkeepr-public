import { useState, useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { User, Mail, Phone, Calendar, Home, MapPin, Globe, ChevronLeft, X } from "lucide-react";
import { useVault } from "../context/VaultContext";
import { useLocale } from "../context/LocaleContext";
import { identityToEntry } from "../lib/entries";
import { formatBirthDateJJMMAAAA } from "../lib/format";
import { sendMessage } from "../lib/chromeMessaging";
import { toast } from "sonner";

export function IdentityForm() {
  const { t } = useLocale();
  const {
    identities,
    entries,
    editEntryId,
    setIdentityFormOpen,
    setEditEntryId,
    setEntries
  } = useVault();
  const existing = editEntryId ? identities.find((i) => i.id === editEntryId) : null;

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [civility, setCivility] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [address, setAddress] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");

  useEffect(() => {
    if (existing) {
      setFirstName(existing.firstName || "");
      setLastName(existing.lastName || "");
      setCivility(existing.civility || "");
      setEmail(existing.email || "");
      setPhone(existing.phone || "");
      setBirthDate(existing.birthDate || "");
      setAddress(existing.address || "");
      setPostalCode(existing.postalCode || "");
      setCity(existing.city || "");
      setCountry(existing.country || "");
    } else {
      setFirstName("");
      setLastName("");
      setCivility("");
      setEmail("");
      setPhone("");
      setBirthDate("");
      setAddress("");
      setPostalCode("");
      setCity("");
      setCountry("");
    }
  }, [existing]);

  const reduce = useReducedMotion();
  const motionProps = reduce ?
  { initial: false as const, animate: {}, transition: { duration: 0 } } :
  {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { type: "spring" as const, stiffness: 380, damping: 32, mass: 0.85 }
  };

  const handleSubmit = async () => {
    const id = (editEntryId || crypto.randomUUID()).trim() || crypto.randomUUID();
    const data = {
      id,
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      civility: civility.trim(),
      email: email.trim(),
      phone: phone.trim(),
      birthDate: birthDate.trim(),
      address: address.trim(),
      postalCode: postalCode.trim(),
      city: city.trim(),
      country: country.trim()
    };
    const entry = identityToEntry(data);
    const isUpdate = entries.some((e) => e.id === id);
    const res = isUpdate ?
    await sendMessage({ type: "UPDATE_ENTRY", data: entry }) :
    await sendMessage({ type: "ADD_ENTRY", data: entry });
    if (res?.ok) {
      if (isUpdate) {
        const idx = entries.findIndex((e) => e.id === id);
        const next = [...entries];
        if (idx >= 0) next[idx] = { ...next[idx], ...entry };
        await setEntries(next);
      } else {
        await setEntries([...entries, entry]);
      }
      setIdentityFormOpen(false);
      setEditEntryId(null);
    } else {
      toast.error(t("identityForm.saveError"));
    }
  };

  return (
    <div className="detail-pane">
      <button
        type="button"
        className="form-close-btn"
        onClick={() => {setIdentityFormOpen(false);setEditEntryId(null);}}
        title={t("common.close")}
        aria-label={t("common.close")}>
        
        <X size={15} />
      </button>
      <motion.div
        className="detail-content"
        {...motionProps}>
        
        <div className="detail-header">
          <button
            type="button"
            className="detail-back-btn"
            onClick={() => {setIdentityFormOpen(false);setEditEntryId(null);}}
            aria-label={t("common.back")}>
            
            <ChevronLeft size={18} />
          </button>
          <div className="detail-title">{existing ? t("identityForm.title") : t("identityForm.newTitle")}</div>
        </div>

        <div className="detail-section">
          <div className="detail-group">
            <div className="detail-field">
              <span className="detail-field-icon"><User size={18} strokeWidth={2} /></span>
              <div className="detail-field-content" style={{ flexDirection: "row", gap: 16 }}>
                <div style={{ flex: 1 }}>
                  <div className="detail-field-label">{t("identityForm.civility")}</div>
                  <select className="add-input-seamless" value={civility} onChange={(e) => setCivility(e.target.value)}>
                    <option value="">{t("identityForm.civilityNone")}</option>
                    <option value="M.">{t("identityForm.civilityMr")}</option>
                    <option value="Mme">{t("identityForm.civilityMrs")}</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="detail-field">
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.firstName")}</div>
                <input type="text" className="add-input-seamless" placeholder={t("identityForm.firstName")} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
              </div>
            </div>
            <div className="detail-field">
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.lastName")}</div>
                <input type="text" className="add-input-seamless" placeholder={t("identityForm.lastName")} value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
            </div>
            <div className="detail-field">
              <span className="detail-field-icon"><Calendar size={18} strokeWidth={2} /></span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.birthDate")}</div>
                <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.birthDatePlaceholder")} value={birthDate} onChange={(e) => setBirthDate(formatBirthDateJJMMAAAA(e.target.value))} maxLength={10} />
              </div>
            </div>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-group">
            <div className="detail-field">
              <span className="detail-field-icon"><Mail size={18} strokeWidth={2} /></span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.email")}</div>
                <input type="email" className="add-input-seamless" placeholder={t("addEntryScreen.emailPlaceholder")} value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="detail-field">
              <span className="detail-field-icon"><Phone size={18} strokeWidth={2} /></span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.phone")}</div>
                <input type="tel" className="add-input-seamless" placeholder={t("addEntryScreen.phonePlaceholder")} value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="detail-section">
          <div className="detail-group">
            <div className="detail-field">
              <span className="detail-field-icon"><Home size={18} strokeWidth={2} /></span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.address")}</div>
                <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.addressPlaceholder")} value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
            </div>
            <div className="detail-field">
              <span className="detail-field-icon"><MapPin size={18} strokeWidth={2} /></span>
              <div className="detail-field-content" style={{ flexDirection: "row", gap: 16 }}>
                <div style={{ flex: 1 }}>
                  <div className="detail-field-label">{t("identityForm.postalCode")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.postalCodePlaceholder")} value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
                </div>
                <div style={{ flex: 2 }}>
                  <div className="detail-field-label">{t("identityForm.city")}</div>
                  <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.cityPlaceholder")} value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="detail-field">
              <span className="detail-field-icon"><Globe size={18} strokeWidth={2} /></span>
              <div className="detail-field-content">
                <div className="detail-field-label">{t("identityForm.country")}</div>
                <input type="text" className="add-input-seamless" placeholder={t("addEntryScreen.countryPlaceholder")} value={country} onChange={(e) => setCountry(e.target.value)} />
              </div>
            </div>
          </div>
        </div>

        <div className="action-bar" style={{ marginTop: 24, marginBottom: 16 }}>
          <button type="button" className="btn-fill" onClick={handleSubmit}>
            {t("identityForm.save")}
          </button>
        </div>
      </motion.div>
    </div>);


}