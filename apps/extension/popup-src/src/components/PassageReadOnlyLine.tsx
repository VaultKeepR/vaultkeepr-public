import { useEffect, useState } from "react";
import { PASSAGE_ENABLED } from "@vaultkeepr/smart-account";
import { useLocale } from "../context/LocaleContext";
import { sendMessage } from "../lib/chromeMessaging";

/**
 * Status line on the main screen: this key-less account has moved to a key, so this device is
 * read only until it is paired. Renders nothing while PASSAGE_ENABLED is false.
 */
export function PassageReadOnlyLine() {
  const { t } = useLocale();
  const [readOnly, setReadOnly] = useState(false);

  useEffect(() => {
    if (!PASSAGE_ENABLED) return undefined;
    let active = true;
    sendMessage<{ ok?: boolean; state?: string }>({ type: "PASSAGE_STATE" }).
    then((res) => {
      if (active) setReadOnly(res?.ok === true && res.state === "pair_required");
    }).
    catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!PASSAGE_ENABLED || !readOnly) return null;
  return (
    <p className="locked-status" role="status" style={{ textAlign: "center" }}>
      {t("keyPassage.readOnly")}
    </p>);

}
