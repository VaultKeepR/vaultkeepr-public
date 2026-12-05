import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";

function readScreen(): string {
  return readFileSync(resolve(import.meta.dirname, "./AgentMandateScreen.tsx"), "utf-8");
}

describe("AgentMandateScreen — Android", () => {
  const src = readScreen();

  it("keeps the Android keyboard avoidance (edge-to-edge)", () => {
    expect(src).toContain('behavior={Platform.OS === "ios" ? "padding" : "height"}');
    // Regex, not a literal: the grep-based repo control must stay clean.
    expect(src).not.toMatch(/padding"\s*:\s*undefined/);
  });

  it("disables the issue button until the selection is valid", () => {
    expect(src).toContain("const canIssue = canIssueMandate(selected) && !busy;");
    expect(src).toContain("disabled={!canIssue}");
  });

  it("issues through the pair relay and keeps only the mandate scope locally", () => {
    expect(src).toContain("createAgentMandate({");
    expect(src).toContain("sendAgentMandate({ session, file: issued.file })");
    // The sealed mandate never lands on the phone, and the screen itself never
    // touches AsyncStorage: only the scope record (agent, timestamps, entry
    // ids) is written, so the entry editors can flag a stale mandate.
    expect(src).not.toContain("AsyncStorage");
    expect(src).toContain("recordIssuedMandate({");
    expect(src).toContain("entryIds: selected.map((selection) => selection.entryId)");
  });

  it("keeps the issued confirmation whole and scrollable at any font size", () => {
    // Justin's bug: the confirmation was clipped and the screen looked stuck.
    expect(src).toContain("contentContainerStyle={s.issuedContent}");
    expect(src).toContain("flexGrow: 1");
    expect(src).toContain('t("agentMandate.done")');
    expect(src).toMatch(/issuedText: \{[^}]*flexShrink: 1/);
  });

  it("scans the CLI QR with the existing pair URI parser", () => {
    expect(src).toContain("parsePairUri(data)");
    expect(src).toContain("isPairSendUri(data)");
    expect(src).toContain("fetchAgentMandateSession({");
  });

  it("replays the scan on rotate: the relay session is single use", () => {
    expect(src).toContain('t("agentMandate.rotate")');
    expect(src).toContain('setPhase("scan")');
  });

  it("shows the real expiry date in the confirmation", () => {
    expect(src).toContain('t("agentMandate.issued").replace("{date}", expiryLabel)');
  });

  it("offers presets and keeps the manual free-text path", () => {
    expect(src).toContain("AGENT_MANDATE_PRESETS.map");
    expect(src).toContain('t("agentMandate.preset")');
    expect(src).toContain('t("agentMandate.presetManual")');
    expect(src).toContain("AGENT_MANDATE_MANUAL_PRESET_ID");
  });

  it("explains an interpreter refusal and localizes the message", () => {
    expect(src).toContain("isInterpreterBin(selections[entry.id].bin)");
    expect(src).toContain('t("agentMandate.interpreterRefused")');
    expect(src).toContain("e instanceof InterpreterBinRefusedError");
  });

  it("lists only the API-key entries by default, with a show-all escape hatch", () => {
    expect(src).toContain("mandateEntries(vaultEntries, showAllEntries)");
    expect(src).toContain("const [showAllEntries, setShowAllEntries] = useState(false)");
    expect(src).toContain('t("agentMandate.showAllEntries")');
    expect(src).toContain("visibleEntries.map((entry)");
  });

  it("defaults the allowed domains from the selected entry service url", () => {
    expect(src).toContain("defaultUrlPrefixesForEntry(entry)");
    expect(src).toContain('t("agentMandate.urlPrefixes")');
    expect(src).toContain('updateSelection(entry.id, { urlPrefixes: value })');
  });

  it("warns before issuing when an entry url is outside the final prefixes", () => {
    expect(src).toContain("prefixMismatchedEntries(chosen, toAllowedCommands(selected))");
    expect(src).toContain('t("agentMandate.prefixMismatchTitle")');
    expect(src).toContain('t("agentMandate.prefixMismatchMessage").replace("{names}", names)');
    expect(src).toContain('t("agentMandate.issueAnyway")');
  });

  it("prefills the emission form from a scanned terminal request (option A)", () => {
    expect(src).toContain("mandatePrefillFromRequest(resolved.request, vaultEntries)");
    expect(src).toContain("setSelections(prefill.selections)");
    expect(src).toContain("setTtlDays(String(prefill.ttlDays))");
    expect(src).toContain('t("agentMandate.requestTitle")');
    expect(src).toContain('t("agentMandate.requestHint").replace("{count}", String(requestSummary.total))');
    expect(src).toContain('t("agentMandate.requestMissing").replace("{count}", String(requestSummary.missing))');
  });

  it("auto-corrects mismatched request domains and shows them as a suggestion", () => {
    // FIX A: the scanned request's preset domains are never the silent default.
    expect(src).toContain("prefill.prefixAdjustments.map");
    expect(src).toContain("setPrefixAdjustments(");
    expect(src).toContain("applySuggestedPrefixes(entry)");
    expect(src).toContain('t("agentMandate.domainsAdjusted")');
    expect(src).toContain('t("agentMandate.domainsSuggestion").replace(');
    // Rotating the session clears the stale suggestion.
    expect(src).toContain("setPrefixAdjustments({})");
  });

  it("keeps the manual flow when the QR carries no request and clears it on rotate", () => {
    // Prefill only happens when a request resolves; otherwise the scan lands
    // on the untouched manual screen.
    expect(src).toContain("if (prefill !== null)");
    expect(src).toContain("setRequestSummary(null)");
    // The phone still signs: prefill never issues by itself.
    expect(src).not.toContain("issueAndSendAgentMandate");
  });

  it("reviews a scanned request instead of walking the emission form again", () => {
    // Justin's bug: the request QR pre-filled the form, then asked the same
    // selections (entries, preset, binary, domains, ttl) once more.
    expect(src).toContain("const [reviewMode, setReviewMode] = useState(false)");
    expect(src).toContain("if (reviewMode && review !== null)");
    expect(src).toContain("mandateReviewFromPrefill(prefill, vaultEntries)");
    // One row per requested entry: label, kind badge, domains, binary, ttl.
    expect(src).toContain("review.rows.map((row)");
    expect(src).toContain('t("agentMandate.reviewTtl").replace("{days}", String(review.ttlDays))');
    expect(src).toContain('t("agentMandate.reviewDomain")');
    expect(src).toContain('t("agentMandate.reviewDomainNone")');
    expect(src).toContain('t("agentMandate.reviewBin")');
    expect(src).toContain('t("agentMandate.reviewKindApi")');
    expect(src).toContain('t("agentMandate.reviewKindLogin")');
    expect(src).toContain('t("agentMandate.reviewKindOther")');
    // The auto-adjusted domains line leads the card.
    expect(src).toContain('t("agentMandate.domainsAdjusted")');
    expect(src).toContain("review.domainsAdjusted");
  });

  it("offers the domains suggestion in the form only, never as a dead tap on the card", () => {
    // The card once rendered "(tap to use)" as an inert <Text>: it advertised
    // an interaction it did not have. A tap there would also change the scope
    // being sealed while the row kept showing the prefilled domains.
    const start = src.indexOf("{review.rows.map((row)");
    const end = src.indexOf("{review.missingEntryIds.length > 0 &&");
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const reviewCard = src.slice(start, end);
    expect(reviewCard).not.toContain("domainsSuggestion");
    expect(reviewCard).not.toContain("applySuggestedPrefixes");
    // Editing the scope stays explicit: "Edit…" opens the prefilled form,
    // where the same suggestion is the working TouchableOpacity.
    expect(src).toContain("onPress={() => applySuggestedPrefixes(entry)}");
    expect(src).toContain('t("agentMandate.reviewEdit")');
  });

  it("signs from the review card with the untouched issuance path", () => {
    expect(src).toContain('t("agentMandate.reviewConfirm")');
    // The confirm button is the existing handleIssue: warnings, sealing and
    // relay are unchanged, the phone stays the only signer.
    expect(src).toContain("onPress={handleIssue}");
    expect(src).toContain("disabled={!canIssue}");
    // No secret in the card: only scope fields of the review rows.
    expect(src).not.toMatch(/row\.(password|totpSecret|notes)/);
  });

  it("falls back to the prefilled emission form through Edit", () => {
    expect(src).toContain('t("agentMandate.reviewEdit")');
    expect(src).toContain("onPress={() => setReviewMode(false)}");
    // The form below stays the full, prefilled screen.
    expect(src).toContain("setSelections(prefill.selections)");
    expect(src).toContain("setTtlDays(String(prefill.ttlDays))");
  });

  it("keeps the manual flow when the QR carries no request", () => {
    // Review is entered only by a request; a request-less QR lands on the form.
    expect(src).toContain("setReviewMode(prefill !== null)");
    expect(src).toContain("setPrefill(prefill)");
    expect(src).toContain("setPrefill(null)");
  });
});
