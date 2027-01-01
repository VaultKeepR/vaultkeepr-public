import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseMRZ } from "./mrz";
import {
  importCsv,
  importBitwardenJson,
  importProtonPassJson,
  isOnePasswordPif,
  isProtonPassExport
} from "./import";
import { importDashlaneJson } from "./import-dashlane";
import { importKeeperJson } from "./import-keeper";
import { importEnpassJson } from "./import-enpass";

function expectNoParserCrash(fn: () => unknown): void {
  try {
    fn();
  } catch (e) {
    if (e instanceof TypeError || e instanceof RangeError) {
      throw new Error(`parser crash on malformed input: ${String(e)}`);
    }
  }
}

describe("untrusted-input parser oracles (property-based)", () => {
  it("importCsv never throws TypeError/RangeError on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 512 }), (s) => {
        expectNoParserCrash(() => importCsv(s));
      }),
      { numRuns: 500 }
    );
  });

  it("importBitwardenJson never throws TypeError/RangeError on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 512 }), (s) => {
        expectNoParserCrash(() => importBitwardenJson(s));
      }),
      { numRuns: 500 }
    );
  });

  it("importProtonPassJson never throws TypeError/RangeError on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 512 }), (s) => {
        expectNoParserCrash(() => importProtonPassJson(s));
      }),
      { numRuns: 500 }
    );
  });

  it("rejects a top-level null JSON export with a clean Error (regression)", () => {
    expect(() => importBitwardenJson("null\r")).toThrow(/Invalid Bitwarden export/);
    expect(() => importProtonPassJson("null\r")).toThrow(/Invalid Proton Pass export/);
    expect(() => importDashlaneJson("null\r")).toThrow(/Invalid Dashlane export/);
    expect(() => importKeeperJson("null\r")).toThrow(/Invalid Keeper export/);
    expect(() => importEnpassJson("null\r")).toThrow(/Invalid Enpass export/);
  });

  it("JSON import parsers never throw TypeError/RangeError on malformed shapes", () => {
    const payloads = [
      "null\r",
      "null",
      "[]",
      '"text"',
      "1",
      '{"items":null}',
      '{"items":{}}',
      '{"items":[null,1,[]]}',
      '{"items":[{"fields":{"length":1}}]}',
      '{"items":[{"fields":[null,1,[]]}]}',
      '{"items":[{"login":{"uris":"https://example.com"}}]}',
      '{"items":[{"login":{"uris":[null,{"uri":5}]}}]}',
      '{"items":[{"card":{"number":42,"code":7}}]}',
      '{"items":[{"identity":{"firstName":{"x":1}}}]}',
      '{"folders":"x"}',
      '{"vaults":null}',
      '{"vaults":[]}',
      '{"vaults":{"v":{"items":null}}}',
      '{"vaults":{"v":{"items":{}}}}',
      '{"vaults":{"v":{"items":[null,1,[]]}}}',
      '{"vaults":{"v":{"items":[{"type":"note","data":{"metadata":{"name":5,"note":{}}}}]}}}',
      '{"vaults":{"v":{"items":[{"type":"login","data":{"content":{"password":5,"urls":{},"totpUri":5}}}]}}}',
      '{"vaults":{"v":{"items":[{"type":"alias","aliasEmail":5}]}}}',
      '{"vaults":{"v":{"items":[{"type":"identity","data":{"content":{"firstName":5}}}]}}}',
      '{"vaults":{"v":{"items":[{"type":"creditcard","data":{"content":{"number":5}}}]}}}',
    ];
    for (const payload of payloads) {
      expectNoParserCrash(() => importBitwardenJson(payload));
      expectNoParserCrash(() => importProtonPassJson(payload));
    }
    for (const payload of [
      "null",
      "[]",
      '{"AUTHENTIFIANT":{}}',
      '{"records":[null,1,[]],"shared_folders":[null,1,[]]}',
      '{"items":{}}',
      '{"items":[null,1,[]]}',
    ]) {
      expectNoParserCrash(() => importDashlaneJson(payload));
      expectNoParserCrash(() => importKeeperJson(payload));
      expectNoParserCrash(() => importEnpassJson(payload));
    }
  });

  it("Enpass import ignores non-object field entries and keeps valid fields", () => {
    for (const payload of [
      '{"items":[{"fields":[null]}]}',
      '{"items":[{"fields":[null,1,[]]}]}',
      '{"items":[{"title":"Example","fields":[null,1,[],{"label":"Username","value":"alice","type":"text"},{"label":"Password","value":"secret","type":"password"}]}]}'
    ]) {
      expectNoParserCrash(() => importEnpassJson(payload));
    }

    const vault = importEnpassJson(
      '{"items":[{"title":"Example","fields":[null,1,[],{"label":"Username","value":"alice","type":"text"},{"label":"Password","value":"secret","type":"password"}]}]}'
    );
    expect(vault.entries).toHaveLength(1);
    expect(vault.entries[0].title).toBe("Example");
    expect(vault.entries[0].username).toBe("alice");
    expect(vault.entries[0].password).toBe("secret");
  });

  it("JSON import parsers never throw TypeError/RangeError on arbitrary JSON values", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        const json = JSON.stringify(value);
        if (typeof json !== "string") return;
        expectNoParserCrash(() => importBitwardenJson(json));
        expectNoParserCrash(() => importProtonPassJson(json));
      }),
      { numRuns: 500 }
    );
  });

  it("parseMRZ never throws TypeError/RangeError on arbitrary line arrays", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ maxLength: 64 }), { maxLength: 6 }),
        (lines) => {
          expectNoParserCrash(() => parseMRZ(lines));
        }
      ),
      { numRuns: 500 }
    );
  });

  it("isOnePasswordPif and isProtonPassExport never throw on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 512 }), (s) => {
        expectNoParserCrash(() => isOnePasswordPif(s));
        expectNoParserCrash(() => isProtonPassExport(s));
      }),
      { numRuns: 500 }
    );
  });
});
