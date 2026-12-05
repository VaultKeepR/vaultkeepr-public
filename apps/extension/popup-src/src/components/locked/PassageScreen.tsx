import { useState } from "react";
import { useLocale } from "../../context/LocaleContext";
import { sendMessage } from "../../lib/chromeMessaging";

/** Time the "done" text stays on screen before the unlock continues. */
const DONE_PAUSE_MS = 1200;

interface PassageScreenProps {
  /** Continues the unlock. Called after the passage completed, or when the user chooses "later". */
  onContinue: () => Promise<void>;
}

/**
 * Offered once, after a password unlock of a key-less account that can still pass to a key
 * (PASSAGE_ENABLED). "Later" continues the unlock unchanged; "create" runs the passage.
 */
export function PassageScreen({ onContinue }: PassageScreenProps) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const res = await sendMessage<{ ok?: boolean; error?: string }>({ type: "PASSAGE_RUN" });
      if (res?.ok) {
        setDone(true);
        await new Promise((resolve) => setTimeout(resolve, DONE_PAUSE_MS));
        await onContinue();
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="lv-screen">
      <div className="lv-screen-header lv-screen-header--unlock">
        <div>
          <h2 className="lv-screen-title" style={{ margin: 0 }}>
            {t("keyPassage.title")}
          </h2>
        </div>
      </div>

      <p className="locked-status" style={{ textAlign: "left" }}>
        {t("keyPassage.intro")}
      </p>
      <p className="locked-status" style={{ textAlign: "left" }}>
        {t("keyPassage.unchanged")}
      </p>
      <p className="locked-status" style={{ textAlign: "left" }}>
        {t("keyPassage.otherDevices")}
      </p>

      <div className="lv-unlock-row">
        <button
          type="button"
          className="btn-fill lv-unlock-btn"
          disabled={busy || done}
          onClick={create}>

          {t("keyPassage.create")}
        </button>
      </div>

      <button
        type="button"
        className="lv-link-btn"
        disabled={busy}
        onClick={() => void onContinue()}>

        {t("keyPassage.later")}
      </button>
      <p className="locked-status" style={{ textAlign: "center" }}>
        {t("keyPassage.laterHint")}
      </p>

      {done &&
      <p className="locked-status" role="status" aria-live="polite" style={{ textAlign: "center" }}>
          {t("keyPassage.done")}
        </p>
      }
      {failed &&
      <p className="locked-status-error" role="alert" style={{ textAlign: "center" }}>
          {t("keyPassage.failed")}
        </p>
      }
    </div>);

}
