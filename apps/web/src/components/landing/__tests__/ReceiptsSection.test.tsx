import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { en, fr } from "@vaultkeepr/i18n";
import { LocaleProvider } from "@/context/LocaleContext";
import { pickPublicMessages, type PublicLocaleMessages } from "@/lib/publicI18n";
import {
  SCORECARD_REVALIDATE_SECONDS,
  fetchScorecardSnapshot,
  parseScorecardSnapshot,
  type ScorecardSnapshot,
} from "@/lib/scorecard";
import { ReceiptsSection } from "../ReceiptsSection";

const LIVE = {
  score: 9.4,
  date: "2026-12-28T17:51:02Z",
  repo: "github.com/VaultKeepR/vaultkeepr-public",
  checks: [],
};

function renderReceipts(locale: "en" | "fr", scorecard: ScorecardSnapshot | null) {
  const messages: PublicLocaleMessages = locale === "fr"
    ? { en: pickPublicMessages(en), fr: pickPublicMessages(fr, en) }
    : { en: pickPublicMessages(en) };
  return renderToStaticMarkup(
    <LocaleProvider initialLocale={locale} initialMessages={messages}>
      <ReceiptsSection scorecard={scorecard} />
    </LocaleProvider>
  );
}

describe("ReceiptsSection", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fetches the live Scorecard server-side with hourly revalidation and renders the four receipts", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => LIVE });
    vi.stubGlobal("fetch", fetchMock);
    expect(SCORECARD_REVALIDATE_SECONDS).toBe(3600);
    const scorecard = await fetchScorecardSnapshot();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.securityscorecards.dev/projects/github.com/VaultKeepR/vaultkeepr-public",
      expect.objectContaining({ next: { revalidate: 3600 } })
    );
    expect(scorecard).toEqual({ score: 9.4, date: LIVE.date });
    const html = renderReceipts("en", scorecard);
    expect(html).toContain("1,912 tests");
    expect(html).toContain("Dec 28, 2026");
    expect(html).toContain("1,798 pnpm tests + 114 Foundry tests");
    expect(html).toContain("Coverage: at least 80% statements on the core crypto library only");
    expect(html).not.toContain("Coverage gate");
    expect(html).not.toContain("enforced");
    expect(html).toContain("CodeQL");
    expect(html).toContain("https://github.com/VaultKeepR/vaultkeepr-public/actions/workflows/codeql.yml");
    expect(html).toContain("9.4/10");
    expect(html).toContain("OpenSSF Scorecard, scan of Dec 28, 2026");
    expect(html).toContain("SLSA");
    expect(html).toContain("npm SDK packages only");
    expect(html).toContain("Apps are not covered");
    expect(html).toContain("https://github.com/VaultKeepR/vaultkeepr-public/blob/main/SECURITY.md");
    expect(html).not.toContain("minisign");
    expect(html).not.toContain("26508045ED8C563D");
    expect(html).not.toContain("SonarCloud");
    expect(html).not.toContain("8.1/10");
    expect(html).not.toContain("4,926");
    expect(html).not.toContain("new code");
  });

  it("renders French copy alongside the live score and date", async () => {
    const html = renderReceipts("fr", { score: LIVE.score, date: LIVE.date });
    expect(html).toContain("9,4/10");
    expect(html).toContain("28 déc. 2026");
    expect(html).toContain("1 912 tests");
    expect(html).toContain("Couverture : au moins 80 % de statements");
    expect(html).not.toContain("Seuil de couverture");
    expect(html).toContain("CodeQL");
    expect(html).toContain("SLSA");
    expect(html).toContain("paquets npm du SDK uniquement");
    expect(html).toContain("Les apps ne sont pas couvertes");
    expect(html).not.toContain("minisign");
    expect(html).not.toContain("SonarCloud");
  });

  it("shows only the Scorecard link when the live API fails or returns partial data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network down")));
    const failedScorecard = await fetchScorecardSnapshot();
    expect(failedScorecard).toBeNull();
    const failed = renderReceipts("en", failedScorecard);
    expect(failed).toContain("https://scorecard.dev/viewer/?uri=github.com/VaultKeepR/vaultkeepr-public");
    expect(failed).not.toContain("/10");
    expect(failed).not.toContain("scan of");
    expect(failed).not.toContain("8.1");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ score: "9.4", date: "bad" }) }));
    const malformedScorecard = await fetchScorecardSnapshot();
    expect(malformedScorecard).toBeNull();
    const malformed = renderReceipts("en", malformedScorecard);
    expect(malformed).not.toContain("/10");
    expect(malformed).not.toContain("scan of");
  });

  it("rejects invalid Scorecard payloads", () => {
    expect(parseScorecardSnapshot(null)).toBeNull();
    expect(parseScorecardSnapshot({ score: 9.4 })).toBeNull();
    expect(parseScorecardSnapshot({ score: NaN, date: LIVE.date })).toBeNull();
    expect(parseScorecardSnapshot({ score: 11, date: LIVE.date })).toBeNull();
    expect(parseScorecardSnapshot(LIVE)).toEqual({ score: 9.4, date: LIVE.date });
  });
});
