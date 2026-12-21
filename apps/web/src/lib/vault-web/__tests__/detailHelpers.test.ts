import { describe, expect, it } from "vitest";
import type { CustomField, VaultEntry } from "@vaultkeepr/core";
import {
  customFieldValueLabel,
  historyRows,
  passwordSegments
} from "../../../app/vault/screens/detailHelpers";

const t = (key: string): string => {
  const messages: Record<string, string> = {
    fieldValueYes: "Oui",
    fieldValueNo: "Non",
    fieldHiddenValue: "Valeur masquée"
  };
  return messages[key] ?? key;
};

describe("passwordSegments", () => {
  it("returns empty segments for an empty password", () => {
    expect(passwordSegments("")).toEqual([]);
  });

  it("classifies a single lowercase run", () => {
    expect(passwordSegments("abc")).toEqual([{ chunk: "abc", kind: "lower" }]);
  });

  it("splits and merges consecutive same-kind characters", () => {
    expect(passwordSegments("aB1!")).toEqual([
      { chunk: "a", kind: "lower" },
      { chunk: "B", kind: "upper" },
      { chunk: "1", kind: "digit" },
      { chunk: "!", kind: "symbol" }
    ]);
    expect(passwordSegments("AB12!!")).toEqual([
      { chunk: "AB", kind: "upper" },
      { chunk: "12", kind: "digit" },
      { chunk: "!!", kind: "symbol" }
    ]);
  });

  it("covers a realistic mixed password", () => {
    expect(passwordSegments("hunter2Hunter!9")).toEqual([
      { chunk: "hunter", kind: "lower" },
      { chunk: "2", kind: "digit" },
      { chunk: "H", kind: "upper" },
      { chunk: "unter", kind: "lower" },
      { chunk: "!", kind: "symbol" },
      { chunk: "9", kind: "digit" }
    ]);
  });
});

const booleanField: CustomField = { name: "Renewal", value: "true", type: "boolean" };
const hiddenField: CustomField = { name: "API Key", value: "sk-live-abc123", type: "hidden" };
const textField: CustomField = { name: "Recovery note", value: "printed in safe", type: "text" };
const urlField: CustomField = { name: "Portal", value: "https://portal.example.com", type: "url" };


describe("customFieldValueLabel", () => {
  it("maps boolean true to the yes label", () => {
    expect(customFieldValueLabel(booleanField, t)).toBe("Oui");
  });

  it("maps boolean false to the no label", () => {
    expect(customFieldValueLabel({ ...booleanField, value: "false" }, t)).toBe("Non");
  });

  it("masks hidden fields", () => {
    expect(customFieldValueLabel(hiddenField, t)).toBe("Valeur masquée");
  });

  it("returns raw value for text and url fields", () => {
    expect(customFieldValueLabel(textField, t)).toBe("printed in safe");
    expect(customFieldValueLabel(urlField, t)).toBe("https://portal.example.com");
  });
});

describe("historyRows", () => {
  it("returns empty rows when entry has no history", () => {
    const entry = { id: "e1", url: "", username: "ada", password: "x" } as VaultEntry;
    expect(historyRows(entry)).toEqual([]);
  });

  it("returns history rows newest first", () => {
    const entry = {
      id: "e1",
      url: "",
      username: "ada",
      password: "current",
      passwordHistory: [
        { password: "oldest", changedAt: 100 },
        { password: "middle", changedAt: 200 }
      ]
    } as VaultEntry;
    expect(historyRows(entry)).toEqual([
      { password: "middle", changedAt: 200 },
      { password: "oldest", changedAt: 100 }
    ]);
  });
});
